// Frise, commandes, raccourcis et commentaires d'une vidéo. Sert à la visionneuse (une vidéo)
// comme à la comparaison (deux) : `lecteur` est l'un ou l'autre moteur.

import { h, vider, raccourcisInactifs, saisieEnCours } from './dom.js';
import { boutonIcone, confirmer, icone, menu, piste, ranger } from './charte.js';
import { timecode } from './temps-video.js';
import { creerFiltreAuteurs } from './filtre-auteurs.js';
import { surTelephone } from './telephone.js';
import {
  chargerCommentaires, creerCommentaire, modifierCommentaire, retablirCommentaire, supprimerCommentaire, trier,
} from './commentaires-video.js';

const VITESSES = [0.25, 0.5, 1, 2];
const TEXTE_MAX = 2000;
const DUREE_ENREGISTRE = 2000;

const dateCourte = (iso) => new Date(iso).toLocaleString('fr-FR', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});
const numero = (k) => String(k).padStart(4, '0');
const decimale = (n) => String(n).replace('.', ',');
const nomVitesse = (v) => `× ${decimale(v)}`;

/**
 * @param scene    élément qui montre la vidéo (clic = lecture / pause)
 * @param fichier  vidéo commentée
 * @param zone     panneau des commentaires, à droite
 * @param avis     messages() de js/charte.js, pour « Annuler »
 * @param montrerPanneau  () => void : ramène la colonne de droite si elle est masquée
 * @param statut   facultatif : élément posé à côté du timecode (écarts entre deux vidéos comparées)
 * @returns {{ bas: Node[], surEvenement, demarrer, recharger, changerExercice, attendre, brouillon, peutFermer, detruire }}
 *   `bas` : à placer sous la scène ; `surEvenement` : à brancher sur le moteur
 */
export function creerPanneauVideo({ scene, lecteur, prof, eleve, exercice, fichier, zone, avis, montrerPanneau, statut = null }) {
  const etat = {
    exerciceId: exercice?.id ?? null,
    commentaires: [],
    lecture: 0, // dernière lecture des commentaires demandée
    saisie: null, // { image, commentaire? } pendant la rédaction
    enregistre: false, // écriture du commentaire en cours
    detruit: false,
  };
  let file = Promise.resolve(); // les écritures partent dans l'ordre
  const dansLOrdre = (operation) => { file = file.then(operation); return file; }; // l'opération gère ses erreurs

  // --- Frise et commandes -----------------------------------------------------
  // Téléphone : un gros bouton Lecture / Pause, image précédente / suivante, la frise qu'on glisse au doigt
  // n'importe où ; vitesse et boucle passent dans le menu « … » du fichier (optionsTelephone).
  const telephone = surTelephone();
  const tete = piste({ libelle: 'Image', max: 0, surApercu: (k) => lecteur.allerA(k) });
  const marques = h('div', { class: 'vv-marques' });
  const frise = h('div', { class: `vv-frise${telephone ? ' vv-frise-doigt' : ''}` }, tete.element, marques);

  const avecTouche = (bouton, touche) => { bouton.title += ` (${touche})`; return bouton; };
  const btnLecture = boutonIcone('lecture', 'Lecture', () => lecteur.basculer(), telephone ? 28 : 18);
  btnLecture.classList.add('vv-lecture');
  const btnBoucle = avecTouche(boutonIcone('boucle', 'Lire en boucle', () => basculerBoucle()), 'L');
  btnBoucle.setAttribute('aria-pressed', 'false');
  const optionsVitesse = () => VITESSES.map((v) => ({ id: String(v), libelle: nomVitesse(v), choisi: v === lecteur.vitesse }));
  const vitesse = menu({
    libelle: nomVitesse(1), classe: 'hz-btn hz-btn-plain hz-btn-sm', options: optionsVitesse(), surChoix: (v) => { lecteur.vitesse = Number(v); },
  });
  vitesse.element.title = 'Vitesse de lecture';
  const image = h('span', { class: 'vv-image' });
  const derniere = h('span');
  const temps = h('span', { class: 'hz-scrub-time vv-timecode' });
  const cadence = h('span', { class: 'hz-scrub-time vv-cadence' });
  // La place manque : vitesse et boucle passent dans « Plus d'options », puis la cadence s'efface.
  const optionsPlus = () => [{ titre: 'Vitesse' }, ...optionsVitesse(), { separateur: true }, { id: 'boucle', libelle: 'Lire en boucle', bascule: btnBoucle.getAttribute('aria-pressed') === 'true' }];
  const plus = menu({ options: optionsPlus(), surChoix: (id) => { if (id === 'boucle') basculerBoucle(); else lecteur.vitesse = Number(id); } });
  plus.element.addEventListener('click', () => plus.definir(optionsPlus()), true); // à jour à chaque ouverture
  plus.element.hidden = true;
  const reglages = h('span', { class: 'vv-reglages' }, vitesse.element, btnBoucle);
  const precedente = avecTouche(boutonIcone('gauche', 'Image précédente', () => lecteur.allerA(lecteur.image - 1), telephone ? 22 : 18), '←');
  const suivante = avecTouche(boutonIcone('droite', 'Image suivante', () => lecteur.allerA(lecteur.image + 1), telephone ? 22 : 18), '→');
  const commandes = telephone
    ? h('div', { class: 'hz-scrub-row vv-commandes vv-commandes-doigt' },
      h('span', { class: 'hz-scrub-frame' }, image, derniere),
      h('span', { class: 'vv-pilote' }, precedente, btnLecture, suivante))
    : h('div', { class: 'hz-scrub-row vv-commandes' },
      precedente, btnLecture, suivante,
      h('span', { class: 'hz-scrub-frame' }, image, derniere), temps, cadence, statut,
      reglages, plus.element);
  if (telephone) installerFriseAuDoigt();
  const rangement = telephone ? { rejouer() {}, arreter() {} } : ranger(commandes, [
    (oui) => { reglages.hidden = oui; plus.element.hidden = !oui; },
    (oui) => { cadence.hidden = oui; },
    (oui) => { for (const v of statut?.querySelectorAll('.hz-status-value') ?? []) v.hidden = oui; },
    (oui) => statut?.classList.toggle('en-resume', oui), // plusieurs écarts : un seul statut, le détail au survol
    (oui) => commandes.classList.toggle('vv-serre', oui),
  ], frise); // même largeur que les commandes, que les étapes ne changent jamais (pas de boucle d'observation)
  /** Téléphone : toucher la frise n'importe où y amène la vidéo ; glisser suit le doigt, image par image. */
  function installerFriseAuDoigt() {
    let doigt = null;
    let vise = null;
    let image = 0;
    const imageSous = (x) => {
      const r = tete.champ.getBoundingClientRect();
      const part = Math.min(1, Math.max(0, (x - r.left - 14) / Math.max(1, r.width - 28))); // 14 : demi-goutte
      return Math.round(part * (lecteur.reperes?.derniere ?? 0));
    };
    const aller = () => { image = 0; if (vise !== null) lecteur.allerA(vise); };
    const tenir = (oui) => {
      tete.element.classList.toggle('is-dragging', oui);
      tete.element.querySelector('.hz-range-drop')?.classList.toggle('is-liquid', oui);
    };
    frise.addEventListener('pointerdown', (ev) => {
      if (!lecteur.reperes || doigt !== null || ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation(); // ni glisser de fichier, ni lecture / pause
      try { frise.setPointerCapture(ev.pointerId); } catch { /* doigt déjà levé */ }
      doigt = ev.pointerId;
      tenir(true);
      vise = imageSous(ev.clientX);
      aller();
    });
    frise.addEventListener('pointermove', (ev) => {
      if (ev.pointerId !== doigt) return;
      ev.stopPropagation();
      vise = imageSous(ev.clientX);
      if (!image) image = requestAnimationFrame(aller); // une demande par image affichée
    });
    const lacher = (ev) => {
      if (ev.pointerId !== doigt) return;
      doigt = null;
      cancelAnimationFrame(image);
      aller();
      tenir(false);
    };
    frise.addEventListener('pointerup', lacher);
    frise.addEventListener('pointercancel', lacher);
    frise.addEventListener('touchmove', (ev) => { if (doigt !== null) ev.preventDefault(); }, { passive: false });
    frise.addEventListener('click', (ev) => ev.stopPropagation());
  }

  // Un bouton cliqué à la souris ne prend pas le focus : Espace et les flèches restent à la vidéo.
  commandes.addEventListener('mousedown', (ev) => { if (ev.target.closest('button')) ev.preventDefault(); });

  // --- Panneau des commentaires -------------------------------------------------
  const texte = h('textarea', { id: 'vv-texte', class: 'hz-input', rows: '1', maxlength: TEXTE_MAX, placeholder: 'Commenter cette image (C)', 'aria-label': 'Commenter cette image', disabled: true });
  const repere = h('label', { class: 'hz-field-label', for: 'vv-texte', hidden: true });
  const bouton = (classe, surClic, mot) => h('button', { type: 'button', class: `hz-btn hz-btn-sm ${classe}`, onmousedown: (ev) => ev.preventDefault(), onclick: surClic }, mot);
  const btnEnregistrer = bouton('hz-btn-primary', () => enregistrer(), 'Enregistrer');
  const actions = h('div', { class: 'vv-saisie-actions', hidden: true }, btnEnregistrer, bouton('hz-btn-plain', () => annulerSaisie(), 'Annuler'));
  const etatEnregistrement = h('span', { class: 'grille-etat vv-etat', 'aria-live': 'polite' });
  const filtre = creerFiltreAuteurs({
    prof, surChangement: ({ recharger }) => (recharger ? chargerLesCommentaires() : afficherCommentaires()),
  });
  const liste = h('ol', { class: 'vv-liste' });
  vider(zone,
    h('div', { class: 'commentaires-tete' }, h('h2', { class: 'notation-titre' }, 'Commentaires'), etatEnregistrement, filtre.element),
    h('div', { class: 'vv-saisie' }, repere, h('div', { class: 'hz-input-wrap is-multiline' }, texte), actions),
    liste);

  // --- Affichage --------------------------------------------------------------
  const part = (k) => (lecteur.reperes?.derniere ? Math.min(k, lecteur.reperes.derniere) / lecteur.reperes.derniere : 0);

  function afficherImage() {
    if (!lecteur.reperes) return;
    tete.definir(lecteur.image, lecteur.reperes.derniere);
    image.textContent = numero(lecteur.image);
    derniere.textContent = ` / ${numero(lecteur.reperes.derniere)}`;
    temps.textContent = timecode(lecteur.image, lecteur.reperes.cadence);
    for (const li of liste.children) {
      const ici = Number(li.dataset.image) === lecteur.image;
      const nouveau = ici && !li.classList.contains('actif');
      li.classList.toggle('actif', ici);
      if (nouveau && lecteur.enPause && liste.scrollHeight > liste.clientHeight) li.scrollIntoView({ block: 'nearest' });
    }
  }

  let enPause = null;
  function afficherLecture() {
    if (enPause === lecteur.enPause) return;
    enPause = lecteur.enPause;
    const mot = enPause ? 'Lecture' : 'Pause';
    vider(btnLecture, icone(enPause ? 'lecture' : 'pause', telephone ? 28 : 18));
    btnLecture.setAttribute('aria-label', mot);
    btnLecture.title = `${mot} (Espace)`;
  }

  let minuterie = null;
  function afficherEnregistrement(t, erreur = false, duree = null) {
    clearTimeout(minuterie);
    etatEnregistrement.textContent = t;
    etatEnregistrement.classList.toggle('erreur', erreur);
    if (duree) minuterie = setTimeout(() => afficherEnregistrement(''), duree);
  }

  function basculerBoucle() {
    lecteur.boucle = !lecteur.boucle;
    btnBoucle.setAttribute('aria-pressed', String(lecteur.boucle));
  }

  const majSaisiePossible = () => { texte.disabled = !lecteur.reperes || !etat.exerciceId; };

  /** Événements du moteur de lecture. */
  function surEvenement(type) {
    if (etat.detruit) return;
    if (type === 'pret') {
      const c = lecteur.reperes.cadence;
      cadence.textContent = `${decimale(c)} i/s`;
      cadence.title = lecteur.cadenceDuFichier ? 'Cadence du fichier' : 'Cadence de l’exercice : le fichier ne dit pas la sienne';
      frise.hidden = false;
      commandes.hidden = false;
      majSaisiePossible();
      afficherCommentaires();
    }
    if (type === 'pret' || type === 'image') afficherImage();
    if (type !== 'vitesse') afficherLecture();
    if (type === 'pret' || type === 'vitesse') vitesse.definir(optionsVitesse(), nomVitesse(lecteur.vitesse));
    if (type === 'echec') {
      commandes.hidden = true;
      frise.hidden = true;
      majSaisiePossible();
    }
  }
  frise.hidden = true; // une fois la vidéo prête
  commandes.hidden = true;
  scene.addEventListener('click', () => lecteur.basculer());

  // --- Commentaires -------------------------------------------------------------
  function ligne(c) {
    const mien = c.profId === prof.id;
    return h('li', { class: 'vv-commentaire', 'data-image': c.image },
      h('button', { type: 'button', class: 'vv-aller', title: `Aller à l’image ${c.image}`, onclick: () => lecteur.allerA(c.image) },
        h('span', { class: 'vv-repere' }, numero(c.image)),
        h('span', { class: 'vv-texte' }, c.texte),
        h('span', { class: 'vv-meta' }, `${mien ? '' : `${c.profNom} · `}${dateCourte(c.creeLe)}${c.modifie ? ' · modifié' : ''}`)),
      mien ? h('span', { class: 'vv-actions' },
        boutonIcone('pinceau', 'Modifier ce commentaire', () => modifier(c), 16),
        boutonIcone('corbeille', 'Supprimer ce commentaire', () => supprimer(c), 16)) : null);
  }

  function afficherCommentaires() {
    filtre.maj(etat.commentaires);
    if (!lecteur.reperes) return; // les numéros d'image se placent une fois la vidéo prête
    const visibles = etat.commentaires.filter(filtre.garde);
    const defilement = liste.scrollTop;
    vider(liste, visibles.map(ligne));
    liste.scrollTop = defilement;
    const parImage = new Map();
    for (const c of visibles) parImage.set(c.image, [...(parImage.get(c.image) ?? []), c]);
    vider(marques, [...parImage].map(([k, l]) => h('button', {
      type: 'button', class: 'vv-marque', style: `--p:${part(k)}`, 'aria-label': `Aller à l’image ${k}`, onclick: () => lecteur.allerA(k),
    }, h('span', { class: 'vv-bulle' }, l.map((c) => h('span', null, c.profId === prof.id ? c.texte : `${c.profNom} : ${c.texte}`))))));
    afficherImage();
  }

  // --- Saisie : le champ est toujours là ; y entrer met en pause et retient l'image -----
  const brouillon = () => Boolean(etat.saisie) && texte.value.trim() !== (etat.saisie.commentaire?.texte ?? '');
  const abandonner = () => confirmer({
    titre: 'Abandonner ce commentaire ?', corps: `Il n’est pas enregistré : « ${texte.value.trim() || 'texte effacé'} »`, libelle: 'Abandonner',
  });

  const ajusterHauteur = () => {
    texte.style.height = 'auto';
    texte.style.height = texte.scrollHeight ? `${Math.min(texte.scrollHeight, 132)}px` : ''; // 0 : colonne masquée
  };

  function ouvrirSaisie(commentaire = null) {
    lecteur.allerA(commentaire ? commentaire.image : lecteur.image); // pause, sur l'image commentée
    etat.saisie = { image: lecteur.image, commentaire };
    repere.textContent = `${commentaire ? 'Modifier, image' : 'Image'} ${numero(lecteur.image)}`;
    texte.value = commentaire?.texte ?? '';
    repere.hidden = false;
    actions.hidden = false;
    afficherEnregistrement('');
    ajusterHauteur();
  }

  function rediger() {
    if (texte.disabled) return;
    montrerPanneau();
    texte.focus();
  }

  async function modifier(c) {
    if (texte.disabled || etat.enregistre || (brouillon() && !(await abandonner()))) return;
    ouvrirSaisie(c);
    texte.focus();
  }

  function fermerSaisie() {
    etat.saisie = null;
    texte.value = '';
    repere.hidden = true;
    actions.hidden = true;
    ajusterHauteur();
    if (document.activeElement === texte) scene.focus({ preventScroll: true });
  }

  async function annulerSaisie() {
    if (etat.enregistre) return;
    if (brouillon() && !(await abandonner())) { texte.focus(); return; }
    fermerSaisie();
  }

  function enregistrer() {
    const contenu = texte.value.trim();
    if (!etat.saisie || etat.enregistre) return;
    if (!contenu) { texte.focus(); return; }
    const { image: k, commentaire } = etat.saisie;
    etat.enregistre = true;
    btnEnregistrer.disabled = true;
    texte.readOnly = true;
    afficherEnregistrement('Enregistrement…');
    dansLOrdre(async () => {
      try {
        const c = commentaire
          ? await modifierCommentaire(commentaire.id, contenu)
          : await creerCommentaire({ driveFileId: fichier.id, eleveId: eleve.id, exerciceId: etat.exerciceId, image: k, texte: contenu });
        etat.commentaires = trier([...etat.commentaires.filter((x) => x.id !== c.id), c]);
        filtre.montrerLesMiens();
        fermerSaisie();
        afficherCommentaires();
        afficherEnregistrement('Enregistré', false, DUREE_ENREGISTRE);
      } catch (err) {
        afficherEnregistrement(`Non enregistré : ${err.message}`, true); // le texte reste à l'écran
      } finally {
        etat.enregistre = false;
        btnEnregistrer.disabled = false;
        texte.readOnly = false;
      }
    });
  }

  /** Supprimé tout de suite, avec « Annuler » : il revient alors tel quel, à sa date. */
  function supprimer(c) {
    const { exerciceId } = etat;
    const montrer = (present) => { // sans effet si on est passé à autre chose
      if (etat.detruit || etat.exerciceId !== exerciceId) return;
      const autres = etat.commentaires.filter((x) => x.id !== c.id);
      etat.commentaires = present ? trier([...autres, c]) : autres;
      afficherCommentaires();
    };
    if (etat.saisie?.commentaire?.id === c.id) fermerSaisie();
    montrer(false);
    let supprime = true;
    dansLOrdre(() => supprimerCommentaire(c.id).catch((err) => {
      supprime = false;
      avis.fermer();
      montrer(true);
      afficherEnregistrement(`Non supprimé : ${err.message}`, true);
    }));
    avis.annoncer('Commentaire supprimé', {
      faire() {
        montrer(true);
        dansLOrdre(() => supprime && retablirCommentaire(c, { driveFileId: fichier.id, eleveId: eleve.id, exerciceId }).catch((err) => {
          montrer(false);
          afficherEnregistrement(`Non rétabli : ${err.message}`, true);
        }));
      },
    });
  }

  texte.addEventListener('focus', () => { if (!etat.saisie) ouvrirSaisie(); });
  texte.addEventListener('blur', () => { if (etat.saisie && !etat.enregistre && !brouillon() && document.hasFocus()) fermerSaisie(); });
  texte.addEventListener('input', ajusterHauteur);
  texte.addEventListener('keydown', (ev) => {
    ev.stopPropagation(); // pendant la saisie, aucune touche ne remonte jusqu'aux raccourcis
    if (ev.isComposing) return;
    if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); enregistrer(); }
    if (ev.key === 'Escape') { ev.preventDefault(); annulerSaisie(); }
  });

  async function chargerLesCommentaires() {
    etat.lecture += 1;
    const { lecture } = etat;
    try {
      await file; // ce qui vient d'être écrit doit être en base avant de relire
      const recus = etat.exerciceId
        ? await chargerCommentaires({ driveFileId: fichier.id, exerciceId: etat.exerciceId, auteur: filtre.auteur })
        : [];
      if (etat.detruit || lecture !== etat.lecture) return; // exercice ou filtre changé entre-temps
      etat.commentaires = recus;
      afficherCommentaires();
    } catch (err) {
      afficherEnregistrement(`Commentaires non chargés : ${err.message}`, true);
    }
  }

  // --- Clavier ------------------------------------------------------------------
  function surTouche(ev) {
    if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey || raccourcisInactifs(ev)) return;
    if (ev.code === 'Space' || ev.key === ' ') {
      if (ev.target.closest?.('button, a, summary, input:not([type=range])')) return; // atteint au clavier : Espace l'active
      ev.preventDefault();
      if (!ev.repeat) lecteur.basculer();
      return;
    }
    const sens = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
    if (sens && lecteur.reperes) {
      ev.preventDefault();
      lecteur.allerA(lecteur.image + sens * (ev.shiftKey ? Math.round(lecteur.reperes.cadence) : 1));
      return;
    }
    if (ev.repeat) return;
    const touche = ev.key.toLowerCase();
    if (touche === 'c') { ev.preventDefault(); rediger(); } // sans preventDefault, le « c » s'écrirait dans le champ
    if (touche === 'l') basculerBoucle();
  }

  // Après un clic (note de la grille, vignette…), les flèches reviennent à la vidéo : sinon
  // elles changeraient la note qu'on vient de poser. Au clavier (Tab), l'échelle les garde.
  const rendreFocus = (ev) => {
    if (ev.detail === 0) return; // clic déclenché au clavier
    setTimeout(() => {
      if (etat.detruit || saisieEnCours(ev) || document.querySelector('dialog[open], .hz-menu-pop')) return;
      scene.focus({ preventScroll: true });
    });
  };
  document.addEventListener('keydown', surTouche);
  document.addEventListener('click', rendreFocus);
  const avantDepart = (ev) => { if (brouillon() || etat.enregistre) { ev.preventDefault(); ev.returnValue = ''; } };
  window.addEventListener('beforeunload', avantDepart);

  return {
    bas: [frise, commandes],
    surEvenement,
    /** Téléphone : vitesse et boucle, dans le menu « … » du fichier. */
    optionsTelephone: () => [{ titre: 'Vitesse' }, ...optionsVitesse(), { separateur: true }, { id: 'boucle', libelle: 'Lire en boucle', bascule: lecteur.boucle }],
    choisirTelephone(id) {
      if (id === 'boucle') basculerBoucle();
      else if (VITESSES.includes(Number(id))) lecteur.vitesse = Number(id);
    },
    /** À appeler une fois l'ensemble affiché. */
    demarrer() {
      zone.hidden = false;
      ajusterHauteur();
      scene.focus({ preventScroll: true });
      chargerLesCommentaires();
      if (lecteur.reperes) surEvenement('pret');
    },
    recharger: () => chargerLesCommentaires(),
    /** Montre les commentaires d'un autre exercice. */
    changerExercice(nouveau) {
      if (etat.saisie) fermerSaisie();
      etat.exerciceId = nouveau.id;
      etat.commentaires = [];
      afficherEnregistrement('');
      majSaisiePossible();
      afficherCommentaires();
      return chargerLesCommentaires();
    },
    /** Promesse résolue quand les enregistrements en cours sont terminés. */
    attendre: () => file,
    /** Vrai si un commentaire commencé n'est pas enregistré. */
    brouillon,
    /** Promesse : faux si ce commentaire doit être gardé (le prof a refusé de le perdre). */
    async peutFermer() {
      if (!brouillon()) return true;
      if (!(await abandonner())) { texte.focus(); return false; }
      fermerSaisie(); // pas de seconde question en quittant la page
      return true;
    },
    /** À rappeler quand le statut change (il arrive quand les deux vidéos sont prêtes). */
    reranger: () => rangement.rejouer(),
    detruire() {
      etat.detruit = true;
      rangement.arreter();
      clearTimeout(minuterie);
      document.removeEventListener('keydown', surTouche);
      document.removeEventListener('click', rendreFocus);
      window.removeEventListener('beforeunload', avantDepart);
      vider(zone);
      zone.hidden = true;
    },
  };
}
