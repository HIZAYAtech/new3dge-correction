// Grille de notation de l'écran Élève, pour l'exercice choisi.
//
// Par critère : un curseur à 6 crans (Trop insuffisant → Excellent), enregistré au
// relâchement ; « Non Rendu » et « Triche » à part ; recliquer sur le bouton actif ou
// sur × retire la note. Un critère non noté est grisé (« non noté »).
// Commentaire général enregistré automatiquement.
// Exercice non assigné au prof : tout est affiché, rien n'est modifiable.

import { h, vider } from './dom.js';
import {
  criteresActifs, niveauParCode, niveauxCurseur, estConcerne, COMMENTAIRE, NON_RENDU, TRICHE, HORS_CURSEUR,
} from './grille.js';
import {
  chargerNotes, noter, effacerNote, noterPlusieurs, enregistrerCommentaire, libelleDepartements,
} from './evaluations.js';
import { creerCurseur } from './curseur.js';
import { nomProf } from './droits.js';

const DELAI_COMMENTAIRE = 1000;

const dateCourte = (iso) => new Date(iso).toLocaleString('fr-FR', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

const panneauVide = () => ({ recharger: async () => {}, attendre: async () => {}, detruire() {} });

/**
 * @returns {{ recharger: () => Promise<void>, attendre: () => Promise<void>, detruire: () => void }}
 */
export function ouvrirPanneauGrille(zone, { eleve, exercice, lectureSeule = false }) {
  const grille = exercice.grille;

  if (!estConcerne(exercice, eleve)) {
    vider(zone, h('div', { class: 'grille-non-concerne' },
      h('strong', null, 'Non concerné'),
      h('p', null, `L’exercice « ${exercice.nom} » est réservé aux ${libelleDepartements(exercice)} ; cet élève est en ${eleve.departement}.`),
      h('p', { class: 'discret' }, 'Choisis un autre exercice dans le sélecteur en haut de l’écran.')));
    return panneauVide();
  }

  const actifs = criteresActifs(grille, exercice);
  const crans = niveauxCurseur(grille);
  const notes = new Map(); // critère → { niveau, profNom, majLe }
  const blocs = new Map();
  let commentaireEnregistre = '';
  let minuterie = null;
  let enCours = 0;
  let file = Promise.resolve();
  let detruit = false;

  const etat = h('span', { class: 'grille-etat', 'aria-live': 'polite' });
  const liste = h('div', { class: 'grille-criteres' });
  const commentaire = h('textarea', {
    id: 'commentaire-general', class: 'grille-commentaire', rows: '4',
    placeholder: lectureSeule ? 'Aucun commentaire' : 'Commentaire général pour cet élève…', 'aria-label': 'Commentaire général',
    readonly: lectureSeule,
  });
  const btnNonRendu = h('button', { type: 'button', class: 'secondaire', onclick: () => toutNonRendu() }, 'Tout en Non Rendu');

  vider(zone,
    h('div', { class: 'grille-tete' },
      h('span', { class: 'discret' }, eleve.departement ? '' : 'Département non renseigné'),
      etat),
    lectureSeule ? h('p', { class: 'discret grille-lecture-seule' }, 'Lecture seule : cet exercice ne t’est pas assigné.') : null,
    actifs.length ? liste : h('p', { class: 'discret' }, 'Aucun critère actif pour cet exercice.'),
    h('label', { class: 'grille-label', for: 'commentaire-general' }, 'Commentaire général'),
    commentaire,
    lectureSeule ? null : h('div', { class: 'grille-actions' }, btnNonRendu));

  function afficherEtat(texte, erreur = false) {
    etat.textContent = texte;
    etat.classList.toggle('erreur', erreur);
  }

  function enregistrer(operation, siEchec) {
    enCours += 1;
    afficherEtat('Enregistrement…');
    file = file.then(operation).then(() => {
      enCours -= 1;
      if (!enCours && !detruit) afficherEtat('Enregistré ✓');
    }).catch((err) => {
      enCours -= 1;
      siEchec?.();
      afficherEtat(`Erreur : ${err.message}`, true);
    });
    return file;
  }

  // --- Critères ---------------------------------------------------------------
  const niveauNR = niveauParCode(grille, NON_RENDU);
  const niveauT = niveauParCode(grille, TRICHE);

  for (const c of actifs) {
    const nom = h('span', { class: 'grille-critere-nom' }, c.libelle);
    const choisi = h('span', { class: 'grille-niveau-choisi' });
    const effacer = h('button', {
      type: 'button', class: 'grille-effacer', title: 'Effacer la note', 'aria-label': `Effacer la note : ${c.libelle}`,
      onclick: () => choisir(c.code, null),
    }, '×');
    const description = h('p', { class: 'grille-description', hidden: true });
    const curseur = creerCurseur({
      niveaux: crans,
      libelle: c.libelle,
      surApercu: (n) => apercu(c.code, n),
      surChoix: (code) => choisir(c.code, code),
    });
    const bouton = (niveau) => h('button', {
      type: 'button', class: `grille-hors niveau-${niveau.code}`, 'data-niveau': niveau.code, 'aria-pressed': 'false',
      title: `${niveau.libelle} — ${niveau.description} (recliquer pour retirer)`,
      onclick: () => choisir(c.code, notes.get(c.code)?.niveau === niveau.code ? null : niveau.code),
    }, niveau.libelle);
    const btnNR = bouton(niveauNR);
    const btnT = bouton(niveauT);
    const bloc = h('div', { class: 'grille-critere', 'data-critere': c.code },
      h('div', { class: 'grille-critere-tete' }, nom, h('span', { class: 'grille-critere-valeur' }, choisi, effacer)),
      h('div', { class: 'grille-ligne', inert: lectureSeule }, curseur.element, btnNR, btnT),
      description);
    blocs.set(c.code, { bloc, nom, choisi, effacer, description, curseur, btnNR, btnT });
    liste.append(bloc);
  }

  function majCritere(code) {
    const b = blocs.get(code);
    if (!b) return;
    const note = notes.get(code);
    const niveau = niveauParCode(grille, note?.niveau);
    const hors = HORS_CURSEUR.includes(note?.niveau);
    b.curseur.definir(hors ? null : note?.niveau ?? null, hors);
    b.choisi.textContent = niveau?.libelle ?? 'non noté';
    b.choisi.title = niveau?.description ?? '';
    b.choisi.classList.toggle('vide', !niveau);
    b.effacer.hidden = !niveau || lectureSeule;
    b.btnNR.setAttribute('aria-pressed', String(note?.niveau === NON_RENDU));
    b.btnT.setAttribute('aria-pressed', String(note?.niveau === TRICHE));
    b.bloc.classList.toggle('est-note', Boolean(niveau));
    b.bloc.dataset.niveau = note?.niveau ?? '';
    b.nom.title = note ? `Noté par ${note.profNom}, le ${dateCourte(note.majLe)}` : 'Non noté';
  }

  /** Pendant le déplacement : niveau en toutes lettres et sa description. */
  function apercu(code, niveau) {
    const b = blocs.get(code);
    if (niveau) {
      b.choisi.textContent = niveau.libelle;
      b.choisi.classList.remove('vide');
      b.description.textContent = niveau.description;
      b.description.hidden = false;
      b.bloc.classList.add('apercu');
    } else {
      b.description.hidden = true;
      b.bloc.classList.remove('apercu');
      majCritere(code);
    }
  }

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
    enregistrer(async () => { appliquer([await noter(eleve.id, exercice.id, code, niveau)]); }, restaurer);
  }

  function toutNonRendu() {
    const autres = actifs.filter((c) => notes.get(c.code)?.niveau && notes.get(c.code).niveau !== NON_RENDU);
    if (autres.length && !window.confirm(`Remplacer ${autres.length === 1 ? 'la note existante' : `les ${autres.length} notes existantes`} par « Non Rendu » ?`)) return;
    const avant = new Map(notes);
    for (const c of actifs) notes.set(c.code, { niveau: NON_RENDU, profNom: 'moi', majLe: new Date().toISOString() });
    actifs.forEach((c) => majCritere(c.code));
    enregistrer(
      async () => { appliquer(await noterPlusieurs(eleve.id, exercice.id, actifs.map((c) => c.code), NON_RENDU)); },
      () => { notes.clear(); for (const [k, v] of avant) notes.set(k, v); actifs.forEach((c) => majCritere(c.code)); },
    );
  }

  /** Lignes renvoyées par la base → état local (nom du dernier correcteur, date). */
  function appliquer(lignes) {
    for (const l of lignes) {
      if (l.critere === COMMENTAIRE) continue;
      notes.set(l.critere, { niveau: l.niveau, profNom: nomProf(l.prof), majLe: l.updated_at });
      if (!detruit) majCritere(l.critere);
    }
  }

  // --- Commentaire ------------------------------------------------------------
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
    afficherEtat('Modifié…');
    minuterie = setTimeout(enregistrerCommentaireMaintenant, DELAI_COMMENTAIRE);
  });
  commentaire.addEventListener('blur', enregistrerCommentaireMaintenant);
  // Fermeture d'onglet avec une écriture en attente : on enregistre et on prévient.
  const avantDepart = (ev) => {
    if (minuterie) enregistrerCommentaireMaintenant();
    if (enCours) { ev.preventDefault(); ev.returnValue = ''; }
  };
  window.addEventListener('beforeunload', avantDepart);

  // --- Chargement -------------------------------------------------------------
  async function charger() {
    afficherEtat('Chargement…');
    try {
      const lignes = await chargerNotes(exercice.id, eleve.id);
      if (detruit) return;
      notes.clear();
      appliquer(lignes);
      actifs.forEach((c) => majCritere(c.code));
      const com = lignes.find((l) => l.critere === COMMENTAIRE);
      commentaireEnregistre = com?.commentaire ?? '';
      if (document.activeElement !== commentaire) commentaire.value = commentaireEnregistre;
      afficherEtat('');
    } catch (err) {
      afficherEtat(`Notes non chargées : ${err.message}`, true);
    }
  }

  actifs.forEach((c) => majCritere(c.code));
  charger();

  return {
    recharger: charger,
    /** Promesse résolue quand toutes les écritures (notes, commentaire) sont terminées. */
    attendre: () => enregistrerCommentaireMaintenant(),
    detruire() {
      detruit = true;
      clearTimeout(minuterie);
      window.removeEventListener('beforeunload', avantDepart);
    },
  };
}
