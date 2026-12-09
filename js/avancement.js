// Accueil : avancement des exercices, prochain élève à noter, nouveaux dépôts, phrases du résumé.
// Fonctions pures, testées par tests/avancement.test.mjs.
import { criteresActifs, avancementCorrection, estConcerne, estEleveTest, indexerNotes, sansCompteTest, trierEleves } from './grille.js';
import { vueExercice } from './livraison.js';

/** Élèves de la promo concernés par un exercice, de BASTARD à ZHANG (élève de test exclu). */
export const elevesConcernes = (exercice, eleves) => trierEleves(eleves.filter((e) => !estEleveTest(e) && estConcerne(exercice, e)));

/** Notes de tous les exercices, sans celles du compte de test : Map exercice → index des notes. */
export function indexParExercice(evaluations) {
  const parExercice = new Map();
  for (const ev of sansCompteTest(evaluations)) {
    if (!parExercice.has(ev.exercice_id)) parExercice.set(ev.exercice_id, []);
    parExercice.get(ev.exercice_id).push(ev);
  }
  return new Map([...parExercice].map(([id, liste]) => [id, indexerNotes(liste)]));
}

/**
 * Un élève est noté quand tous les critères actifs de l'exercice ont un niveau.
 * @returns {{ notes: number, total: number, prochain: object|null, termine: boolean, concernes: object[] }}
 *   prochain : premier élève concerné pas encore noté, dans l'ordre alphabétique
 */
export function avancement(exercice, eleves, index = new Map()) {
  const concernes = elevesConcernes(exercice, eleves);
  const actifs = criteresActifs(exercice.grille, exercice);
  const note = (e) => {
    const { notes, total } = avancementCorrection(index.get(e.id), actifs);
    return total > 0 && notes === total;
  };
  const restants = concernes.filter((e) => !note(e));
  return {
    notes: concernes.length - restants.length,
    total: concernes.length,
    prochain: restants[0] ?? null,
    termine: concernes.length > 0 && !restants.length,
    concernes,
  };
}

/**
 * Élèves concernés qui ont déposé ou modifié un fichier de l'exercice depuis une date.
 * @param arbres  Map élève → arbre Drive (les élèves pas encore lus sont ignorés)
 * @returns {number|null}  null si l'exercice est hors Drive
 */
export function nouveauxDepots(exercice, eleves, arbres, depuis) {
  if (!exercice.dossiers?.length) return null;
  const limite = new Date(depuis).getTime();
  return elevesConcernes(exercice, eleves).filter((e) => {
    const arbre = arbres.get(e.id);
    if (!arbre) return false;
    const { rendus, captures } = vueExercice(arbre, exercice, e);
    return [...rendus, ...captures].some((f) => new Date(f.modifiedTime).getTime() > limite);
  }).length;
}

// --- Textes ---------------------------------------------------------------------------
const pluriel = (n, mot, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;

/** Titre de l'Accueil : « Bonjour Camille » (le prénom du compte connecté). */
export const salutation = (prof) => (prof?.prenom?.trim() ? `Bonjour ${prof.prenom.trim()}` : 'Bonjour');

/** « Mercredi 9 décembre » */
export function titreDate(date) {
  const texte = date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

/** Moment d'une visite : l'heure si c'était aujourd'hui, sinon le jour. */
export function quand(date, maintenant = new Date()) {
  const d = new Date(date);
  if (d.toDateString() === maintenant.toDateString()) {
    return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }
  const annee = d.getFullYear() === maintenant.getFullYear() ? {} : { year: 'numeric' };
  return `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', ...annee })}`;
}

export const texteAvancement = ({ notes, total }) => (total ? `${notes} / ${total} notés` : 'Aucun élève concerné');

/** Ligne de métadonnée d'un exercice à corriger : les dépôts depuis la dernière visite. */
export function texteDepots({ hors, lu, erreur, visite, nouveaux }, maintenant = new Date()) {
  if (hors) return 'Hors Drive';
  if (!visite) return 'Pas encore ouvert';
  if (erreur) return 'Drive illisible';
  if (!lu) return 'Lecture du Drive…';
  const depuis = `depuis ${quand(visite, maintenant)}`;
  return nouveaux ? `${pluriel(nouveaux, 'nouveau dépôt', 'nouveaux dépôts')} ${depuis}` : `Aucun nouveau dépôt ${depuis}`;
}

/**
 * Phrase du prof. Morceaux de texte ; { fort } = la quantité, mise en valeur.
 * @param restes  [{ nom, reste }] : exercices assignés et élèves qu'il reste à noter
 */
export function resumeProf(restes) {
  const ouverts = restes.filter((r) => r.reste > 0);
  if (!ouverts.length) return [restes.length === 1 ? `Tout est noté en ${restes[0].nom}.` : 'Tout est noté dans vos exercices.'];
  if (ouverts.length === 1) {
    const [r] = ouverts;
    return ['Il vous reste ', { fort: pluriel(r.reste, 'élève') }, ` à noter en ${r.nom}.`];
  }
  if (ouverts.length === 2) {
    const [a, b] = ouverts;
    return ['Il vous reste ', { fort: pluriel(a.reste, 'élève') }, ` à noter en ${a.nom} et `, { fort: String(b.reste) }, ` en ${b.nom}.`];
  }
  const somme = ouverts.reduce((s, r) => s + r.reste, 0);
  return ['Il vous reste ', { fort: pluriel(somme, 'élève') }, ` à noter dans ${ouverts.length} exercices.`];
}

/**
 * Phrase du superviseur.
 * @param exercices  [{ assignes: number, termine: boolean }]
 */
export function resumeSuperviseur(exercices) {
  const libres = exercices.filter((x) => !x.assignes).length;
  const finis = exercices.filter((x) => x.termine).length;
  const debut = libres
    ? [{ fort: pluriel(libres, 'exercice') }, libres > 1 ? ' ne sont assignés à personne. ' : ' n’est assigné à personne. ']
    : ['Chaque exercice a son prof. '];
  const fin = finis === exercices.length ? 'Tous sont terminés.'
    : finis ? `${finis} sur ${exercices.length} ${finis > 1 ? 'sont terminés' : 'est terminé'}.` : 'Aucun n’est encore terminé.';
  return [...debut, fin];
}
