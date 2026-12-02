import { exigerProf } from './auth.js';
import { afficherEntete } from './entete.js';
import { listerEleves, filtreCourant, nomComplet } from './eleves.js';
import { arbreEleve, heureLecture, estImage, urlVignette } from './drive.js';
import { evaluer, vueExercice } from './checklist.js';
import { h, vider, raccourcisInactifs, messageChargement } from './dom.js';
import { ouvrirVisionneuseImage } from './visionneuse-image.js';
import { listerExercices, exerciceCourant, choisirExercice, libelleDepartements } from './evaluations.js';
import { ouvrirPanneauGrille } from './panneau-grille.js';
import { estConcerne } from './grille.js';

const CLE_GRILLE_REPLIEE = 'eleve:grille-repliee';

const $ = (id) => document.getElementById(id);

function iconeFichier(f) {
  if (f.statut === 'non-reconnu') return { icone: '?', classe: 'statut-inconnu', titre: 'Nom non reconnu' };
  if (f.alertes.length) return { icone: '⚠', classe: 'statut-alerte', titre: 'À vérifier' };
  if (f.statut === 'specifique') return { icone: '·', classe: 'statut-neutre', titre: 'Spécifique à un département' };
  return { icone: '✓', classe: 'statut-ok', titre: 'Reconnu' };
}

const extension = (nom) => (nom.includes('.') ? nom.split('.').pop().toUpperCase().slice(0, 4) : '?');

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
  let resultat = null;
  let visionneuse = null; // visionneuse d'image ouverte
  let panneau = null; // grille de notation
  const dossiersOuverts = new Set(); // « Reste de la livraison » : dossiers dépliés

  // Avant de changer d'élève ou d'exercice : attendre la fin des enregistrements.
  const terminerEcritures = () => Promise.all([panneau?.attendre(), visionneuse?.attendre()]);
  installerNavigation(eleves, eleve, terminerEcritures);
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
    selection = idFichier;
    for (const el of document.querySelectorAll('[data-fichier]')) {
      el.classList.toggle('selectionne', el.dataset.fichier === idFichier);
    }
    afficherVisionneuse(resultat?.fichiers.find((f) => f.id === idFichier) ?? null);
  }

  const boutonFichier = (f, texte = f.name, avantClic) => {
    const { icone, classe, titre } = iconeFichier(f);
    return h('button', {
      type: 'button',
      class: `fichier ${selection === f.id ? 'selectionne' : ''}`,
      'data-fichier': f.id,
      onclick: () => { avantClic?.(); selectionner(f.id); },
    }, h('span', { class: `statut ${classe}`, title: titre }, icone), h('span', { class: 'nom-fichier' }, texte));
  };

  function carteFichier(f, legende) {
    const { icone, classe, titre } = iconeFichier(f);
    const url = urlVignette(f);
    const repli = h('span', { class: 'vignette-ext' }, extension(f.name));
    const image = url
      ? h('img', {
        src: url, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer',
        onerror: (ev) => ev.target.replaceWith(repli), // lien expiré : « Actualiser » le renouvelle
      })
      : repli;
    return h('button', {
      type: 'button',
      class: `vignette ${selection === f.id ? 'selectionne' : ''}`,
      'data-fichier': f.id,
      title: [f.name, ...f.alertes.map((a) => `⚠ ${a.message}`)].join('\n'),
      onclick: () => selectionner(f.id),
    },
    h('span', { class: 'vignette-image' }, image),
    h('span', { class: 'vignette-legende' }, legende),
    h('span', { class: 'vignette-nom' }, h('span', { class: `statut ${classe}`, title: titre }, icone), ' ', f.name));
  }

  const carteManquante = (legende) => h('div', { class: 'vignette manquante', title: `${legende} : manquant` },
    h('span', { class: 'vignette-image' }, 'manquant'),
    h('span', { class: 'vignette-legende' }, legende));

  let vue = null; // vue de l'exercice choisi (fichiers mis en avant)

  /** Haut de la colonne : fichiers de l'exercice, éléments manquants grisés à leur place. */
  function afficherFichiersExercice() {
    $('titre-exercice').textContent = exercice ? exercice.nom : 'Fichiers de l’exercice';
    const note = $('note-exercice');
    const zone = $('fichiers-exercice');
    if (!exercice || !resultat) return;
    const concerne = estConcerne(exercice, eleve);
    note.hidden = concerne;
    note.textContent = concerne ? '' : `Non concerné : exercice réservé aux ${libelleDepartements(exercice)}.`;
    vue = vueExercice(resultat, exercice);
    const horsDrive = !exercice.dossiers.length;
    const dossiers = exercice.dossiers.join(' + ');
    $('compte-exercice').textContent = horsDrive ? 'hors Drive' : (vue.total ? `${dossiers} · ${vue.presents}/${vue.total}` : dossiers);
    if (horsDrive) {
      vider(zone, h('p', { class: 'discret' }, 'Rendu hors Drive : pas de fichiers à mettre en avant. Toute la livraison reste accessible ci-dessous.'));
      return;
    }

    const parId = new Map(resultat.fichiers.map((f) => [f.id, f]));
    const cartes = [];
    for (const item of vue.items) {
      // Rien de déposé pour cet élément : une seule case « manquant », même s'il a deux parties.
      if (item.parties.every((p) => !p.fichiers.length)) {
        cartes.push(carteManquante(item.libelle));
        continue;
      }
      const deja = new Set();
      for (const partie of item.parties) {
        for (const idF of partie.fichiers) {
          if (deja.has(idF)) continue;
          deja.add(idF);
          const legende = item.parties.length > 1 ? `${item.libelle} · ${partie.libelle}` : item.libelle;
          cartes.push(carteFichier(parId.get(idF), legende));
        }
        if (!partie.fichiers.length) cartes.push(carteManquante(`${item.libelle} · ${partie.libelle}`)); // une capture sur deux
      }
    }
    vider(zone,
      cartes.length ? h('div', { class: 'vignettes' }, cartes) : null,
      vue.autres.length ? h('h3', { class: 'vignettes-titre' }, 'Autres fichiers du dossier') : null,
      vue.autres.length ? h('div', { class: 'vignettes' }, vue.autres.map((f) => carteFichier(f, f.elements[0] ?? 'non reconnu'))) : null,
      !cartes.length && !vue.autres.length ? h('p', { class: 'discret' }, 'Aucun fichier attendu ni déposé dans ce dossier.') : null);
  }

  /**
   * « Reste de la livraison » : tout ce qui n'est pas montré en haut, dossiers repliés.
   * Un dossier de l'exercice n'y apparaît que s'il garde des fichiers non montrés
   * (ex. les fichiers VISAGE quand l'exercice Main est choisi).
   */
  function afficherReste() {
    if (!arbre || !resultat) return;
    $('titre-reste').textContent = exercice?.dossiers.length ? 'Reste de la livraison' : 'Livraison';
    const parId = new Map(resultat.fichiers.map((f) => [f.id, f]));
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
      ...fichiersRestants(n).map((f) => boutonFichier(parId.get(f.id))),
    ];
    vider($('reste-livraison'), contenu(arbre));
  }

  function afficherGauche() {
    afficherFichiersExercice();
    afficherReste();
  }

  // --- Panneau Livraison (checklist complète) ------------------------------------
  function afficherLivraison(res) {
    vider($('btn-livraison'),
      'Livraison ', h('strong', null, `${res.presents}/${res.total}`),
      res.anomalies ? h('span', { class: 'alerte' }, ` ⚠ ${res.anomalies}`) : null);
    const note = $('note-departement');
    note.hidden = Boolean(res.departement);
    note.textContent = `Département non renseigné : seuls les ${res.total} éléments communs sont comptés.`;

    const fermer = () => $('dialogue-livraison').close();
    const parId = new Map(res.fichiers.map((f) => [f.id, f]));
    const groupes = new Map();
    for (const item of res.items) {
      if (!groupes.has(item.groupe)) groupes.set(item.groupe, []);
      groupes.get(item.groupe).push(item);
    }
    vider($('checklist'), [...groupes].map(([groupe, items]) => h('div', { class: 'groupe' },
      h('h3', null, groupe, ' ', h('span', { class: 'discret' }, `${items.filter((i) => i.present).length}/${items.length}`)),
      h('ul', { class: 'checklist' }, items.map((item) => {
        const fichiers = item.parties.flatMap((p) => p.fichiers.map((idF) => parId.get(idF)));
        const manquantes = fichiers.length && item.parties.length > 1 ? item.parties.filter((p) => !p.fichiers.length) : [];
        return h('li', { class: item.present ? 'present' : 'manquant' },
          h('span', { class: 'coche', 'aria-label': item.present ? 'présent' : 'manquant' }, item.present ? '✓' : '✗'),
          h('div', null,
            h('span', { class: 'libelle' }, item.libelle),
            manquantes.length ? h('span', { class: 'discret' }, ` — manque : ${manquantes.map((p) => p.libelle).join(', ')}`) : null,
            fichiers.length ? h('div', { class: 'fichiers-item' }, fichiers.map((f) => boutonFichier(f, f.name, fermer))) : null));
      })))));

    const aVerifier = res.fichiers.filter((f) => f.alertes.length);
    $('section-anomalies').hidden = aVerifier.length === 0;
    vider($('anomalies'), aVerifier.map((f) => h('li', null,
      boutonFichier(f, f.chemin ? `${f.chemin}/${f.name}` : f.name, fermer),
      h('ul', { class: 'alertes' }, f.alertes.map((a) => h('li', null, a.message))))));
  }

  // --- Visionneuse -----------------------------------------------------------------
  function afficherVisionneuse(f) {
    const zone = $('visionneuse');
    visionneuse?.detruire();
    visionneuse = null;
    zone.classList.toggle('avec-image', Boolean(f && estImage(f.name)));
    if (!f) {
      vider(zone, h('p', { class: 'discret centre' }, 'Choisis un fichier à gauche. Les images JPG et PNG s’ouvrent ici.'));
      return;
    }
    const lien = f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`;
    const ouvrirDrive = h('a', { href: lien, target: '_blank', rel: 'noopener noreferrer', class: 'bouton secondaire' }, 'Ouvrir dans Drive');
    const alertes = f.alertes.length ? h('ul', { class: 'alertes' }, f.alertes.map((a) => h('li', null, a.message))) : null;

    if (estImage(f.name)) {
      const corps = h('div', { class: 'vis-corps' });
      vider(zone,
        h('div', { class: 'vis-entete' },
          h('div', null,
            h('h2', { class: 'nom-fichier' }, f.name),
            h('span', { class: 'discret' }, [f.chemin || 'racine du dossier', f.elements.length ? ` · ${f.elements.join(', ')}` : ''].join(''))),
          ouvrirDrive),
        alertes,
        corps);
      visionneuse = ouvrirVisionneuseImage(corps, { prof, eleve, fichier: f });
      return;
    }

    const video = /\.(mp4|mov|m4v|webm)$/i.test(f.name);
    vider(zone,
      h('h2', { class: 'nom-fichier' }, f.name),
      h('p', { class: 'discret' }, f.chemin || 'racine du dossier'),
      f.elements.length ? h('p', null, 'Reconnu comme : ', h('strong', null, f.elements.join(', '))) : null,
      alertes,
      h('p', null, ouvrirDrive),
      h('p', { class: 'discret' }, video ? 'La lecture vidéo arrive à l’étape 5 : en attendant, ouvre-la dans le Drive.' : 'Ce type de fichier s’ouvre dans le Drive.'));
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
      resultat = evaluer(arbre, eleve);
      afficherLivraison(resultat);
      afficherGauche();
      if (selection && !resultat.fichiers.some((f) => f.id === selection)) selection = null;
      if (visionneuse && visionneuse.idFichier === selection) {
        visionneuse.recharger(); // même image : on garde zoom et outil, on relit les annotations
      } else {
        afficherVisionneuse(resultat.fichiers.find((f) => f.id === selection) ?? null);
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
function installerNavigation(eleves, eleve, terminerEcritures) {
  const filtre = filtreCourant();
  let ordre = eleves.filter(filtre.garde);
  if (!ordre.some((e) => e.id === eleve.id)) ordre = eleves;
  const index = ordre.findIndex((e) => e.id === eleve.id);
  const precedent = ordre[index - 1];
  const suivant = ordre[index + 1];

  let enPartance = false;
  const aller = async (cible) => {
    if (!cible || enPartance) return;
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
