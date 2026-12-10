// Notation de l'écran Élève, pour l'exercice choisi.
//
// Par critère : une échelle de 6 niveaux (Trop insuffisant → Excellent), un clic suffit ;
// « Non Rendu », « Triche » et « Effacer » apparaissent au survol ou au clavier.
// Sur téléphone, un curseur par critère à la place des traits (js/curseur.js) ; Non Rendu et Triche à part.
// Un clic sur le nom d'un critère montre sa définition, sur place ; « i » rouvre les règles de notation.
// Commentaire général replié tant qu'il est vide. Tout s'enregistre seul.

import { h, vider } from './dom.js';
import { boutonIcone, icone, menu } from './charte.js';
import {
  criteresActifs, niveauParCode, niveauxCurseur, nomCritere, estConcerne, COMMENTAIRE, NON_RENDU, TRICHE, HORS_CURSEUR,
} from './grille.js';
import {
  chargerNotes, noter, effacerNote, noterPlusieurs, enregistrerCommentaire, libelleDepartements,
} from './evaluations.js';
import { creerEchelle } from './echelle.js';
import { creerCurseur } from './curseur.js';
import { definition } from './regles.js';
import { nomProf } from './droits.js';

const DELAI_COMMENTAIRE = 1000;
const DELAI_BULLE = 400; // survol d'un niveau avant d'en lire la description
const DUREE_ENREGISTRE = 2000;

const dateCourte = (iso) => new Date(iso).toLocaleString('fr-FR', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

const titre = () => h('h2', { class: 'notation-titre' }, 'Notation');

/**
 * @param avis  messages() de js/charte.js, pour « Annuler »
 * @param telephone  curseurs au doigt ; l'état (« Enregistré ») va dans `zoneEtat` (en-tête de la feuille)
 * @param surRegles  () => void : bouton « i » (sur téléphone, il est dans l'en-tête de la feuille)
 * @returns {{ recharger: () => Promise<void>, attendre: () => Promise<void>, detruire: () => void }}
 */
export function ouvrirPanneauGrille(zone, { eleve, exercice, avis, lectureSeule = false, telephone = false, zoneEtat = null, surRegles = null }) {
  const grille = exercice.grille;

  const info = () => (surRegles && !telephone ? boutonIcone('info', 'Règles de notation', surRegles) : null);
  if (!estConcerne(exercice, eleve)) {
    if (zoneEtat) vider(zoneEtat);
    vider(zone, h('div', { class: 'notation-tete' }, titre(), info()), h('div', { class: 'notation-corps grille-non-concerne' },
      h('p', null, `Élève non concerné : « ${exercice.nom} » est réservé aux ${libelleDepartements(exercice)}.`)));
    return { recharger: async () => {}, attendre: async () => {}, detruire() {} };
  }

  const actifs = criteresActifs(grille, exercice);
  const niveaux = niveauxCurseur(grille);
  const niveauNR = niveauParCode(grille, NON_RENDU);
  const niveauT = niveauParCode(grille, TRICHE);
  const notes = new Map(); // critère → { niveau, profNom, majLe }
  const blocs = new Map();
  let commentaireEnregistre = '';
  let commentaireOuvert = false;
  let minuterie = null;
  let enCours = 0;
  let file = Promise.resolve();
  let detruit = false;

  // --- Construction ------------------------------------------------------------
  const etat = h('span', { class: 'grille-etat', 'aria-live': 'polite' });
  const liste = h('div', { class: 'grille-criteres' });
  const bulle = h('div', { class: 'grille-bulle', role: 'tooltip', hidden: true });
  const commentaire = h('textarea', { id: 'commentaire-general', class: 'hz-input', rows: '3', readonly: lectureSeule });
  const champ = h('div', { class: 'hz-field', hidden: true },
    h('label', { class: 'hz-field-label', for: 'commentaire-general' }, 'Commentaire général'),
    h('div', { class: 'hz-input-wrap is-multiline' }, commentaire));
  const toutNR = () => menu({
    etiquette: 'Plus d’options', options: [{ id: 'nr', libelle: `Tout en ${niveauNR.libelle}` }], surChoix: () => toutNonRendu(),
  }).element;
  // Téléphone : un bouton discret en fin de liste, plutôt qu'un « … » seul sur sa ligne.
  const btnToutNR = h('button', { type: 'button', class: 'hz-btn hz-btn-plain hz-btn-sm grille-tout-nr', onclick: () => toutNonRendu() }, `Tout en ${niveauNR.libelle}`);
  if (zoneEtat) vider(zoneEtat, etat);
  const btnCommenter = h('button', {
    type: 'button', class: 'hz-btn hz-btn-plain hz-btn-sm', hidden: true,
    onclick: () => { commentaireOuvert = true; majCommentaire(); commentaire.focus(); },
  }, icone('plus', 16), 'Ajouter un commentaire général');

  vider(zone,
    h('div', { class: 'notation-tete' }, titre(), zoneEtat ? null : etat, info(),
      lectureSeule || !actifs.length || telephone ? null : toutNR()),
    h('div', { class: 'notation-corps' }, // seul le corps défile : rien ne passe sous l'en-tête
      lectureSeule ? h('p', { class: 'grille-lecture-seule' }, 'Lecture seule : cet exercice ne vous est pas assigné.') : null,
      actifs.length ? liste : h('p', { class: 'grille-lecture-seule' }, 'Aucun critère actif pour cet exercice.'),
      h('div', { class: 'grille-commentaire' }, btnCommenter, champ,
        telephone && !lectureSeule && actifs.length ? btnToutNR : null)),
    bulle);

  let minuterieEtat = null;
  function afficherEtat(texte, erreur = false) {
    clearTimeout(minuterieEtat);
    etat.textContent = texte;
    etat.classList.toggle('erreur', erreur);
  }

  function enregistrer(operation, siEchec) {
    enCours += 1;
    afficherEtat('Enregistrement…');
    file = file.then(operation).then(() => {
      enCours -= 1;
      if (enCours || detruit) return;
      afficherEtat('Enregistré');
      minuterieEtat = setTimeout(() => afficherEtat(''), DUREE_ENREGISTRE);
    }).catch((err) => {
      enCours -= 1;
      siEchec?.();
      afficherEtat(`Non enregistré : ${err.message}`, true);
    });
    return file;
  }

  // --- Critères ---------------------------------------------------------------
  for (const c of actifs) {
    // Le nom ouvre sa définition, sur place ; un second clic la referme.
    const def = h('div', { class: 'critere-definition', id: `definition-${c.code}`, hidden: true }, definition(c));
    const nom = h('button', {
      type: 'button', class: 'hz-scale-name critere-nom', 'aria-expanded': 'false', 'aria-controls': def.id,
      onclick: () => { def.hidden = !def.hidden; nom.setAttribute('aria-expanded', String(!def.hidden)); },
    }, nomCritere(c));
    const mot = h('span', { class: 'hz-scale-word' });
    const echelle = (telephone ? creerCurseur : creerEchelle)({
      niveaux,
      libelle: nomCritere(c),
      surApercu: (n, geste) => apercu(c.code, n, geste),
      surChoix: (code) => choisir(c.code, code),
    });
    const hors = (niveau) => h('button', {
      type: 'button', class: 'grille-hors', 'data-niveau': niveau.code, 'aria-pressed': 'false',
      title: `${niveau.description} Recliquer pour retirer.`,
      onclick: () => choisir(c.code, notes.get(c.code)?.niveau === niveau.code ? null : niveau.code),
    }, niveau.libelle);
    const btnNR = hors(niveauNR);
    const btnT = hors(niveauT);
    const effacer = h('button', {
      type: 'button', class: 'grille-hors grille-effacer', 'aria-label': `Effacer la note : ${nomCritere(c)}`,
      onclick: () => { choisir(c.code, null); echelle.element.focus(); },
    }, 'Effacer');
    const bloc = h('div', { class: 'grille-critere hz-scale', 'data-critere': c.code },
      h('div', { class: 'hz-scale-head' }, nom, mot),
      def,
      h('div', { class: 'grille-ligne', inert: lectureSeule }, echelle.element),
      lectureSeule ? null : h('div', { class: 'grille-horsligne' }, btnNR, btnT, effacer));
    blocs.set(c.code, { bloc, nom, mot, echelle, effacer, btnNR, btnT });
    liste.append(bloc);
  }

  function majCritere(code) {
    const b = blocs.get(code);
    if (!b) return;
    const note = notes.get(code);
    const niveau = niveauParCode(grille, note?.niveau);
    const hors = HORS_CURSEUR.includes(note?.niveau);
    b.echelle.definir(hors ? null : note?.niveau ?? null, hors);
    ecrireMot(b, niveau, false);
    b.effacer.hidden = !niveau;
    b.btnNR.setAttribute('aria-pressed', String(note?.niveau === NON_RENDU));
    b.btnT.setAttribute('aria-pressed', String(note?.niveau === TRICHE));
    b.bloc.classList.toggle('est-note', Boolean(niveau));
    b.bloc.dataset.niveau = note?.niveau ?? '';
    b.nom.title = note ? `Noté par ${note.profNom}, le ${dateCourte(note.majLe)}` : '';
  }

  function ecrireMot({ mot }, niveau, vise) {
    mot.textContent = niveau?.libelle ?? '';
    mot.className = `hz-scale-word${vise ? ' is-preview' : ''}${niveau ? '' : ' is-empty'}${!vise && niveau && HORS_CURSEUR.includes(niveau.code) ? ` est-${niveau.code}` : ''}`;
  }

  /** Niveau visé : son nom à la place du choisi, et sa description à côté du panneau. */
  function apercu(code, niveau, geste) {
    const b = blocs.get(code);
    if (niveau) {
      ecrireMot(b, niveau, !geste && notes.get(code)?.niveau !== niveau.code);
      if (!telephone) montrerBulle(b.echelle.element, niveau.description, geste); // sur téléphone, le nom en grand suffit
    } else {
      cacherBulle();
      majCritere(code);
    }
  }

  let minuterieBulle = null;
  function montrerBulle(element, texte, vite) {
    bulle.textContent = texte;
    clearTimeout(minuterieBulle);
    const placer = () => {
      const r = element.getBoundingClientRect();
      const bord = zone.parentElement.getBoundingClientRect().left;
      const aCote = bord > 320;
      bulle.style.right = `${window.innerWidth - (aCote ? bord - 12 : r.right)}px`;
      bulle.style.top = `${aCote ? r.top + r.height / 2 : r.bottom + 4}px`;
      bulle.classList.toggle('a-cote', aCote);
      bulle.hidden = false;
    };
    if (vite || !bulle.hidden) placer(); else minuterieBulle = setTimeout(placer, DELAI_BULLE);
  }
  function cacherBulle() {
    clearTimeout(minuterieBulle);
    bulle.hidden = true;
  }
  liste.addEventListener('focusout', cacherBulle);

  function choisir(code, niveau) {
    const avant = notes.get(code);
    const restaurer = () => {
      if (avant) notes.set(code, avant); else notes.delete(code);
      majCritere(code);
    };
    if (!niveau) {
      if (!avant) { majCritere(code); return; }
      notes.delete(code);
      majCritere(code);
      enregistrer(() => effacerNote(eleve.id, exercice.id, code), restaurer);
      return;
    }
    if (avant?.niveau === niveau) { majCritere(code); return; }
    notes.set(code, { niveau, profNom: 'moi', majLe: new Date().toISOString() });
    majCritere(code);
    enregistrer(async () => { confirmer([await noter(eleve.id, exercice.id, code, niveau)]); }, restaurer);
  }

  /** « Annuler » rend à chaque critère sa note d'avant, sauf s'il a été renoté entre-temps. */
  function toutNonRendu() {
    const avant = new Map(notes);
    const changes = actifs.map((c) => c.code).filter((code) => avant.get(code)?.niveau !== NON_RENDU);
    if (!changes.length) { avis.annoncer(`Tout est déjà en ${niveauNR.libelle}`); return; }
    const restaurer = () => changes.forEach((code) => {
      if (notes.get(code)?.niveau !== NON_RENDU) return;
      if (avant.has(code)) notes.set(code, avant.get(code)); else notes.delete(code);
      majCritere(code);
    });
    for (const code of changes) {
      notes.set(code, { niveau: NON_RENDU, profNom: 'moi', majLe: new Date().toISOString() });
      majCritere(code);
    }
    enregistrer(async () => { confirmer(await noterPlusieurs(eleve.id, exercice.id, changes, NON_RENDU)); }, () => { avis.fermer(); restaurer(); });
    avis.annoncer(`Tout est en ${niveauNR.libelle}`, {
      faire() {
        const aRendre = changes.filter((code) => notes.get(code)?.niveau === NON_RENDU);
        restaurer();
        enregistrer(async () => {
          for (const code of aRendre) {
            const note = avant.get(code);
            if (note) confirmer([await noter(eleve.id, exercice.id, code, note.niveau)]);
            else await effacerNote(eleve.id, exercice.id, code);
          }
        }, charger);
      },
    });
  }

  /** Lignes lues en base → état local. */
  function appliquer(lignes) {
    for (const l of lignes) {
      if (l.critere === COMMENTAIRE) continue;
      notes.set(l.critere, { niveau: l.niveau, profNom: nomProf(l.prof), majLe: l.updated_at });
      if (!detruit) majCritere(l.critere);
    }
  }

  /** Note enregistrée : nom du correcteur et date, sauf si le critère a changé depuis. */
  const confirmer = (lignes) => appliquer(lignes.filter((l) => notes.get(l.critere)?.niveau === l.niveau));

  // --- Commentaire ------------------------------------------------------------
  function majCommentaire() {
    champ.hidden = !commentaireOuvert && !commentaire.value.trim();
    btnCommenter.hidden = lectureSeule || !champ.hidden;
    commentaire.style.height = 'auto'; // à la hauteur du texte
    if (!champ.hidden) commentaire.style.height = `${commentaire.scrollHeight}px`;
  }

  function enregistrerCommentaireMaintenant() {
    clearTimeout(minuterie);
    minuterie = null;
    if (lectureSeule) return file;
    const texte = commentaire.value;
    if (texte.trim() === commentaireEnregistre.trim()) return file;
    const precedent = commentaireEnregistre;
    commentaireEnregistre = texte;
    return enregistrer(() => enregistrerCommentaire(eleve.id, exercice.id, texte), () => { commentaireEnregistre = precedent; });
  }
  commentaire.addEventListener('input', () => {
    clearTimeout(minuterie);
    afficherEtat('');
    majCommentaire();
    minuterie = setTimeout(enregistrerCommentaireMaintenant, DELAI_COMMENTAIRE);
  });
  commentaire.addEventListener('blur', () => {
    enregistrerCommentaireMaintenant();
    commentaireOuvert = false;
    majCommentaire();
  });
  // Fermeture d'onglet avec une écriture en attente : on enregistre et on prévient.
  const avantDepart = (ev) => {
    if (minuterie) enregistrerCommentaireMaintenant();
    if (enCours) { ev.preventDefault(); ev.returnValue = ''; }
  };
  window.addEventListener('beforeunload', avantDepart);

  // --- Chargement -------------------------------------------------------------
  async function charger() {
    try {
      const lignes = await chargerNotes(exercice.id, eleve.id);
      if (detruit) return;
      if (enCours) { file.then(charger); return; } // une note vient d'être posée : relire après elle
      notes.clear();
      appliquer(lignes);
      actifs.forEach((c) => majCritere(c.code));
      const com = lignes.find((l) => l.critere === COMMENTAIRE);
      if (document.activeElement !== commentaire) {
        commentaireEnregistre = com?.commentaire ?? '';
        commentaire.value = commentaireEnregistre;
      }
      majCommentaire();
      if (!enCours && etat.classList.contains('erreur')) afficherEtat('');
    } catch (err) {
      afficherEtat(`Notes non chargées : ${err.message}`, true);
    }
  }

  actifs.forEach((c) => majCritere(c.code));
  charger();

  return {
    recharger: charger,
    /** Promesse résolue quand toutes les écritures (notes, commentaire) sont terminées. */
    attendre() {
      if (liste.contains(document.activeElement)) document.activeElement.blur(); // note en cours de choix au clavier
      return enregistrerCommentaireMaintenant();
    },
    detruire() {
      detruit = true;
      clearTimeout(minuterie);
      clearTimeout(minuterieBulle);
      avis.fermer();
      window.removeEventListener('beforeunload', avantDepart);
    },
  };
}
