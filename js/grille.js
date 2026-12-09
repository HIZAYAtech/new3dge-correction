// Grille de notation et export : fonctions pures, testées par tests/grille.test.mjs.

export const COMMENTAIRE = 'commentaire-general';
export const NON_RENDU = 'non-rendu';
export const TRICHE = 'triche';
export const HORS_CURSEUR = [NON_RENDU, TRICHE];

/** Niveaux du curseur, de gauche à droite (Trop insuffisant → Excellent). */
export const niveauxCurseur = (grille) => grille.niveaux.filter((n) => !HORS_CURSEUR.includes(n.code)).reverse();

/** Un élève est concerné par un exercice si son département y figure (département vide : concerné). */
export const estConcerne = (exercice, eleve) => !eleve.departement
  || !exercice.departements?.length || exercice.departements.includes(eleve.departement);

/** Critères actifs d'un exercice, dans l'ordre de la grille. */
export function criteresActifs(grille, exercice) {
  const actifs = new Set(exercice.criteres_actifs ?? []);
  return grille.criteres.filter((c) => actifs.has(c.code));
}

// Noms affichés dans la grille de l'écran Élève. La base garde les intitulés du Sheet, en capitales.
const NOMS_CRITERES = {
  'rigueur-brief': 'Rigueur, respect de brief et efficacité de production',
  'rigueur-fichier': 'Rigueur et gestion de fichier / scène',
  observation: 'Observation / sens artistique / logique',
  modeling: 'Modeling / sculpt',
  lookdev: 'Lookdev / surfacing',
  'rig-animation': 'Rig / animation',
  lighting: 'Lighting / rendering',
  compositing: 'Compositing / color grading',
};
export const nomCritere = (critere) => NOMS_CRITERES[critere.code] ?? critere.libelle;

export const niveauParCode = (grille, code) => grille.niveaux.find((n) => n.code === code) ?? null;

/** Convention : un élève de test a le nom « TEST » (exclu de l'export). */
export const estEleveTest = (eleve) => eleve.nom === 'TEST';

/** Notes sans celles du compte prof de test (ignorées par Promo et par l'export). */
export const sansCompteTest = (evaluations) => evaluations.filter((ev) => !ev.prof?.compte_test);

/** Tri NOM puis Prénom, ordre alphabétique français (celui du fichier d'évaluation). */
export function trierEleves(eleves) {
  const cmp = (a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' });
  return [...eleves].sort((a, b) => cmp(a.nom, b.nom) || cmp(a.prenom, b.prenom));
}

/** Map élève → Map critère → évaluation. */
export function indexerNotes(evaluations) {
  const index = new Map();
  for (const ev of evaluations) {
    if (!index.has(ev.eleve_id)) index.set(ev.eleve_id, new Map());
    index.get(ev.eleve_id).set(ev.critere, ev);
  }
  return index;
}

/** Critères actifs notés pour un élève. */
export function avancementCorrection(notesEleve, actifs) {
  const notes = actifs.filter((c) => notesEleve?.get(c.code)?.niveau).length;
  return { notes, total: actifs.length };
}

// --- Sheet d'évaluation : un onglet par exercice, notes en D4:N37 ---------------------
export const LIGNES_SHEET = 34;
/** Colonnes D à N, les mêmes dans tous les onglets. */
export const COLONNES_SHEET = [
  'global', 'rigueur-brief', 'rigueur-fichier', 'observation', 'modeling', 'lookdev',
  'cfx', 'rig-animation', 'fx', 'lighting', 'compositing',
];

/**
 * Bloc à coller en D4 de l'onglet de l'exercice : une ligne par élève (NOM puis Prénom, élèves de
 * test exclus), les 11 colonnes du Sheet, libellé exact du niveau. Case vide si le critère est
 * désactivé, non noté, ou l'élève non concerné.
 */
export function texteSheet({ eleves, evaluations, grille, exercice }) {
  const promo = trierEleves(eleves.filter((e) => !estEleveTest(e)));
  if (promo.length !== LIGNES_SHEET) {
    // Une ligne de trop ou de moins décalerait les notes d'un élève sur un autre.
    throw new Error(`le Sheet attend ${LIGNES_SHEET} élèves, la base en compte ${promo.length}`);
  }
  const actifs = new Set(exercice.criteres_actifs ?? []);
  const index = indexerNotes(sansCompteTest(evaluations));
  return promo.map((e) => {
    const notes = estConcerne(exercice, e) ? index.get(e.id) : null;
    return COLONNES_SHEET
      .map((code) => (actifs.has(code) ? niveauParCode(grille, notes?.get(code)?.niveau)?.libelle : null) ?? '')
      .join('\t');
  }).join('\n');
}
