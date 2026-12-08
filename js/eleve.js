import { exigerProf } from './auth.js';
import { afficherEntete } from './entete.js';
import { listerEleves, filtreCourant, nomComplet } from './eleves.js';
import { arbreEleve, heureLecture, estImage, estVideo, urlVignette } from './drive.js';
import { vueExercice, statut, planche, tousLesFichiers, sansPrefixe } from './livraison.js';
import { h, vider, raccourcisInactifs, messageChargement } from './dom.js';
import { ouvrirVisionneuseImage } from './visionneuse-image.js';
import { ouvrirVisionneuseVideo } from './visionneuse-video.js';
import { ouvrirComparaison } from './comparaison.js';
import { choisirComparaison } from './dialogue-comparer.js';
import { propositionComparaison } from './choix-comparaison.js';
import { listerExercices, exerciceCourant, choisirExercice, libelleDepartements } from './evaluations.js';
import { ouvrirPanneauGrille } from './panneau-grille.js';
import { estConcerne } from './grille.js';

const CLE_GRILLE_REPLIEE = 'eleve:grille-repliee';
const CLE_VUE = 'eleve:vue'; // 'exercice' ou 'rendu', gardée d'un élève à l'autre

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
  let visionneuse = null; // visionneuse ouverte (image, vidéo ou comparaison)
  let comparee = null; // { avant, apres } : identifiants, pendant une comparaison
  let panneau = null; // grille de notation
  const colonnes = document.querySelector('.colonnes');

  // Avant de changer d'élève ou d'exercice : attendre la fin des enregistrements.
  const terminerEcritures = () => Promise.all([panneau?.attendre(), visionneuse?.attendre()]);
  const peutFermer = () => visionneuse?.peutFermer?.() ?? true; // faux : commentaire vidéo à garder
  installerNavigation(eleves, eleve, terminerEcritures, peutFermer);
  installerRepli(colonnes);
  installerVues(colonnes);

  // --- Exercice -----------------------------------------------------------------
  const choix = $('choix-exercice');
  vider(choix, exercices.map((x) => h('option', { value: x.id, selected: x.id === exercice?.id },
    estConcerne(x, eleve) ? x.nom : `${x.nom} (non concerné)`)));
  choix.addEventListener('change', async () => {
    if (!peutFermer()) { choix.value = exercice.id; return; }
    choix.blur(); // J, K, T et les outils répondent tout de suite
    await terminerEcritures().catch(() => {});
    exercice = exercices.find((x) => x.id === choix.value);
    choisirExercice(exercice.id);
    ouvrirGrille();
    afficherFichiers();
    visionneuse?.changerExercice?.(exercice); // calques et commentaires de cet exercice
  });

  function ouvrirGrille() {
    panneau?.detruire();
    panneau = exercice
      ? ouvrirPanneauGrille($('grille'), { eleve, exercice })
      : (vider($('grille'), h('p', { class: 'discret' }, 'Aucun exercice.')), null);
  }

  // --- Fichiers -----------------------------------------------------------------
  /** Ouvre un fichier, ou aucun (null). L'exercice et la grille ne changent pas. */
  function selectionner(idFichier) {
    if (idFichier === selection && visionneuse) return; // déjà ouvert
    if (!peutFermer()) return;
    selection = idFichier;
    for (const el of document.querySelectorAll('[data-fichier]')) {
      el.classList.toggle('selectionne', el.dataset.fichier === idFichier);
    }
    afficherVisionneuse(fichiers.find((f) => f.id === idFichier) ?? null);
  }

  function carteFichier(f, { taille = 640, classe = '' } = {}) {
    const url = urlVignette(f, taille);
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
      class: `vignette ${classe} ${selection === f.id ? 'selectionne' : ''}`,
      'data-fichier': f.id,
      title: `${f.chemin ? `${f.chemin}/` : ''}${f.name}${f.aTrier ? '\nÀ trier : montré dans tous les exercices de ce dossier' : ''}`,
      onclick: () => selectionner(f.id),
    },
    h('span', { class: 'vignette-image' }, image),
    h('span', { class: 'vignette-legende' }, sansPrefixe(f.name, eleve)),
    f.aTrier ? h('span', { class: 'a-trier' }, 'à trier') : null);
  }

  let vue = null; // fichiers de l'exercice choisi

  /** Vue « Exercice » : ses rendus en grandes vignettes, captures repliées dessous. */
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
      vider(zone, h('p', { class: 'discret' }, 'Rendu hors Drive : aucun fichier à montrer pour cet exercice. Toute la livraison reste dans « Tout le rendu » (T).'));
      return;
    }
    $('compte-exercice').textContent = etat.vide ? dossiers : `${dossiers} · ${etat.texte}`;
    vider(zone,
      vue.rendus.length
        ? h('div', { class: 'vignettes' }, vue.rendus.map((f) => carteFichier(f)))
        : h('p', { class: 'discret' }, 'Rien de reconnu pour cet exercice. Toute la livraison reste dans « Tout le rendu » (T).'),
      vue.captures.length
        ? h('details', { class: 'captures' },
          h('summary', null, `Captures (${vue.captures.length})`),
          h('div', { class: 'vignettes' }, vue.captures.map((f) => carteFichier(f))))
        : null);
  }

  /** Vue « Tout le rendu » : la livraison entière par dossier, l'exercice mis en avant. */
  function afficherPlanche() {
    if (!arbre) return;
    const { groupes, vides } = planche(arbre);
    const deExercice = vue?.affiches ?? new Set();
    const classe = (f) => {
      if (!deExercice.size) return ''; // exercice sans fichier : rien à distinguer
      return deExercice.has(f.id) ? 'de-exercice' : 'attenue';
    };
    $('compte-rendu').textContent = `${fichiers.length} fichier${fichiers.length > 1 ? 's' : ''}`;
    vider($('planche'),
      groupes.map((g) => h('section', { class: 'groupe', 'data-chemin': g.chemin },
        h('h3', null, g.chemin || 'racine du dossier', ' ', h('span', { class: 'discret' }, g.fichiers.length)),
        h('div', { class: 'vignettes' }, g.fichiers.map((f) => carteFichier(f, { taille: 320, classe: classe(f) }))))),
      groupes.length ? null : h('p', { class: 'discret' }, 'Aucun fichier livré.'),
      vides.length ? h('p', { class: 'discret dossiers-vides' }, `Dossiers vides : ${vides.join(', ')}`) : null);
  }

  function afficherFichiers() {
    afficherFichiersExercice();
    afficherPlanche();
  }

  // --- Visionneuse -----------------------------------------------------------------
  /** Ferme la visionneuse ouverte et adapte la page : `mode` = '' (rien), 'fichier' ou 'comparaison'. */
  function preparerVisionneuse(mode, lisible = true) {
    visionneuse?.detruire();
    visionneuse = null;
    comparee = null;
    colonnes.classList.toggle('sans-fichier', !mode);
    colonnes.classList.toggle('en-comparaison', mode === 'comparaison');
    const zone = $('visionneuse');
    zone.hidden = !mode;
    zone.classList.toggle('avec-image', Boolean(mode) && lisible);
    vider(zone);
    return zone;
  }

  function afficherVisionneuse(f) {
    const lisible = Boolean(f && (estImage(f.name) || estVideo(f.name)));
    const zone = preparerVisionneuse(f ? 'fichier' : '', lisible);
    if (!f) return;
    const lien = f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`;
    const corps = h('div', { class: 'vis-corps' });
    vider(zone,
      h('div', { class: 'vis-entete' },
        h('div', null,
          h('h2', { class: 'nom-fichier' }, f.name),
          h('span', { class: 'discret' }, f.chemin || 'racine du dossier')),
        h('div', { class: 'vis-actions' },
          h('a', { href: lien, target: '_blank', rel: 'noopener noreferrer', class: 'bouton secondaire' }, 'Ouvrir dans Drive'),
          h('button', { type: 'button', class: 'secondaire', id: 'btn-fermer', title: 'Fermer le fichier', onclick: () => selectionner(null) }, '✕ Fermer'))),
      lisible ? corps : h('p', { class: 'discret' }, explication(f.name)));
    if (!lisible) return;
    visionneuse = estImage(f.name)
      ? ouvrirVisionneuseImage(corps, { prof, eleve, fichier: f, exercice, zoneCalques: $('calques') })
      : ouvrirVisionneuseVideo(corps, { prof, eleve, fichier: f, exercice });
  }

  // --- Comparaison -----------------------------------------------------------------
  function comparer(avant, apres) {
    if (!peutFermer()) return;
    const corps = h('div', { class: 'vis-corps' });
    vider(preparerVisionneuse('comparaison'), corps);
    comparee = { avant: avant.id, apres: apres.id };
    visionneuse = ouvrirComparaison(corps, {
      prof, eleve, exercice, avant, apres,
      quitter: () => { if (peutFermer()) afficherVisionneuse(fichiers.find((f) => f.id === selection) ?? null); },
      inverser: () => comparer(apres, avant),
    });
  }

  $('btn-comparer').addEventListener('click', () => choisirComparaison($('dialogue-comparer'), {
    groupes: planche(arbre).groupes,
    eleve,
    proposition: comparee ?? propositionComparaison(fichiers, eleve, visionneuse?.idFichier ?? null),
    surChoix: comparer,
  }));

  // --- Lecture du Drive ------------------------------------------------------------
  const afficherErreurDrive = (texte) => {
    for (const id of ['fichiers-exercice', 'planche']) vider($(id), h('p', { class: 'erreur' }, texte));
  };

  async function charger(forcer) {
    if (!eleve.drive_folder_id) {
      afficherErreurDrive('Pas de dossier Drive pour cet élève.');
      return;
    }
    $('btn-actualiser').disabled = true;
    $('etat-drive').textContent = 'Lecture du Drive…';
    try {
      const lecture = await arbreEleve(eleve.drive_folder_id, { forcer });
      arbre = lecture.arbre;
      fichiers = tousLesFichiers(arbre);
      $('btn-comparer').disabled = false;
      if (selection && !fichiers.some((f) => f.id === selection)) selection = null;
      afficherFichiers();
      if (visionneuse && (visionneuse.comparaison || visionneuse.idFichier === selection)) {
        visionneuse.recharger(); // même fichier : on relit seulement calques ou commentaires
      } else {
        afficherVisionneuse(fichiers.find((f) => f.id === selection) ?? null);
      }
      $('etat-drive').textContent = `Drive lu à ${heureLecture(lecture.lu)}`;
    } catch (err) {
      $('etat-drive').textContent = '';
      afficherErreurDrive(`Lecture du Drive impossible : ${err.message}`);
    } finally {
      $('btn-actualiser').disabled = false;
    }
  }

  $('btn-actualiser').addEventListener('click', () => { charger(true); panneau?.recharger(); });
  ouvrirGrille();
  afficherVisionneuse(null);
  await charger(false);
}

/** Vues « Exercice » et « Tout le rendu » : boutons et touche T (jamais pendant une saisie). */
function installerVues(colonnes) {
  const boutons = [...$('bascule-vue').children];
  let vue;
  const choisir = (v) => {
    vue = v;
    $('vue-exercice').hidden = v !== 'exercice';
    $('vue-rendu').hidden = v !== 'rendu';
    for (const b of boutons) b.setAttribute('aria-pressed', String(b.dataset.vue === v));
    document.querySelector('.fichiers').scrollTop = 0;
    try { localStorage.setItem(CLE_VUE, v); } catch { /* sans importance */ }
  };
  choisir(localStorage.getItem(CLE_VUE) === 'rendu' ? 'rendu' : 'exercice');
  for (const b of boutons) b.addEventListener('click', () => choisir(b.dataset.vue));
  document.addEventListener('keydown', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey || ev.repeat || raccourcisInactifs(ev)) return;
    if (colonnes.classList.contains('en-comparaison')) return; // les fichiers ne sont pas à l'écran
    if (ev.key === 't' || ev.key === 'T') choisir(vue === 'rendu' ? 'exercice' : 'rendu');
  });
}

/** Panneau de la grille repliable : bouton et touche G (jamais pendant une saisie). */
function installerRepli(colonnes) {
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
