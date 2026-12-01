// Grille de notation de l'écran Élève.
// Un clic sur un niveau enregistre tout de suite ; recliquer sur le niveau choisi
// efface la note. Commentaire général enregistré automatiquement.

import { h, vider } from './dom.js';
import { criteresActifs, niveauParCode, COMMENTAIRE, NON_RENDU } from './grille.js';
import { chargerNotes, noter, effacerNote, noterPlusieurs, enregistrerCommentaire } from './evaluations.js';

const DELAI_COMMENTAIRE = 1000;

const dateCourte = (iso) => new Date(iso).toLocaleString('fr-FR', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

/**
 * @param zone   élément qui reçoit le panneau
 * @returns {{ recharger: () => Promise<void>, detruire: () => void }}
 */
export function ouvrirPanneauGrille(zone, { eleve, exercice }) {
  const grille = exercice.grille;
  const actifs = criteresActifs(grille, exercice);
  const notes = new Map(); // critère → { niveau, profNom, majLe }
  let commentaireEnregistre = '';
  let minuterie = null;
  let enCours = 0;
  let file = Promise.resolve();
  let detruit = false;

  const etat = h('span', { class: 'grille-etat', 'aria-live': 'polite' });
  const liste = h('div', { class: 'grille-criteres' });
  const commentaire = h('textarea', {
    id: 'commentaire-general', class: 'grille-commentaire', rows: '5',
    placeholder: 'Commentaire général pour cet élève…', 'aria-label': 'Commentaire général',
  });
  const btnNonRendu = h('button', { type: 'button', class: 'secondaire', onclick: () => toutNonRendu() }, 'Tout en Non rendu');

  vider(zone,
    h('div', { class: 'grille-tete' }, h('span', { class: 'discret' }, exercice.nom), etat),
    actifs.length ? liste : h('p', { class: 'discret' }, 'Aucun critère actif pour cet exercice.'),
    h('label', { class: 'grille-label', for: 'commentaire-general' }, 'Commentaire général'),
    commentaire,
    h('div', { class: 'grille-actions' }, btnNonRendu));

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
  function dessinerCriteres() {
    vider(liste, actifs.map((critere) => {
      const note = notes.get(critere.code);
      const niveau = niveauParCode(grille, note?.niveau);
      return h('div', {
        class: `grille-critere${niveau ? ' est-note' : ''}`,
        'data-critere': critere.code,
        title: note ? `Noté par ${note.profNom}, le ${dateCourte(note.majLe)}` : null,
      },
      h('div', { class: 'grille-critere-tete' },
        h('span', { class: 'grille-critere-nom' }, critere.libelle),
        h('span', { class: 'grille-niveau-choisi' }, niveau?.libelle ?? '—')),
      h('div', { class: 'grille-niveaux', role: 'group', 'aria-label': critere.libelle },
        grille.niveaux.map((n) => h('button', {
          type: 'button',
          class: `grille-niveau niveau-${n.code}`,
          'data-niveau': n.code,
          'aria-pressed': String(note?.niveau === n.code),
          title: `${n.libelle} — ${n.description}`,
          onclick: () => choisir(critere.code, n.code),
        }, n.court ?? n.libelle))));
    }));
  }

  function choisir(code, niveau) {
    const avant = notes.get(code);
    if (avant?.niveau === niveau) {
      notes.delete(code); // recliquer efface la note
      dessinerCriteres();
      enregistrer(() => effacerNote(eleve.id, exercice.id, code), () => { notes.set(code, avant); dessinerCriteres(); });
      return;
    }
    notes.set(code, { niveau, profNom: 'moi', majLe: new Date().toISOString() });
    dessinerCriteres();
    enregistrer(
      async () => { appliquer([await noter(eleve.id, exercice.id, code, niveau)]); },
      () => { if (avant) notes.set(code, avant); else notes.delete(code); dessinerCriteres(); },
    );
  }

  function toutNonRendu() {
    const autres = actifs.filter((c) => notes.get(c.code)?.niveau && notes.get(c.code).niveau !== NON_RENDU);
    if (autres.length && !window.confirm(`Remplacer ${autres.length === 1 ? 'la note existante' : `les ${autres.length} notes existantes`} par « Non rendu » ?`)) return;
    const avant = new Map(notes);
    for (const c of actifs) notes.set(c.code, { niveau: NON_RENDU, profNom: 'moi', majLe: new Date().toISOString() });
    dessinerCriteres();
    enregistrer(
      async () => { appliquer(await noterPlusieurs(eleve.id, exercice.id, actifs.map((c) => c.code), NON_RENDU)); },
      () => { notes.clear(); for (const [k, v] of avant) notes.set(k, v); dessinerCriteres(); },
    );
  }

  /** Lignes renvoyées par la base → état local (nom du dernier correcteur, date). */
  function appliquer(lignes) {
    for (const l of lignes) {
      if (l.critere === COMMENTAIRE) continue;
      notes.set(l.critere, { niveau: l.niveau, profNom: l.prof?.nom ?? '?', majLe: l.updated_at });
    }
    if (!detruit) dessinerCriteres();
  }

  // --- Commentaire ------------------------------------------------------------
  function enregistrerCommentaireMaintenant() {
    clearTimeout(minuterie);
    minuterie = null;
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
      const com = lignes.find((l) => l.critere === COMMENTAIRE);
      commentaireEnregistre = com?.commentaire ?? '';
      if (document.activeElement !== commentaire) commentaire.value = commentaireEnregistre;
      afficherEtat('');
    } catch (err) {
      afficherEtat(`Notes non chargées : ${err.message}`, true);
    }
  }

  dessinerCriteres();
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
