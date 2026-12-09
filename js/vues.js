import { groupesExercices } from './droits.js';

/**
 * Options du menu des exercices (Promo, Élève) : ceux du prof d'abord.
 * @param libelle (exercice) => string
 */
export const optionsExercices = (exercices, prof, choisi, libelle) => groupesExercices(exercices, prof).flatMap((g) => [
  ...(g.titre ? [{ titre: g.titre }] : []),
  ...g.exercices.map((x) => ({ id: x.id, choisi: x.id === choisi.id, libelle: libelle(x) })),
]);
