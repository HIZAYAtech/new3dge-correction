import { exigerProf } from './auth.js';
import { compte } from './entete.js';
import { listerEleves, ordrePromo, nomComplet, libelleDepartement } from './eleves.js';
import { arbreEleve, arbreEnCache, preparerEleve, heureLecture, estImage, estVideo, oublierImage } from './drive.js';
import { jetonDrive, jetonEnMain } from './acces-drive.js';
import { completer, sansSaut } from './liste-fichiers.js';
import { toutesLes } from './periodique.js';
import { fabriqueVignettes } from './vignettes.js';
import { vueExercice, statut, planche, tousLesFichiers, sansPrefixe } from './livraison.js';
import { h, vider, nomFichier, raccourcisInactifs, messageChargement } from './dom.js';
import { ouvrirVisionneuseImage } from './visionneuse-image.js';
import { ouvrirVisionneuseVideo } from './visionneuse-video.js';
import { ouvrirComparaison } from './comparaison.js';
import { ouvrirTableau } from './tableau.js';
import { completerPaire, propositionComparaison } from './choix-comparaison.js';
import { listerExercices, exercicesOuverts, exerciceCourant, choisirExercice, noterVisite } from './evaluations.js';
import { ouvrirPanneauGrille } from './panneau-grille.js';
import { estConcerne, criteresActifs, estEleveTest } from './grille.js';
import { ouvrirRegles, reglesAMontrer } from './regles.js';
import { optionsExercices } from './vues.js';
import { boutonIcone, icone, menu, messages, ranger, segmenteSouple, spinner } from './charte.js';
import { peutNoter } from './droits.js';
import { TELEPHONE, surTelephone, installerFeuille, installerGlisser, remplirBande, compteur } from './telephone.js';

const CLE_GRILLE_REPLIEE = 'eleve:grille-repliee';
const CLE_MEDIAS_MASQUES = 'eleve:medias-masques';
const CLE_VUE = 'eleve:vue'; // 'exercice' ou 'rendu', gardée d'un élève à l'autre
const CLE_TABLEAU = 'eleve:tableau'; // '1' : le Tableau reste ouvert d'un élève à l'autre (J/K)
const PERIODE_DRIVE = 3 * 60 * 1000; // nouveaux dépôts cherchés en arrière-plan
const LECTURE_RECENTE = 20 * 1000; // à l'ouverture, pas de relecture si le Drive vient d'être lu

// Affichages du fichier ouvert, au-dessus de l'image.
const SORTES = { image: estImage, sequence: estVideo };
const sorteDe = (f) => Object.keys(SORTES).find((s) => SORTES[s](f.name)) ?? null;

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
  $('compte').replaceWith(compte(prof));
  $('retour').prepend(icone('gauche', 14));
  $('barre').hidden = false;
  const id = new URLSearchParams(window.location.search).get('id');

  let eleves;
  let exercices;
  try {
    [eleves, exercices] = await Promise.all([listerEleves(), listerExercices()]);
  } catch (err) {
    afficherErreurPage(messageChargement('la liste des élèves et des exercices', err));
    return;
  }
  exercices = exercicesOuverts(exercices, prof);
  if (!exercices) { window.location.replace('accueil.html'); return; }
  const eleve = eleves.find((e) => e.id === id);
  if (!eleve) {
    afficherErreurPage('Élève introuvable.');
    return;
  }

  document.title = `${nomComplet(eleve)} — Correction New3dge`;
  $('titre').textContent = nomComplet(eleve);
  $('departement').textContent = eleve.departement ? `${eleve.departement[0].toUpperCase()}${eleve.departement.slice(1)}` : `Département ${libelleDepartement(null)}`;
  $('page').hidden = false;

  let exercice = exerciceCourant(exercices, prof);
  noterVisite(exercice?.id); // nouveaux dépôts comptés à partir d'ici, sur l'accueil
  let selection = null; // id du fichier affiché au centre
  let arbre = null;
  let fichiers = []; // tous les fichiers de la livraison
  let visionneuse = null; // visionneuse ouverte (image, vidéo ou comparaison)
  let comparee = null; // { avant, apres } : identifiants, pendant une comparaison
  let depuisTableau = null; // vue du Tableau quittée pour ouvrir un fichier : Échap y ramène
  let panneau = null; // grille de notation
  const travail = $('page');
  const avis = messages($('avis'));

  // Avant de changer d'élève ou d'exercice : attendre la fin des enregistrements.
  const terminerEcritures = () => Promise.all([panneau?.attendre(), visionneuse?.attendre()]);
  /** Promesse : faux s'il reste un commentaire vidéo à garder. */
  const peutFermer = async () => visionneuse?.peutFermer?.() ?? true;
  const navigation = installerNavigation(eleves, eleve, terminerEcritures, peutFermer);
  const { suivant } = navigation;
  // Téléphone : la notation est une feuille posée en bas, à trois crans (js/telephone.js).
  const feuille = installerFeuille(travail, $('panneau-grille'), $('grille'), navigation, () => montrerRegles(false));
  const replier = (idBouton, reglage) => installerRepli(travail, $(idBouton), reglage);
  const cote = replier('btn-grille', { classe: 'grille-repliee', cle: CLE_GRILLE_REPLIEE, touche: 'G', quoi: 'la colonne de droite' });
  const medias = replier('btn-medias', {
    classe: 'medias-masques', cle: CLE_MEDIAS_MASQUES, touche: 'P', quoi: 'les médias', possible: mediasACote,
    // En tête de la colonne ; repliée, le bouton passe au début de la barre au-dessus de l'image.
    placer: (bouton, masque) => (masque ? $('barre-affichages').prepend(bouton) : $('vues').append(bouton)),
  });
  installerVues(travail, medias);
  installerNoms(travail);
  // Nouvelle version du site : rien n'est rechargé avant la fin des enregistrements.
  document.addEventListener('avant-rechargement', (ev) => {
    if (visionneuse?.brouillon?.()) { // commentaire commencé : on demande, puis on recharge
      ev.preventDefault();
      peutFermer().then((oui) => { if (oui) ev.detail.relancer(); });
      return;
    }
    ev.detail.attentes.push(terminerEcritures().then(() => {
      if (document.querySelector('.grille-etat.erreur, .vi-enregistrement.erreur')) throw new Error('enregistrement en échec');
    }));
  });

  // --- Exercice -----------------------------------------------------------------
  const options = () => optionsExercices(exercices, prof, exercice, (x) => (estConcerne(x, eleve) ? x.nom : `${x.nom} (non concerné)`));
  // Un seul exercice : son nom, sans menu.
  const choix = exercice && exercices.length > 1 && menu({
    libelle: exercice.nom, classe: 'hz-btn hz-btn-sm', options: options(),
    async surChoix(id) {
      document.activeElement?.blur(); // J, K, T et les outils répondent tout de suite
      if (id === exercice.id || !(await peutFermer())) return;
      await terminerEcritures().catch(() => {});
      exercice = exercices.find((x) => x.id === id);
      choisirExercice(id);
      noterVisite(id);
      choix.definir(options(), exercice.nom);
      ouvrirGrille();
      afficherFichiers();
      visionneuse?.changerExercice?.(exercice); // calques et commentaires de cet exercice
    },
  });
  if (choix) $('choix-exercice').replaceWith(choix.element);
  else if (exercice) $('choix-exercice').replaceWith(h('span', { class: 'exercice-seul', id: 'exercice-seul' }, exercice.nom));

  function ouvrirGrille() {
    panneau?.detruire();
    const telephone = surTelephone();
    panneau = exercice
      ? ouvrirPanneauGrille($('grille'), {
        eleve, exercice, avis, lectureSeule: !peutNoter(prof, exercice),
        telephone, zoneEtat: telephone ? feuille.zoneEtat : null, surRegles: () => montrerRegles(false),
      })
      : (vider($('grille'), h('p', { class: 'discret' }, 'Aucun exercice.')), null);
    // Début d'une correction sur cet exercice : « Avant de corriger », une fois par jour au plus.
    if (exercice && peutNoter(prof, exercice) && estConcerne(exercice, eleve) && reglesAMontrer(exercice.id)) montrerRegles(true);
  }
  // Ordinateur ↔ téléphone (fenêtre redimensionnée, tablette tournée) : traits ou curseurs.
  TELEPHONE.addEventListener('change', () => { (panneau?.attendre() ?? Promise.resolve()).catch(() => {}).then(ouvrirGrille); });

  /** Règles de notation : « Avant de corriger », ou rouvertes par « i ». */
  let reglesOuvertes = false;
  async function montrerRegles(debut) {
    if (!exercice || reglesOuvertes) return;
    reglesOuvertes = true;
    try {
      await ouvrirRegles({ exercice, actifs: criteresActifs(exercice.grille, exercice), telephone: surTelephone(), debut });
    } finally {
      reglesOuvertes = false;
    }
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
    permettreAffichages();
  }

  /** Vignettes des fichiers à l'écran : l'ouvert, ou les deux comparés. */
  function surligner(ids) {
    for (const el of document.querySelectorAll('[data-fichier]')) el.classList.toggle('selectionne', ids.includes(el.dataset.fichier));
  }

  /** Ouvre un fichier, ou aucun (null). L'exercice et la grille ne changent pas. */
  async function selectionner(idFichier) {
    if (idFichier === selection && visionneuse && !comparee && !visionneuse.tableau) return; // déjà ouvert
    if (!(await peutFermer())) return;
    if (!idFichier) depuisTableau = null;
    selection = idFichier;
    surligner([idFichier]);
    afficherVisionneuse(fichiers.find((f) => f.id === idFichier) ?? null);
  }

  const imageCarte = (f, taille) => imageVignette(f, taille, h('span', { class: 'vignette-ext' }, extension(f.name)));
  /** Change si l'élève remplace ou renomme le fichier, ou quand Google a préparé sa miniature. */
  const etatFichier = (f) => [f.modifiedTime, f.name, Boolean(f.thumbnailLink)].join('|');
  const A_TRIER = 'À trier : montré dans tous les exercices de ce dossier';
  const cheminCarte = (f) => `${f.chemin ? `${f.chemin}/` : ''}${f.name}`;

  function carteFichier(f, { taille = 640, classe = '', nouveau = false } = {}) {
    return h('button', {
      type: 'button',
      class: `vignette ${classe} ${(comparee ? Object.values(comparee) : [selection]).includes(f.id) ? 'selectionne' : ''}`,
      'data-fichier': f.id,
      'data-taille': taille,
      'data-etat': etatFichier(f),
      'data-nom': cheminCarte(f),
      onclick: () => selectionner(f.id),
    },
    h('span', { class: 'vignette-image' }, imageCarte(f, taille), estVideo(f.name) ? h('span', { class: 'vignette-video hz-glass', 'data-theme': 'dark' }, icone('lecture', 16)) : null, nouveau ? h('span', { class: 'vignette-nouveau' }, 'Nouveau') : null),
    h('span', { class: 'vignette-legende' }, nomFichier(sansPrefixe(f.name, eleve))),
    f.aTrier ? h('span', { class: 'a-trier', title: A_TRIER }, 'À trier') : null);
  }

  let vue = null; // fichiers de l'exercice choisi

  /** Fichier déjà affiché : remplacé ou renommé par l'élève, sa vignette suit, sans bouger. */
  function majCarte(carte, f) {
    carte.disabled = false;
    carte.classList.remove('retiree');
    carte.title = '';
    carte.dataset.nom = cheminCarte(f);
    if (carte.dataset.etat === etatFichier(f)) return;
    carte.dataset.etat = etatFichier(f);
    vider(carte.querySelector('.vignette-legende'), nomFichier(sansPrefixe(f.name, eleve)));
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
    const zone = $('fichiers-exercice');
    if (!exercice || !arbre) return [];
    vue = vueExercice(arbre, exercice, eleve);
    const etat = statut(vue);
    const dossiers = exercice.dossiers.join(' + ');
    if (!exercice.dossiers.length) {
      $('compte-exercice').textContent = 'Hors Drive';
      vider(zone, h('p', { class: 'discret' }, 'Aucun fichier à montrer pour cet exercice. Toute la livraison reste dans « Tout le rendu » (T).'));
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
        : h('details', { class: 'captures' }, h('summary', null, icone('droite', 14), h('span')), vignettes())),
      creerCarte: (f) => carteFichier(f, { nouveau }),
      majCarte,
      retirerCarte,
    });
    const resume = zone.querySelector('.captures > summary > span');
    if (resume) resume.textContent = 'Captures';
    return ajouts;
  }

  /** Dans tout le rendu, les fichiers de l'exercice ressortent, les autres s'estompent. */
  function classeDansRendu(f) {
    const deExercice = vue?.affiches ?? new Set();
    if (!deExercice.size) return ''; // exercice sans fichier : rien à distinguer
    return deExercice.has(f.id) ? 'de-exercice' : 'attenue';
  }

  /** Vue « Tout le rendu » : la livraison entière par dossier, l'exercice mis en avant. */
  function completerPlanche(nouveau) {
    if (!arbre) return [];
    const zone = $('planche');
    const { groupes, vides } = planche(arbre);
    $('compte-rendu').textContent = `${fichiers.length} fichier${fichiers.length > 1 ? 's' : ''}`;
    const ajouts = completer(zone, groupes.map((g) => ({ cle: g.chemin, fichiers: g.fichiers })), {
      creerListe: ({ cle }) => h('section', { class: 'groupe', 'data-chemin': cle },
        h('h3', null, cle || 'Racine du dossier', ' ', h('span')),
        h('div', { class: 'vignettes' })),
      creerCarte: (f) => carteFichier(f, { taille: 320, classe: classeDansRendu(f), nouveau }),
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
    if (visionneuse?.tableau) visionneuse.recharger();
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
    } catch { /* Drive injoignable : prochain essai dans trois minutes */ } finally {
      relecture = false;
    }
  }

  // --- Affichages : Image, Comparer, Séquence, Tableau -------------------------------
  const vus = {}; // dernier fichier ouvert de chaque sorte
  const affichages = segmenteSouple({
    libelle: 'Affichage',
    options: [
      { id: 'image', libelle: 'Image', titre: '← → ou ↑ ↓ : fichier précédent ou suivant' },
      { id: 'comparer', libelle: 'Comparer', titre: 'Comparer deux fichiers' },
      { id: 'sequence', libelle: 'Séquence', titre: '← → : image par image ; ↑ ↓ : fichier précédent ou suivant' },
      { id: 'tableau', libelle: 'Tableau', titre: 'Tout le rendu sur une grande surface' },
    ],
    valeur: null,
    surChoix(id) {
      if (id === 'comparer') comparerDOffice();
      else if (id === 'tableau') afficherTableau(depuisTableau && { ...depuisTableau, choisi: selection });
      else selectionner(aOuvrir(id).id);
    },
  });
  $('affichages').replaceWith(affichages.element);
  // La place manque : un menu déroulant. 8 px : le bouton de la colonne de droite dépasse exprès (alignement).
  ranger($('barre-affichages'), [(oui) => affichages.enMenu(oui)], $('barre-affichages'), 8);

  /** La dernière image (ou vidéo) vue ; sinon la première de l'exercice ; sinon la première de la livraison. */
  function aOuvrir(sorte) {
    const deExercice = vue?.affiches ?? new Set();
    const bons = fichiers.filter((f) => SORTES[sorte](f.name));
    return bons.find((f) => f.id === vus[sorte]) ?? bons.find((f) => vue?.rendus.some((x) => x.id === f.id)) ?? bons.find((f) => deExercice.has(f.id)) ?? bons[0] ?? null;
  }

  function permettreAffichages() {
    for (const sorte of Object.keys(SORTES)) affichages.permettre(sorte, Boolean(aOuvrir(sorte)));
    affichages.permettre('comparer', Object.values(SORTES).some((bon) => fichiers.filter((f) => bon(f.name)).length > 1));
    affichages.permettre('tableau', fichiers.length > 0 || !arbre);
  }
  permettreAffichages();

  // --- Visionneuse -----------------------------------------------------------------
  const pourCommenter = { zoneCommentaires: $('commentaires'), avis, montrerPanneau: cote.montrer };

  /** Ferme la visionneuse ouverte et adapte la page : `mode` = '' (rien), 'fichier', 'comparaison' ou 'tableau'. */
  function preparerVisionneuse(mode) {
    visionneuse?.detruire();
    visionneuse = null;
    comparee = null;
    travail.classList.toggle('sans-fichier', !mode);
    travail.classList.toggle('en-comparaison', mode === 'comparaison');
    travail.classList.toggle('en-tableau', mode === 'tableau');
    $('visionneuse').hidden = !mode;
    rangement?.arreter();
    rangement = null;
    // Le titre (nom du fichier…) sur une ligne au-dessus, jamais sur l'image ; le reste dans le corps.
    const corps = h('div', { class: 'visionneuse-corps' });
    vider($('visionneuse'), h('div', { class: 'vi-titre', id: 'titre-visionneuse' }), corps);
    return corps;
  }

  let rangement = null; // capsule posée sur l'image : se range quand la place manque
  /** Sur le fichier ouvert : son nom en titre, au-dessus ; sur l'image, une capsule « Ouvrir dans Drive », fermer. */
  function poserSurImage(zone, f) {
    const lien = f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`;
    const drive = h('a', { href: lien, target: '_blank', rel: 'noopener noreferrer', class: 'hz-btn hz-btn-sm' }, 'Ouvrir dans Drive');
    const telephone = surTelephone();
    const nom = sansPrefixe(f.name, eleve);
    // Téléphone : le nom n'est jamais à l'écran, il est en tête de ce menu ; les réglages de lecture d'une
    // vidéo suivent. Comparer, le Tableau et le dessin restent sur ordinateur.
    const optionsPlus = () => (telephone ? [{ titre: nom }] : []).concat([{ id: 'drive', libelle: 'Ouvrir dans Drive' }],
      telephone ? [...(visionneuse?.optionsTelephone?.() ?? []), { titre: 'Disponible sur ordinateur' }, { id: 'comparer', libelle: 'Comparer', desactive: true },
        { id: 'tableau', libelle: 'Tableau', desactive: true }, { id: 'dessin', libelle: 'Dessiner sur l’image', desactive: true }] : []);
    const plus = menu({
      options: optionsPlus(),
      surChoix: (id, allume) => { if (id === 'drive') window.open(lien, '_blank', 'noopener,noreferrer'); else visionneuse?.choisirTelephone?.(id, allume); },
    });
    plus.element.addEventListener('click', () => plus.definir(optionsPlus()), true); // vitesse et boucle à jour à chaque ouverture
    plus.element.hidden = !telephone;
    drive.hidden = telephone;
    const fermer = boutonIcone('fermer', 'Fermer le fichier', () => selectionner(null));
    fermer.id = 'btn-fermer';
    const dossier = f.chemin || 'Racine du dossier';
    // Le nom, au survol de l'image seulement (épuré), en capsule sur son coin ; sur téléphone, dans « … ».
    const gauche = h('div', { class: 'sur-gauche' },
      h('h2', { class: 'nom-fichier vi-nom hz-glass', 'data-theme': 'dark', title: `${dossier}\n${f.name}` }, nomFichier(sansPrefixe(f.name, eleve))));
    const enregistrement = zone.querySelector('.vi-enregistrement'); // « Enregistré » : au coin, face à la capsule
    if (enregistrement) gauche.append(enregistrement);
    const capsule = h('div', { class: 'sur-actions hz-glass is-capsule', 'data-theme': 'dark' }, drive, plus.element, fermer);
    const bandeau = h('div', { class: 'sur-image', id: 'fichier-ouvert' }, gauche, capsule);
    zone.append(bandeau);
    if (!telephone) rangement = ranger(bandeau, [(oui) => { drive.hidden = oui; plus.element.hidden = !oui; }]);
    // Téléphone : « 3 / 12 » sur l'image, et les fichiers en bande dessous (cachés sur ordinateur).
    const suite = ordreFichiers();
    const rang = suite.findIndex((x) => x.id === f.id);
    if (rang !== -1) (zone.querySelector('.vv-scene') ?? zone).append(compteur(rang + 1, suite.length)); // vidéo : sur l'image, jamais sur les commandes
    remplirBande($('bande'), rang === -1 ? [] : suite, f.id, (x) => h('span', { class: 'bande-image' }, imageCarte(x, 220)), (id) => selectionner(id));
  }

  function afficherVisionneuse(f) {
    const sorte = f && sorteDe(f);
    const zone = preparerVisionneuse(f ? 'fichier' : '');
    if (!f) { travail.classList.remove('plein-ecran'); vider($('bande')); }
    affichages.definir(sorte);
    retenirTableau();
    if (!f) return;
    [...document.querySelectorAll('.vignette.selectionne')].find((c) => c.offsetParent)?.scrollIntoView({ block: 'nearest' });
    if (!sorte) {
      vider(zone, h('div', { class: 'illisible' }, h('p', { class: 'discret' }, explication(f.name)),
        h('a', { href: f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`, target: '_blank', rel: 'noopener noreferrer', class: 'hz-btn hz-btn-sm' }, 'Ouvrir dans Drive')));
    } else {
      vus[sorte] = f.id;
      visionneuse = (sorte === 'image' ? ouvrirVisionneuseImage : ouvrirVisionneuseVideo)(zone, { prof, eleve, fichier: f, exercice, zoneCalques: $('calques'), ...pourCommenter });
    }
    poserSurImage(zone, f);
  }

  // --- Tableau ----------------------------------------------------------------------
  /** Tout le rendu sur une grande surface ; `depart` : la vue quittée pour ouvrir un fichier. */
  async function afficherTableau(depart = null) {
    if (visionneuse?.tableau || (visionneuse && !(await peutFermer()))) return; // sans attente : rien à l'écran ne passe avant
    selection = null;
    depuisTableau = null;
    surligner([]);
    const zone = preparerVisionneuse('tableau');
    affichages.definir('tableau');
    visionneuse = ouvrirTableau(zone, {
      titre: $('titre-visionneuse'),
      groupes: () => (arbre ? planche(arbre).groupes : null),
      etatDe: etatFichier,
      classe: classeDansRendu,
      image: imageCarte,
      nom: (f) => sansPrefixe(f.name, eleve),
      video: (f) => estVideo(f.name),
      async ouvrir(f) {
        if (!f) return;
        const vueQuittee = visionneuse.vue();
        await selectionner(f.id);
        if (selection === f.id) { depuisTableau = vueQuittee; retenirTableau(); }
      },
      fermer: () => selectionner(null),
      depart,
    });
    retenirTableau();
  }
  /** J / K gardent le Tableau : ouvert, ou quitté pour regarder un fichier. */
  function retenirTableau() {
    try { sessionStorage.setItem(CLE_TABLEAU, visionneuse?.tableau || depuisTableau ? '1' : '0'); } catch { /* sans importance */ }
  }

  /** Fichiers dans l'ordre de la colonne affichée, captures comprises ; venu du Tableau, dans le sien. */
  function ordreFichiers() {
    const section = $('vue-exercice').hidden ? $('vue-rendu') : $('vue-exercice');
    const ids = [...section.querySelectorAll('.vignette[data-fichier]:not(.retiree)')].map((c) => c.dataset.fichier);
    if (!depuisTableau && ids.includes(selection)) return ids.map((id) => fichiers.find((f) => f.id === id)).filter(Boolean);
    return arbre ? planche(arbre).groupes.flatMap((g) => g.fichiers) : [];
  }

  // Après les raccourcis des visionneuses (sur document) : ce qu'elles ont pris ne revient pas ici.
  window.addEventListener('keydown', (ev) => {
    if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey || raccourcisInactifs(ev)) return;
    if (ev.key === 'Escape') { // retour au Tableau, au même endroit
      if (!depuisTableau || !selection || comparee) return;
      ev.preventDefault();
      afficherTableau({ ...depuisTableau, choisi: selection }); // le dernier fichier regardé y est marqué
      return;
    }
    // ← → : fichier précédent ou suivant, sauf sur une vidéo (image par image) ; ↑ ↓ : partout.
    const sens = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[ev.key];
    if (!sens || !selection || comparee || visionneuse?.tableau) return;
    if (ev.target.closest?.('.cote, [role=slider], .hz-menu, .hz-menu-pop')) return;
    const ouvert = fichiers.find((f) => f.id === selection);
    if ((ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') && ouvert && estVideo(ouvert.name)) return;
    ev.preventDefault();
    allerFichier(sens);
  });

  /** Fichier précédent (-1) ou suivant (1), dans l'ordre de la colonne des médias. */
  function allerFichier(sens) {
    if (!selection || comparee || visionneuse?.tableau) return;
    const suite = ordreFichiers();
    const i = suite.findIndex((f) => f.id === selection);
    const cible = i === -1 ? null : suite[i + sens];
    if (!cible) return;
    // Une capture repliée s'ouvre : on voit où l'on est.
    const carte = [...document.querySelectorAll(`.vignette[data-fichier="${CSS.escape(cible.id)}"]`)].find((c) => !c.closest('[hidden]'));
    const repli = carte?.closest('details:not([open])');
    if (repli) repli.open = true;
    selectionner(cible.id);
  }
  // Téléphone : glisser sur le fichier ouvert = voisin ; tap sur l'image = plein écran, re-tap = retour.
  $('visionneuse').addEventListener('glisser-fichier', (ev) => allerFichier(ev.detail));
  installerGlisser($('visionneuse'), allerFichier);
  $('visionneuse').addEventListener('tap-image', () => travail.classList.toggle('plein-ecran'));

  // --- Comparaison -----------------------------------------------------------------
  let derniere = null; // { avant, apres } : dernière paire comparée

  async function comparer(avant, apres) {
    if (!(await peutFermer())) return;
    const zone = preparerVisionneuse('comparaison');
    affichages.definir('comparer');
    comparee = { avant: avant.id, apres: apres.id };
    derniere = comparee;
    surligner([avant.id, apres.id]);
    visionneuse = ouvrirComparaison(zone, {
      prof, eleve, exercice, avant, apres, ...pourCommenter, titre: $('titre-visionneuse'),
      groupes: planche(arbre).groupes.map((g) => ({ ...g, fichiers: g.fichiers.filter(sorteDe) })).filter((g) => g.fichiers.length),
      changer(role, id) {
        if (id === (role === 'avant' ? apres : avant).id) { comparer(apres, avant); return; }
        const paire = completerPaire(fichiers, { avant: avant.id, apres: apres.id, [role]: id }, sorteDe, role);
        if (paire) comparer(paire.avant, paire.apres);
      },
      inverser: () => comparer(apres, avant),
      quitter: async () => {
        if (!(await peutFermer())) return;
        surligner([selection]);
        afficherVisionneuse(fichiers.find((f) => f.id === selection) ?? null);
      },
    });
  }

  /** La dernière paire si elle concerne le fichier ouvert ; sinon Brut ↔ Comp…, complétée d'après l'exercice. */
  function comparerDOffice() {
    if (comparee) return;
    const ouvert = visionneuse?.idFichier ?? null;
    const reprise = derniere && (!ouvert || Object.values(derniere).includes(ouvert)) ? derniere : null;
    const deExercice = new Set(vue?.rendus.map((f) => f.id));
    const ordre = [...fichiers].sort((a, b) => deExercice.has(b.id) - deExercice.has(a.id));
    const paire = completerPaire(ordre, reprise ?? propositionComparaison(fichiers, eleve, ouvert), sorteDe);
    if (paire) comparer(paire.avant, paire.apres);
  }

  // --- Lecture du Drive ------------------------------------------------------------
  const patienter = (texte) => {
    for (const id of ['fichiers-exercice', 'planche']) {
      vider($(id), h('p', { class: 'attente' }, spinner(), texte));
    }
    visionneuse?.patienter?.(texte);
  };
  const afficherErreurDrive = (texte) => {
    if (visionneuse?.tableau) afficherVisionneuse(null); // le message se lit à la place des fichiers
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
      // Rien encore à l'écran : on dit au milieu ce qui se passe.
      if (!arbre && !arbreEnCache(eleve.drive_folder_id)) {
        if (!jetonEnMain()) {
          patienter('Connexion au Drive…');
          await jetonDrive().catch(() => {}); // une erreur sera dite par la lecture
        }
        patienter('Lecture du Drive…');
      }
      const lecture = await arbreEleve(eleve.drive_folder_id, { forcer });
      retenir(lecture);
      if (selection && !fichiers.some((f) => f.id === selection)) selection = null;
      afficherFichiers();
      if (visionneuse && (visionneuse.comparaison || visionneuse.tableau || visionneuse.idFichier === selection)) {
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
  if (sessionStorage.getItem(CLE_TABLEAU) === '1') afficherTableau(); // gardé depuis l'élève précédent
  else afficherVisionneuse(null);
  await charger(false);
  preparerEleve(suivant); // J : l'élève suivant s'affiche aussitôt
  if (Date.now() - lueA > LECTURE_RECENTE) chercherNouveaux();
  toutesLes(PERIODE_DRIVE, chercherNouveaux);
}

/** Les médias sont en colonne à côté d'un fichier ouvert (ni en grille, ni cachés par une comparaison). */
const mediasACote = (travail) => !travail.classList.contains('sans-fichier') && !travail.classList.contains('en-tableau');

/** Vues « Exercice » et « Tout le rendu » : touche T (jamais pendant une saisie). */
function installerVues(travail, medias) {
  let vue = localStorage.getItem(CLE_VUE) === 'rendu' ? 'rendu' : 'exercice';
  const choisir = (v) => {
    vue = v;
    $('vue-exercice').hidden = v !== 'exercice';
    $('vue-rendu').hidden = v !== 'rendu';
    $(`vue-${v}`).querySelector('.fichiers-tete').append(drive);
    document.querySelector('.fichiers').scrollTop = 0;
    bascule.definir(v);
    try { localStorage.setItem(CLE_VUE, v); } catch { /* sans importance */ }
  };
  const drive = document.querySelector('.drive');
  const titre = 'T pour basculer';
  const bascule = segmenteSouple({
    libelle: 'Fichiers montrés', petit: true, valeur: vue, surChoix: choisir,
    options: [{ id: 'exercice', libelle: 'Exercice', titre }, { id: 'rendu', libelle: 'Tout le rendu', titre }],
  });
  $('vues').prepend(bascule.element);
  ranger($('vues'), [(oui) => bascule.enMenu(oui)], $('vues'), 8); // colonne étroite : un menu déroulant
  choisir(vue);
  document.addEventListener('keydown', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey || ev.repeat || raccourcisInactifs(ev)) return;
    if (ev.key !== 't' && ev.key !== 'T') return;
    if (mediasACote(travail)) medias.montrer(); // masqués : T les ramène
    choisir(vue === 'rendu' ? 'exercice' : 'rendu');
  });
}

/** Le nom du fichier survolé, aussitôt : à côté de la colonne des médias, ou sous la vignette en grille. */
function installerNoms(travail) {
  const colonne = document.querySelector('.fichiers');
  const bulle = h('div', { class: 'vignette-bulle', 'aria-hidden': 'true', hidden: true });
  travail.append(bulle);
  const cacher = () => { bulle.hidden = true; };
  const montrer = (carte) => {
    if (!carte || travail.classList.contains('en-tableau')) { cacher(); return; }
    vider(bulle, nomFichier(carte.querySelector('.vignette-legende').textContent), carte.querySelector('.a-trier') && h('span', null, carte.querySelector('.a-trier').title));
    bulle.hidden = false;
    const r = carte.querySelector('.vignette-image').getBoundingClientRect();
    const c = colonne.getBoundingClientRect();
    const aCote = window.innerWidth - c.right > 200; // sinon dessous : les médias prennent toute la largeur
    const demi = bulle.offsetHeight / 2;
    const milieu = Math.min(Math.max(r.top + r.height / 2, c.top + demi), Math.min(c.bottom, window.innerHeight) - demi);
    bulle.style.left = `${aCote ? c.right + 4 : Math.max(8, Math.min(r.left, window.innerWidth - bulle.offsetWidth - 8))}px`;
    bulle.style.top = `${aCote ? milieu - demi : r.bottom + 4}px`;
  };
  colonne.addEventListener('pointerover', (ev) => { if (ev.pointerType !== 'touch') montrer(ev.target.closest('.vignette:not(.retiree)')); });
  colonne.addEventListener('focusin', (ev) => { if (ev.target.matches('.vignette:focus-visible')) montrer(ev.target); });
  for (const type of ['pointerleave', 'focusout', 'scroll']) colonne.addEventListener(type, cacher);
  document.addEventListener('keydown', cacher); // P, T, Échap… changent ce qu'il y a sous la souris
}

/** Panneau qu'on masque : bouton et touche (jamais pendant une saisie), choix mémorisé. */
function installerRepli(travail, bouton, { classe, cle, touche, quoi, possible = () => true, placer = null }) {
  bouton.append(icone('panneau'));
  const appliquer = (masque) => {
    const libelle = `${masque ? 'Afficher' : 'Masquer'} ${quoi}`;
    travail.classList.toggle(classe, masque);
    placer?.(bouton, masque);
    bouton.setAttribute('aria-expanded', String(!masque));
    bouton.title = `${libelle} (${touche})`;
    bouton.setAttribute('aria-label', libelle);
    try { localStorage.setItem(cle, masque ? '1' : '0'); } catch { /* sans importance */ }
  };
  const basculer = () => appliquer(!travail.classList.contains(classe));
  appliquer(localStorage.getItem(cle) === '1');
  bouton.addEventListener('click', basculer);
  document.addEventListener('keydown', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey || ev.repeat || raccourcisInactifs(ev)) return;
    if (ev.key.toUpperCase() === touche && possible(travail)) basculer();
  });
  return { montrer: () => appliquer(false) };
}

/** J / K : élève suivant / précédent, dans l'ordre du tableau Promo (filtre et tri). */
function installerNavigation(eleves, eleve, terminerEcritures, peutQuitter) {
  const listables = eleves.filter((e) => !estEleveTest(e)); // l'élève TEST n'est jamais dans J/K
  let ordre = ordrePromo(listables);
  if (!ordre.some((e) => e.id === eleve.id)) ordre = listables;
  const index = ordre.findIndex((e) => e.id === eleve.id);
  const precedent = ordre[index - 1];
  const suivant = ordre[index + 1];
  const rang = index < 0 ? '' : ` · ${index + 1} / ${ordre.length}`; // élève TEST ouvert par lien : hors liste

  let enPartance = false;
  const aller = async (cible) => {
    if (!cible || enPartance) return;
    enPartance = true;
    if (!(await peutQuitter())) { enPartance = false; return; }
    $('etat-drive').textContent = 'Enregistrement…';
    await terminerEcritures().catch(() => {});
    window.location.href = `eleve.html?id=${cible.id}`;
  };
  const bouton = (nomIcone, libelle, touche, cible) => {
    const b = boutonIcone(nomIcone, libelle, () => aller(cible));
    b.title = `${cible ? nomComplet(cible) : libelle} (${touche})${rang}`; // le rang, au survol (épuré)
    b.disabled = !cible;
    return b;
  };
  $('position').textContent = index < 0 ? '' : `${index + 1} / ${ordre.length}`;
  $('position').after(bouton('gauche', 'Élève précédent', 'K', precedent), bouton('droite', 'Élève suivant', 'J', suivant));

  document.addEventListener('keydown', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (raccourcisInactifs(ev)) return; // jamais pendant une saisie ni avec un panneau ouvert
    if (ev.key === 'j' || ev.key === 'J') aller(suivant);
    if (ev.key === 'k' || ev.key === 'K') aller(precedent);
  });
  return { precedent, suivant, aller };
}

function afficherErreurPage(message) {
  const page = $('page');
  page.className = '';
  vider(page, h('p', { class: 'erreur page-erreur' }, message));
  page.hidden = false;
}

// Démarrage en dernier : toutes les déclarations ci-dessus sont initialisées.
const prof = await exigerProf();
if (prof) await demarrer(prof);
