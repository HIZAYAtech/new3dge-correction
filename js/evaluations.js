// Exercices, notes et commentaires (Supabase).
// Droits (règles RLS) : un prof note et corrige ses exercices assignés, le superviseur tous ;
// prof_id = dernier correcteur ;
// seul le superviseur modifie les critères actifs d'un exercice.

import { supabase } from './supabase.js';
import { COMMENTAIRE } from './grille.js';
import { exerciceParDefaut, exercicesVisibles, estSuperviseur } from './droits.js';

const CLE_EXERCICE = 'exercice:courant';
const CONFLIT = 'eleve_id,exercice_id,critere';
const CHAMPS_NOTE = 'eleve_id, critere, niveau, commentaire, updated_at, prof:profs(prenom, nom, compte_test)';

/** Exercices avec leur grille, dans l'ordre d'affichage. */
export async function listerExercices() {
  const { data, error } = await supabase
    .from('exercices')
    .select('id, nom, date, cadence, dossiers, elements, departements, ordre, criteres_actifs, onglet_sheet, grille:grilles(id, nom, criteres, niveaux)')
    .order('ordre');
  if (error) throw error;
  return data.filter((e) => e.grille);
}

/** Exercice à ouvrir : choisi dans l'onglet, sinon selon les exercices assignés au prof. */
export function exerciceCourant(exercices, prof) {
  const memoire = {};
  try {
    memoire.onglet = sessionStorage.getItem(CLE_EXERCICE);
    memoire.dernier = localStorage.getItem(CLE_EXERCICE);
  } catch { /* navigation privée */ }
  return exerciceParDefaut(exercices, prof, memoire);
}
/**
 * Exercices que ce compte peut ouvrir sur Promo et Élève ; un lien direct (?exercice=…) choisit le sien.
 * null : retour à l'Accueil (prof sans exercice assigné, ou lien vers un exercice qui ne lui est pas assigné).
 */
export function exercicesOuverts(exercices, prof) {
  const visibles = exercicesVisibles(exercices, prof);
  const adresse = new URL(window.location.href);
  const demande = adresse.searchParams.get('exercice');
  if (demande) {
    if (!visibles.some((x) => x.id === demande)) return null;
    choisirExercice(demande);
    adresse.searchParams.delete('exercice'); // un changement d'exercice puis un rechargement le garde
    history.replaceState(history.state, '', adresse);
  }
  if (!visibles.length && !estSuperviseur(prof)) return null;
  return visibles;
}
export function choisirExercice(id) {
  try {
    sessionStorage.setItem(CLE_EXERCICE, id);
    localStorage.setItem(CLE_EXERCICE, id);
  } catch { /* navigation privée */ }
}

/** Refus des règles d'accès : exercice retiré au prof pendant que la page était ouverte. */
const NON_ASSIGNE = 'cet exercice ne vous est pas assigné';
const lisible = (error) => (error.code === '42501' ? new Error(NON_ASSIGNE) : error);

export const libelleDepartements = (exercice) => (exercice.departements?.length === 1
  ? `${exercice.departements[0]}s`
  : 'charas et enviros');

/** Notes d'un exercice (tous les élèves, ou un seul). */
export async function chargerNotes(exerciceId, eleveId = null) {
  let requete = supabase.from('evaluations').select(CHAMPS_NOTE).eq('exercice_id', exerciceId);
  if (eleveId) requete = requete.eq('eleve_id', eleveId);
  const { data, error } = await requete.range(0, 9999);
  if (error) throw error;
  return data;
}

export async function noter(eleveId, exerciceId, critere, niveau) {
  const { data, error } = await supabase
    .from('evaluations')
    .upsert({ eleve_id: eleveId, exercice_id: exerciceId, critere, niveau }, { onConflict: CONFLIT })
    .select(CHAMPS_NOTE)
    .single();
  if (error) throw lisible(error);
  return data;
}

export async function effacerNote(eleveId, exerciceId, critere) {
  const viser = (requete) => requete.eq('eleve_id', eleveId).eq('exercice_id', exerciceId).eq('critere', critere);
  const { data, error } = await viser(supabase.from('evaluations').delete()).select('critere');
  if (error) throw lisible(error);
  if (data.length) return;
  // Rien d'effacé : déjà parti, ou suppression refusée (les règles d'accès la taisent).
  const { data: reste } = await viser(supabase.from('evaluations').select('critere'));
  if (reste?.length) throw new Error(NON_ASSIGNE);
}

/** Met plusieurs critères au même niveau (« Tout en Non Rendu »). */
export async function noterPlusieurs(eleveId, exerciceId, criteres, niveau) {
  const { data, error } = await supabase
    .from('evaluations')
    .upsert(criteres.map((critere) => ({ eleve_id: eleveId, exercice_id: exerciceId, critere, niveau })), { onConflict: CONFLIT })
    .select(CHAMPS_NOTE);
  if (error) throw lisible(error);
  return data;
}

/** Commentaire général : vide = supprimé. */
export async function enregistrerCommentaire(eleveId, exerciceId, texte) {
  const propre = texte.trim();
  if (!propre) return effacerNote(eleveId, exerciceId, COMMENTAIRE);
  const { error } = await supabase
    .from('evaluations')
    .upsert({ eleve_id: eleveId, exercice_id: exerciceId, critere: COMMENTAIRE, niveau: null, commentaire: propre }, { onConflict: CONFLIT });
  if (error) throw lisible(error);
  return null;
}

/** Superviseur : critères actifs d'un exercice. */
export async function majCriteresActifs(exerciceId, codes) {
  const { data, error } = await supabase.from('exercices').update({ criteres_actifs: codes }).eq('id', exerciceId).select('criteres_actifs');
  if (error) throw error;
  if (!data.length) throw new Error('Réglage refusé : réservé au superviseur.');
  return data[0].criteres_actifs;
}

/** Superviseur : dossiers de la livraison rattachés à un exercice (aucun = hors Drive). */
export async function majDossiers(exerciceId, dossiers) {
  const { data, error } = await supabase.from('exercices').update({ dossiers }).eq('id', exerciceId).select('dossiers');
  if (error) throw error;
  if (!data.length) throw new Error('Réglage refusé : réservé au superviseur.');
  return data[0].dossiers;
}

// --- Accueil ---------------------------------------------------------------------
/** Notes de tous les exercices : de quoi compter les élèves notés. */
export async function chargerToutesNotes() {
  const { data, error } = await supabase
    .from('evaluations')
    .select('eleve_id, exercice_id, critere, niveau, prof:profs(compte_test)')
    .not('niveau', 'is', null)
    .range(0, 19999);
  if (error) throw error;
  return data;
}

/** Dernière visite du prof connecté, par exercice : Map exercice → date. */
export async function listerVisites() {
  const { data, error } = await supabase.from('visites').select('exercice_id, vu_le');
  if (error) throw error;
  return new Map(data.map((v) => [v.exercice_id, v.vu_le]));
}

/** Promo ou Élève ouvert sur un exercice. Sans conséquence si l'écriture échoue. */
export function noterVisite(exerciceId) {
  if (!exerciceId) return;
  supabase.rpc('noter_visite', { p_exercice: exerciceId }).then(() => {}, () => {});
}

/** Profs actifs (comptes de test exclus) et leurs exercices. Les exercices : superviseur seulement. */
export async function listerAffectations() {
  const { data, error } = await supabase
    .from('profs')
    .select('id, prenom, nom, role, prof_exercices(exercice_id)')
    .eq('actif', true)
    .eq('compte_test', false)
    .order('nom');
  if (error) throw error;
  return data.map((p) => ({ ...p, exercices: p.prof_exercices.map((x) => x.exercice_id) }));
}
