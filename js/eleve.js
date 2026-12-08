import { exigerProf } from './auth.js';
import { afficherEntete } from './entete.js';
import { listerEleves, filtreCourant, nomComplet } from './eleves.js';
import { arbreEleve, heureLecture, estImage, estVideo, oublierImage } from './drive.js';
import { completer, sansSaut } from './liste-fichiers.js';
import { toutesLes } from './periodique.js';
import { fabriqueVignettes } from './vignettes.js';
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
import { remplirMenuExercices } from './vues.js';
import { peutNoter } from './droits.js';

const CLE_GRILLE_REPLIEE = 'eleve:grille-repliee';
const CLE_VUE = 'eleve:vue'; // 'exercice' ou 'rendu', gardée d'un élève à l'autre
const PERIODE_DRIVE = 3 * 60 * 1000; // nouveaux dépôts cherchés en arrière-plan
const LECTURE_RECENTE = 20 * 1000; // à l'ouverture, pas de relecture si le Drive vient d'être lu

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

  let exercice = exerciceCourant(exercices, prof);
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
  // Nouvelle version du site : rien n'est rechargé avant la fin des enregistrements.
  document.addEventListener('avant-rechargement', (ev) => {
    if (!peutFermer()) { ev.preventDefault(); return; }
    ev.detail.attentes.push(terminerEcritures().then(() => {
      if (document.querySelector('.grille-etat.erreur, .vi-enregistrement.erreur')) throw new Error('enregistrement en échec');
    }));
  });

  // --- Exercice -----------------------------------------------------------------
  const choix = $('choix-exercice');
  remplirMenuExercices(choix, {
    exercices, prof, choisi: exercice, libelle: (x) => (estConcerne(x, eleve) ? x.nom : `${x.nom} (non concerné)`),
  });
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
      ? ouvrirPanneauGrille($('grille'), { eleve, exercice, lectureSeule: !peutNoter(prof, exercice) })
      : (vider($('grille'), h('p', { class: 'discret' }, 'Aucun exercice.')), null);
  }

  // --- Fichiers -----------------------------------------------------------------
  /** Une vignette a un lien expiré : relit la livraison, sans redessiner la page. */
  const imageVignette = fabriqueVignettes(async () => {
    const lecture = await arbreEleve(eleve.drive_folder_id, { forcer: true });
    retenir(lecture);
    montrerNouveaux();
    return fichiers;
  });

  let lueA = 0; // heure de la lecture du Drive retenue
  function retenir(lecture) {
    if (lecture.lu >= lueA) { // sinon une lecture plus récente est arrivée avant
      lueA = lecture.lu;
      arbre = lecture.arbre;
      fichiers = tousLesFichiers(arbre);
    }
    $('etat-drive').textContent = `Drive lu à ${heureLecture(lueA)}`;
  }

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

  const imageCarte = (f, taille) => imageVignette(f, taille, h('span', { class: 'vignette-ext' }, extension(f.name)));
  /** Change si l'élève remplace ou renomme le fichier, ou quand Google a préparé sa miniature. */
  const etatFichier = (f) => [f.modifiedTime, f.name, Boolean(f.thumbnailLink)].join('|');
  const titreCarte = (f) => `${f.chemin ? `${f.chemin}/` : ''}${f.name}${f.aTrier ? '\nÀ trier : montré dans tous les exercices de ce dossier' : ''}`;

  function carteFichier(f, { taille = 640, classe = '', nouveau = false } = {}) {
    return h('button', {
      type: 'button',
      class: `vignette ${classe} ${selection === f.id ? 'selectionne' : ''}`,
      'data-fichier': f.id,
      'data-taille': taille,
      'data-etat': etatFichier(f),
      title: titreCarte(f),
      onclick: () => selectionner(f.id),
    },
    h('span', { class: 'vignette-image' }, imageCarte(f, taille), nouveau ? h('span', { class: 'vignette-nouveau' }, 'Nouveau') : null),
    h('span', { class: 'vignette-legende' }, sansPrefixe(f.name, eleve)),
    f.aTrier ? h('span', { class: 'a-trier' }, 'à trier') : null);
  }

  let vue = null; // fichiers de l'exercice choisi

  /** Fichier déjà affiché : remplacé ou renommé par l'élève, sa vignette suit, sans bouger. */
  function majCarte(carte, f) {
    carte.disabled = false;
    carte.classList.remove('retiree');
    carte.title = titreCarte(f);
    if (carte.dataset.etat === etatFichier(f)) return;
    carte.dataset.etat = etatFichier(f);
    carte.querySelector('.vignette-legende').textContent = sansPrefixe(f.name, eleve);
    carte.querySelector('.vignette-image').firstChild.replaceWith(imageCarte(f, Number(carte.dataset.taille)));
    if (visionneuse?.idFichier !== f.id && !visionneuse?.comparaison) oublierImage(f.id);
  }

  /** Fichier retiré du Drive : la vignette reste à sa place, grisée, jusqu'au prochain affichage. */
  function retirerCarte(carte) {
    carte.disabled = true;
    carte.classList.add('retiree');
    carte.title = 'Retiré du Drive';
  }

  /** Vue « Exercice » : ses rendus en grandes vignettes, captures repliées dessous. */
  function completerExercice(nouveau) {
    $('titre-exercice').textContent = exercice ? exercice.nom : 'Fichiers de l’exercice';
    const note = $('note-exercice');
    const zone = $('fichiers-exercice');
    if (!exercice || !arbre) return [];
    const concerne = estConcerne(exercice, eleve);
    note.hidden = concerne;
    note.textContent = concerne ? '' : `Non concerné : exercice réservé aux ${libelleDepartements(exercice)}.`;
    vue = vueExercice(arbre, exercice, eleve);
    const etat = statut(vue);
    const dossiers = exercice.dossiers.join(' + ');
    if (!exercice.dossiers.length) {
      $('compte-exercice').textContent = 'hors Drive';
      vider(zone, h('p', { class: 'discret' }, 'Rendu hors Drive : aucun fichier à montrer pour cet exercice. Toute la livraison reste dans « Tout le rendu » (T).'));
      return [];
    }
    $('compte-exercice').textContent = etat.vide ? dossiers : `${dossiers} · ${etat.texte}`;
    const vignettes = () => h('div', { class: 'vignettes' });
    const ajouts = completer(zone, [
      { cle: 'rendus', fichiers: vue.rendus },
      ...(vue.captures.length ? [{ cle: 'captures', fichiers: vue.captures }] : []),
    ], {
      creerListe: ({ cle }) => (cle === 'rendus'
        ? h('div', null, h('p', { class: 'discret', 'data-vide': true }, 'Rien de reconnu pour cet exercice. Toute la livraison reste dans « Tout le rendu » (T).'), vignettes())
        : h('details', { class: 'captures' }, h('summary', null), vignettes())),
      creerCarte: (f) => carteFichier(f, { nouveau }),
      majCarte,
      retirerCarte,
    });
    const resume = zone.querySelector('.captures > summary');
    if (resume) resume.textContent = `Captures (${vue.captures.length})`;
    return ajouts;
  }

  /** Vue « Tout le rendu » : la livraison entière par dossier, l'exercice mis en avant. */
  function completerPlanche(nouveau) {
    if (!arbre) return [];
    const zone = $('planche');
    const { groupes, vides } = planche(arbre);
    const deExercice = vue?.affiches ?? new Set();
    const classe = (f) => {
      if (!deExercice.size) return ''; // exercice sans fichier : rien à distinguer
      return deExercice.has(f.id) ? 'de-exercice' : 'attenue';
    };
    $('compte-rendu').textContent = `${fichiers.length} fichier${fichiers.length > 1 ? 's' : ''}`;
    const ajouts = completer(zone, groupes.map((g) => ({ cle: g.chemin, fichiers: g.fichiers })), {
      creerListe: ({ cle }) => h('section', { class: 'groupe', 'data-chemin': cle },
        h('h3', null, cle || 'racine du dossier', ' ', h('span', { class: 'discret' })),
        h('div', { class: 'vignettes' })),
      creerCarte: (f) => carteFichier(f, { taille: 320, classe: classe(f), nouveau }),
      majCarte,
      retirerCarte,
    });
    for (const g of groupes) zone.querySelector(`[data-chemin="${CSS.escape(g.chemin)}"] h3 span`).textContent = g.fichiers.length;
    zone.querySelector('.dossiers-vides')?.remove();
    const pied = !groupes.length ? 'Aucun fichier livré.' : vides.length ? `Dossiers vides : ${vides.join(', ')}` : '';
    if (pied) zone.append(h('p', { class: 'discret dossiers-vides' }, pied));
    return ajouts;
  }

  /** Affiche tout, à neuf. */
  function afficherFichiers() {
    vider($('fichiers-exercice'));
    vider($('planche'));
    completerExercice(false);
    completerPlanche(false);
    aMontrer = false;
  }

  // --- Nouveaux dépôts ----------------------------------------------------------
  const defileur = document.querySelector('.fichiers');
  let aMontrer = false; // des ajouts attendent que la souris s'écarte

  /** Ajoute ce qui vient d'arriver, sans saut. */
  function montrerNouveaux() {
    if (!$('fichiers-exercice').querySelector('[data-liste]') && !$('planche').querySelector('[data-liste]')) {
      afficherFichiers(); // rien d'affiché jusqu'ici : message d'erreur ou dossier vide
      return;
    }
    aMontrer = !sansSaut(defileur, () => [...completerExercice(true), ...completerPlanche(true)]);
  }
  for (const type of ['pointerleave', 'pointerover']) defileur.addEventListener(type, () => { if (aMontrer) requestAnimationFrame(() => { if (aMontrer) montrerNouveaux(); }); });

  /** Relit le Drive en arrière-plan ; la visionneuse et la grille ne sont pas touchées. */
  let relecture = false;
  async function chercherNouveaux() {
    if (!eleve.drive_folder_id || relecture || $('btn-actualiser').disabled) return;
    relecture = true;
    try {
      retenir(await arbreEleve(eleve.drive_folder_id, { forcer: true }));
      montrerNouveaux();
      $('btn-comparer').disabled = false;
    } catch { /* Drive injoignable : prochain essai dans trois minutes */ } finally {
      relecture = false;
    }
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
    imageVignette,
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
      retenir(lecture);
      $('btn-comparer').disabled = false;
      if (selection && !fichiers.some((f) => f.id === selection)) selection = null;
      afficherFichiers();
      if (visionneuse && (visionneuse.comparaison || visionneuse.idFichier === selection)) {
        visionneuse.recharger(); // même fichier : on relit seulement calques ou commentaires
      } else {
        afficherVisionneuse(fichiers.find((f) => f.id === selection) ?? null);
      }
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
  if (Date.now() - lueA > LECTURE_RECENTE) chercherNouveaux();
  toutesLes(PERIODE_DRIVE, chercherNouveaux);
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
