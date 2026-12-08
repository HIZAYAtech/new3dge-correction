// Calques : noms et ordre. Fonctions pures, testées par tests/calques.test.mjs.

/** « Calque 1 », « Calque 2 »… : le premier numéro au-dessus de ceux déjà pris. */
export function nomSuivant(noms) {
  const pris = noms.map((n) => /^Calque (\d+)$/.exec(n)?.[1]).filter(Boolean).map(Number);
  return `Calque ${Math.max(0, ...pris) + 1}`;
}

/** Liste avec l'élément `id` déplacé à la position `vers`. */
export function deplacer(liste, id, vers) {
  const element = liste.find((x) => x.id === id);
  if (!element) return liste;
  const reste = liste.filter((x) => x !== element);
  reste.splice(Math.max(0, Math.min(reste.length, vers)), 0, element);
  return reste;
}

/** Ordre d'empilement, du dessous au dessus : ceux des autres profs, puis les miens. */
export function empilement(calques, profId) {
  const rang = (c) => (c.profId === profId ? 1 : 0);
  return [...calques].sort((a, b) => rang(a) - rang(b)
    || (rang(a) ? 0 : a.profNom.localeCompare(b.profNom, 'fr') || a.profId.localeCompare(b.profId))
    || a.ordre - b.ordre);
}
