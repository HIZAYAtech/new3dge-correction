// Exercices, notes et commentaires (Supabase).
// Droits (règles RLS) : tout prof actif note et corrige ; prof_id = dernier correcteur ;
// seul le superviseur modifie les critères actifs d'un exercice.

import { supabase } from './supabase.js';
import { COMMENTAIRE } from './grille.js';

const CLE_EXERCICE = 'exercice:courant';
const CONFLIT = 'eleve_id,exercice_id,critere';
const CHAMPS_NOTE = 'eleve_id, critere, niveau, commentaire, updated_at, prof:profs(nom, compte_test)';

/** Exercices avec leur grille, dans l'ordre d'affichage. */
export async function listerExercices() {
  const { data, error } = await supabase
    .from('exercices')
    .select('id, nom, date, cadence, dossiers, elements, departements, ordre, criteres_actifs, grille:grilles(id, nom, criteres, niveaux)')
    .order('ordre');
  if (error) throw error;
  return data.filter((e) => e.grille);
}

/** Exercice choisi, mémorisé dans le navigateur (par défaut le premier). */
export function exerciceCourant(exercices) {
  let id = null;
  try { id = localStorage.getItem(CLE_EXERCICE); } catch { /* navigation privée */ }
  return exercices.find((e) => e.id === id) ?? exercices[0] ?? null;
}
export function choisirExercice(id) {
  try { localStorage.setItem(CLE_EXERCICE, id); } catch { /* navigation privée */ }
}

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
  if (error) throw error;
  return data;
}

export async function effacerNote(eleveId, exerciceId, critere) {
  const { error } = await supabase.from('evaluations').delete()
    .eq('eleve_id', eleveId).eq('exercice_id', exerciceId).eq('critere', critere);
  if (error) throw error;
}

/** Met plusieurs critères au même niveau (« Tout en Non rendu »). */
export async function noterPlusieurs(eleveId, exerciceId, criteres, niveau) {
  const { data, error } = await supabase
    .from('evaluations')
    .upsert(criteres.map((critere) => ({ eleve_id: eleveId, exercice_id: exerciceId, critere, niveau })), { onConflict: CONFLIT })
    .select(CHAMPS_NOTE);
  if (error) throw error;
  return data;
}

/** Commentaire général : vide = supprimé. */
export async function enregistrerCommentaire(eleveId, exerciceId, texte) {
  const propre = texte.trim();
  if (!propre) return effacerNote(eleveId, exerciceId, COMMENTAIRE);
  const { error } = await supabase
    .from('evaluations')
    .upsert({ eleve_id: eleveId, exercice_id: exerciceId, critere: COMMENTAIRE, niveau: null, commentaire: propre }, { onConflict: CONFLIT });
  if (error) throw error;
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
