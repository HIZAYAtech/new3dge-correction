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

/**
 * Texte tabulé à coller dans le Sheet d'évaluation : une ligne par élève (NOM puis
 * Prénom, élèves de test exclus), une colonne par critère actif dans l'ordre de la
 * grille, intitulé exact du niveau (case vide si non noté ou élève non concerné).
 */
export function texteExport({ eleves, evaluations, grille, exercice, enTete = false, avecNoms = false }) {
  const actifs = criteresActifs(grille, exercice);
  const index = indexerNotes(evaluations);
  const nettoyer = (v) => String(v ?? '').replace(/[\t\r\n]+/g, ' ');
  const lignes = [];
  if (enTete) lignes.push([...(avecNoms ? ['NOM', 'Prénom'] : []), ...actifs.map((c) => c.libelle)]);
  for (const e of trierEleves(eleves.filter((x) => !estEleveTest(x)))) {
    const notes = estConcerne(exercice, e) ? index.get(e.id) : null;
    lignes.push([
      ...(avecNoms ? [e.nom, e.prenom] : []),
      ...actifs.map((c) => niveauParCode(grille, notes?.get(c.code)?.niveau)?.libelle ?? ''),
    ]);
  }
  return lignes.map((l) => l.map(nettoyer).join('\t')).join('\n');
}
