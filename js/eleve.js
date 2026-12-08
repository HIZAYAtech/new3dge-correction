import { exigerProf } from './auth.js';
import { afficherEntete } from './entete.js';
import { listerEleves, filtreCourant, nomComplet } from './eleves.js';
import { arbreEleve, heureLecture, estImage, estVideo, urlVignette } from './drive.js';
import { vueExercice, statut, tousLesFichiers, sansPrefixe } from './livraison.js';
import { h, vider, raccourcisInactifs, messageChargement } from './dom.js';
import { ouvrirVisionneuseImage } from './visionneuse-image.js';
import { ouvrirVisionneuseVideo } from './visionneuse-video.js';
import { listerExercices, exerciceCourant, choisirExercice, libelleDepartements } from './evaluations.js';
import { ouvrirPanneauGrille } from './panneau-grille.js';
import { estConcerne } from './grille.js';

const CLE_GRILLE_REPLIEE = 'eleve:grille-repliee';

const $ = (id) => document.getElementById(id);

const extension = (nom) => (nom.includes('.') ? nom.split('.').pop().toUpperCase().slice(0, 4) : '?');

/** Pourquoi un fichier ne s'ouvre pas dans la visionneuse. */
function explication(nom) {
  if (/\.mov$/i.test(nom)) return 'Format .mov non lisible dans le navigateur : demander un MP4.';
  if (/\.exr$/i.test(nom)) return 'Format EXR non affichable : demander un JPG.';
  if (/\.(avi|mkv)$/i.test(nom)) return 'Format vidéo non lisible dans le navigateur : demander un MP4.';
  return 'Ce type de fichier s’ouvre dans le Drive.';
}

async function demarrer(prof) {
  afficherEntete(prof);
  const id = new URLSearchParams(window.location.search).get('id');

  let eleves;
  let exercices;
  try {
    [eleves, exercices] = await Promise.all([listerEleves(), listerExercices()]);
  } catch (err) {
    afficherErreurPage(messageChargement('la liste des élèves et des exercices', err));
    return;
  }
  const eleve = eleves.find((e) => e.id === id);
  if (!eleve) {
    afficherErreurPage('Élève introuvable.');
    return;
  }

  document.title = `${nomComplet(eleve)} — Correction New3dge`;
  $('titre').textContent = nomComplet(eleve);
  vider($('departement'), eleve.departement
    ? h('span', { class: `badge dept-${eleve.departement}` }, eleve.departement)
    : h('span', { class: 'discret' }, 'département non renseigné'));
  $('page').hidden = false;

  let exercice = exerciceCourant(exercices);
  let selection = null; // id du fichier affiché au centre
  let arbre = null;
  let fichiers = []; // tous les fichiers de la livraison
  let visionneuse = null; // visionneuse ouverte (image ou vidéo)
  let panneau = null; // grille de notation
  const dossiersOuverts = new Set(); // « Reste de la livraison » : dossiers dépliés

  // Avant de changer d'élève ou d'exercice : attendre la fin des enregistrements.
  const terminerEcritures = () => Promise.all([panneau?.attendre(), visionneuse?.attendre()]);
  installerNavigation(eleves, eleve, terminerEcritures, () => visionneuse?.peutFermer?.() ?? true);
  installerRepli();
  installerDialogue();

  // --- Exercice -----------------------------------------------------------------
  const choix = $('choix-exercice');
  vider(choix, exercices.map((x) => h('option', { value: x.id, selected: x.id === exercice?.id },
    estConcerne(x, eleve) ? x.nom : `${x.nom} (non concerné)`)));
  choix.addEventListener('change', async () => {
    await terminerEcritures().catch(() => {});
    exercice = exercices.find((x) => x.id === choix.value);
    choisirExercice(exercice.id);
    ouvrirGrille();
    afficherGauche();
  });

  function ouvrirGrille() {
    panneau?.detruire();
    panneau = exercice
      ? ouvrirPanneauGrille($('grille'), { eleve, exercice })
      : (vider($('grille'), h('p', { class: 'discret' }, 'Aucun exercice.')), null);
  }

  // --- Fichiers -----------------------------------------------------------------
  function selectionner(idFichier) {
    if (idFichier === selection && visionneuse) return; // déjà ouvert
    if (visionneuse?.peutFermer?.() === false) return; // commentaire vidéo non enregistré
    selection = idFichier;
    for (const el of document.querySelectorAll('[data-fichier]')) {
      el.classList.toggle('selectionne', el.dataset.fichier === idFichier);
    }
    afficherVisionneuse(fichiers.find((f) => f.id === idFichier) ?? null);
  }

  const boutonFichier = (f, avantClic) => h('button', {
    type: 'button',
    class: `fichier ${selection === f.id ? 'selectionne' : ''}`,
    'data-fichier': f.id,
    onclick: () => { avantClic?.(); selectionner(f.id); },
  }, h('span', { class: 'nom-fichier' }, f.name));

  function carteFichier(f) {
    const url = urlVignette(f);
    const repli = h('span', { class: 'vignette-ext' }, extension(f.name));
    const image = url
      ? h('img', {
        // `src` en DERNIER : Safari lance le chargement dès qu'il le lit, sans attendre
        // referrerpolicy, et Google refuse alors la miniature.
        alt: '', loading: 'lazy', referrerpolicy: 'no-referrer',
        onerror: (ev) => ev.target.replaceWith(repli), // lien expiré : « Actualiser » le renouvelle
        src: url,
      })
      : repli;
    return h('button', {
      type: 'button',
      class: `vignette ${selection === f.id ? 'selectionne' : ''}`,
      'data-fichier': f.id,
      title: `${f.chemin}/${f.name}${f.aTrier ? '\nÀ trier : montré dans tous les exercices de ce dossier' : ''}`,
      onclick: () => selectionner(f.id),
    },
    h('span', { class: 'vignette-image' }, image),
    h('span', { class: 'vignette-legende' }, sansPrefixe(f.name, eleve)),
    f.aTrier ? h('span', { class: 'a-trier' }, 'à trier') : null);
  }

  let vue = null; // fichiers de l'exercice choisi

  /** Haut de la colonne : rendus de l'exercice en vignettes, captures repliées dessous. */
  function afficherFichiersExercice() {
    $('titre-exercice').textContent = exercice ? exercice.nom : 'Fichiers de l’exercice';
    const note = $('note-exercice');
    const zone = $('fichiers-exercice');
    if (!exercice || !arbre) return;
    const concerne = estConcerne(exercice, eleve);
    note.hidden = concerne;
    note.textContent = concerne ? '' : `Non concerné : exercice réservé aux ${libelleDepartements(exercice)}.`;
    vue = vueExercice(arbre, exercice, eleve);
    const etat = statut(vue);
    const dossiers = exercice.dossiers.join(' + ');
    if (!exercice.dossiers.length) {
      $('compte-exercice').textContent = 'hors Drive';
      vider(zone, h('p', { class: 'discret' }, 'Rendu hors Drive : pas de fichiers à mettre en avant. Toute la livraison reste accessible ci-dessous.'));
      return;
    }
    $('compte-exercice').textContent = etat.vide ? dossiers : `${dossiers} · ${etat.texte}`;
    vider(zone,
      vue.rendus.length
        ? h('div', { class: 'vignettes' }, vue.rendus.map(carteFichier))
        : h('p', { class: 'discret' }, 'Rien de reconnu pour cet exercice.'),
      vue.captures.length
        ? h('details', { class: 'captures' },
          h('summary', null, `Captures (${vue.captures.length})`),
          h('div', { class: 'vignettes' }, vue.captures.map(carteFichier)))
        : null);
  }

  /**
   * « Reste de la livraison » : tout ce qui n'est pas montré en haut, dossiers repliés.
   * Un dossier de l'exercice n'y apparaît que s'il garde des fichiers non montrés
   * (ex. les fichiers VISAGE quand l'exercice Main est choisi).
   */
  function afficherReste() {
    if (!arbre) return;
    $('titre-reste').textContent = exercice?.dossiers.length ? 'Reste de la livraison' : 'Livraison';
    const affiches = vue?.affiches ?? new Set();
    const dossiersExercice = exercice?.dossiers ?? [];
    const fichiersRestants = (n) => n.fichiers.filter((f) => !affiches.has(f.id));
    const nbFichiers = (n) => fichiersRestants(n).length + n.dossiers.reduce((t, d) => t + nbFichiers(d), 0);
    const dansExercice = (d) => dossiersExercice.some((x) => d.chemin === x || d.chemin.startsWith(`${x}/`));
    const visibles = (n) => n.dossiers.filter((d) => !(dansExercice(d) && nbFichiers(d) === 0));
    const contenu = (n) => [
      ...visibles(n).map((d) => {
        const details = h('details', { class: 'dossier-reste', 'data-chemin': d.chemin, open: dossiersOuverts.has(d.chemin) },
          h('summary', null, `${d.nom}/`, h('span', { class: 'discret' }, ` ${nbFichiers(d) || 'vide'}`)),
          h('div', { class: 'dossier-contenu' }, contenu(d)));
        details.addEventListener('toggle', () => {
          if (details.open) dossiersOuverts.add(d.chemin); else dossiersOuverts.delete(d.chemin);
        });
        return details;
      }),
      ...fichiersRestants(n).map((f) => boutonFichier(f)),
    ];
    vider($('reste-livraison'), contenu(arbre));
  }

  function afficherGauche() {
    afficherFichiersExercice();
    afficherReste();
  }

  // --- Panneau Livraison : arborescence complète -----------------------------------
  function afficherLivraison() {
    vider($('btn-livraison'), 'Livraison ', h('strong', null, `(${fichiers.length})`));
    const fermer = () => $('dialogue-livraison').close();
    const noeud = (n) => h('ul', { class: 'arbre' },
      n.dossiers.map((d) => h('li', null,
        h('span', { class: 'nom-dossier' }, `${d.nom}/`),
        d.dossiers.length || d.fichiers.length ? null : h('span', { class: 'discret' }, ' vide'),
        noeud(d))),
      n.fichiers.map((f) => h('li', null, boutonFichier(f, fermer))));
    vider($('arborescence'), noeud(arbre));
  }

  // --- Visionneuse -----------------------------------------------------------------
  function afficherVisionneuse(f) {
    const zone = $('visionneuse');
    visionneuse?.detruire();
    visionneuse = null;
    const lisible = Boolean(f && (estImage(f.name) || estVideo(f.name)));
    zone.classList.toggle('avec-image', lisible);
    if (!f) {
      vider(zone, h('p', { class: 'discret centre' }, 'Choisis un fichier à gauche. Les images JPG et PNG et les vidéos MP4 s’ouvrent ici.'));
      return;
    }
    const lien = f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`;
    const ouvrirDrive = h('a', { href: lien, target: '_blank', rel: 'noopener noreferrer', class: 'bouton secondaire' }, 'Ouvrir dans Drive');
    if (lisible) {
      const corps = h('div', { class: 'vis-corps' });
      vider(zone,
        h('div', { class: 'vis-entete' },
          h('div', null,
            h('h2', { class: 'nom-fichier' }, f.name),
            h('span', { class: 'discret' }, f.chemin || 'racine du dossier')),
          ouvrirDrive),
        corps);
      visionneuse = estImage(f.name)
        ? ouvrirVisionneuseImage(corps, { prof, eleve, fichier: f })
        : ouvrirVisionneuseVideo(corps, { prof, eleve, fichier: f, cadence: exercice?.cadence });
      return;
    }

    vider(zone,
      h('h2', { class: 'nom-fichier' }, f.name),
      h('p', { class: 'discret' }, f.chemin || 'racine du dossier'),
      h('p', null, ouvrirDrive),
      h('p', { class: 'discret' }, explication(f.name)));
  }

  // --- Lecture du Drive ------------------------------------------------------------
  async function charger(forcer) {
    if (!eleve.drive_folder_id) {
      vider($('fichiers-exercice'), h('p', { class: 'erreur' }, 'Pas de dossier Drive pour cet élève.'));
      return;
    }
    $('btn-actualiser').disabled = true;
    $('etat-drive').textContent = 'Lecture du Drive…';
    try {
      const lecture = await arbreEleve(eleve.drive_folder_id, { forcer });
      arbre = lecture.arbre;
      fichiers = tousLesFichiers(arbre);
      afficherLivraison();
      afficherGauche();
      if (selection && !fichiers.some((f) => f.id === selection)) selection = null;
      if (visionneuse && visionneuse.idFichier === selection) {
        visionneuse.recharger(); // même fichier : on relit seulement annotations ou commentaires
      } else {
        afficherVisionneuse(fichiers.find((f) => f.id === selection) ?? null);
      }
      $('etat-drive').textContent = `Drive lu à ${heureLecture(lecture.lu)}`;
    } catch (err) {
      $('etat-drive').textContent = '';
      vider($('fichiers-exercice'), h('p', { class: 'erreur' }, `Lecture du Drive impossible : ${err.message}`));
    } finally {
      $('btn-actualiser').disabled = false;
    }
  }

  $('btn-actualiser').addEventListener('click', () => { charger(true); panneau?.recharger(); });
  ouvrirGrille();
  afficherVisionneuse(null);
  await charger(false);
}

/** Panneau « Livraison » : s'ouvre d'un clic, se ferme par Échap, Fermer ou un clic à côté. */
function installerDialogue() {
  const dialogue = $('dialogue-livraison');
  $('btn-livraison').addEventListener('click', () => dialogue.showModal());
  $('fermer-livraison').addEventListener('click', () => dialogue.close());
  dialogue.addEventListener('click', (ev) => { if (ev.target === dialogue) dialogue.close(); });
}

/** Panneau de la grille repliable : bouton et touche G (jamais pendant une saisie). */
function installerRepli() {
  const colonnes = document.querySelector('.colonnes');
  const bouton = $('btn-grille');
  const appliquer = (replie) => {
    colonnes.classList.toggle('grille-repliee', replie);
    bouton.setAttribute('aria-expanded', String(!replie));
    bouton.textContent = replie ? '◂ Grille' : 'Replier ▸';
    bouton.title = replie ? 'Déplier la grille (G)' : 'Replier la grille (G)';
    try { localStorage.setItem(CLE_GRILLE_REPLIEE, replie ? '1' : '0'); } catch { /* sans importance */ }
  };
  const basculer = () => appliquer(!colonnes.classList.contains('grille-repliee'));
  appliquer(localStorage.getItem(CLE_GRILLE_REPLIEE) === '1');
  bouton.addEventListener('click', basculer);
  document.addEventListener('keydown', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey || raccourcisInactifs(ev)) return;
    if (ev.key === 'g' || ev.key === 'G') basculer();
  });
}

/** J / K : élève suivant / précédent, dans l'ordre du filtre choisi sur Promo. */
function installerNavigation(eleves, eleve, terminerEcritures, peutQuitter) {
  const filtre = filtreCourant();
  let ordre = eleves.filter(filtre.garde);
  if (!ordre.some((e) => e.id === eleve.id)) ordre = eleves;
  const index = ordre.findIndex((e) => e.id === eleve.id);
  const precedent = ordre[index - 1];
  const suivant = ordre[index + 1];

  let enPartance = false;
  const aller = async (cible) => {
    if (!cible || enPartance || !peutQuitter()) return;
    enPartance = true;
    $('etat-drive').textContent = 'Enregistrement…';
    await terminerEcritures().catch(() => {});
    window.location.href = `eleve.html?id=${cible.id}`;
  };
  const btnP = $('btn-precedent');
  const btnS = $('btn-suivant');
  btnP.disabled = !precedent;
  btnS.disabled = !suivant;
  if (precedent) btnP.title = `Élève précédent (K) : ${nomComplet(precedent)}`;
  if (suivant) btnS.title = `Élève suivant (J) : ${nomComplet(suivant)}`;
  btnP.addEventListener('click', () => aller(precedent));
  btnS.addEventListener('click', () => aller(suivant));

  document.addEventListener('keydown', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (raccourcisInactifs(ev)) return; // jamais pendant une saisie ni avec un panneau ouvert
    if (ev.key === 'j' || ev.key === 'J') aller(suivant);
    if (ev.key === 'k' || ev.key === 'K') aller(precedent);
  });
}

function afficherErreurPage(message) {
  const page = $('page');
  vider(page, h('div', { class: 'page' }, h('p', { class: 'erreur' }, message), h('a', { href: 'promo.html' }, '← Retour à la promo')));
  page.hidden = false;
}

// Démarrage en dernier : toutes les déclarations ci-dessus sont initialisées.
const prof = await exigerProf();
if (prof) await demarrer(prof);
