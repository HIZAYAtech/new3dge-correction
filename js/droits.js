// Profs : nom affiché, exercices assignés, droit de noter. Sans DOM ni réseau.
// L'écran ne fait que refléter ces droits : ce sont les règles RLS qui les garantissent.

/** Ligne de la table profs → « Prénom Nom ». */
export const nomProf = (p) => [p?.prenom, p?.nom].filter(Boolean).join(' ') || 'Prof inconnu';

export const estSuperviseur = (prof) => prof.role === 'superviseur';
export const estAssigne = (prof, exercice) => prof.exercices.includes(exercice.id);

/** Exercices qu'un compte voit : tous pour le superviseur ; pour un prof, seulement ceux qui lui sont assignés. */
export const exercicesVisibles = (exercices, prof) => (estSuperviseur(prof) ? exercices : exercices.filter((e) => estAssigne(prof, e)));

/** Grille et commentaire général : le superviseur partout, un prof dans ses exercices. */
export const peutNoter = (prof, exercice) => estSuperviseur(prof) || estAssigne(prof, exercice);

/**
 * Exercice ouvert par défaut : celui choisi dans cet onglet ; sinon le dernier choisi, s'il est
 * assigné au prof ; sinon son premier exercice assigné. Sans exercice assigné : le dernier choisi.
 */
export function exerciceParDefaut(exercices, prof, { onglet = null, dernier = null } = {}) {
  const trouver = (id) => exercices.find((e) => e.id === id);
  const miens = exercices.filter((e) => estAssigne(prof, e));
  const choisi = trouver(dernier);
  return trouver(onglet)
    ?? (choisi && (!miens.length || miens.includes(choisi)) ? choisi : null)
    ?? miens[0] ?? exercices[0] ?? null;
}

/**
 * Menu des exercices. Un prof n'y voit que les siens ; le superviseur, les siens d'abord.
 * Un seul groupe sans titre s'il n'y a rien à distinguer.
 */
export function groupesExercices(exercices, prof) {
  const visibles = exercicesVisibles(exercices, prof);
  const miens = visibles.filter((e) => estAssigne(prof, e));
  const autres = visibles.filter((e) => !estAssigne(prof, e));
  if (!miens.length || !autres.length) return [{ titre: null, exercices: visibles }];
  return [{ titre: 'Mes exercices', exercices: miens }, { titre: 'Autres exercices', exercices: autres }];
}
