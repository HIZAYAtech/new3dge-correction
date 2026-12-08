// Calques et annotations d'image dans Supabase : une ligne par calque, une ligne par forme.
// Les droits sont garantis par les règles RLS : tout prof actif lit tout, chacun ne crée,
// modifie et supprime que les siens, et ne dessine que sur ses propres calques.

import { supabase } from './supabase.js';
import { valider } from './formes.js';
import { nomProf } from './droits.js';

/**
 * Calques d'une image dans un exercice (de tous les profs), avec leurs annotations.
 * @returns {Promise<{ calques: object[], annotations: object[] }>}
 */
export async function chargerCalques({ driveFileId, exerciceId }) {
  const { data, error } = await supabase
    .from('calques')
    .select('id, prof_id, nom, visible, opacite, ordre, profs(prenom, nom), annotations(id, contenu, created_at)')
    .eq('drive_file_id', driveFileId)
    .eq('exercice_id', exerciceId)
    .order('ordre');
  if (error) throw error;
  const calques = data.map((c) => ({
    id: c.id,
    profId: c.prof_id,
    profNom: nomProf(c.profs),
    nom: c.nom,
    visible: c.visible,
    opacite: c.opacite,
    ordre: c.ordre,
  }));
  const annotations = data.flatMap((c) => c.annotations.filter((a) => valider(a.contenu)).map((a) => ({
    id: a.id,
    calqueId: c.id,
    profId: c.prof_id,
    profNom: nomProf(c.profs),
    contenu: a.contenu,
    creeLe: a.created_at,
  }))).sort((a, b) => a.creeLe.localeCompare(b.creeLe));
  return { calques, annotations };
}

/** `id` est fourni par l'app, comme pour les formes : l'écran n'attend pas la base. */
export async function creerCalque({ id, driveFileId, eleveId, exerciceId, nom, ordre }) {
  const { error } = await supabase.from('calques')
    .insert({ id, drive_file_id: driveFileId, eleve_id: eleveId, exercice_id: exerciceId, nom, ordre });
  if (error) throw error;
}

/** Nom, visibilité, opacité ou ordre d'un de ses calques. */
export async function modifierCalque(id, champs) {
  const { data, error } = await supabase.from('calques').update(champs).eq('id', id).select('id');
  if (error) throw error;
  if (!data.length) throw new Error("Calque non modifié : il n'est pas à vous ou n'existe plus.");
}

/** Supprime un de ses calques, avec tous ses dessins. */
export async function supprimerCalque(id) {
  const { data, error } = await supabase.from('calques').delete().eq('id', id).select('id');
  if (error) throw error;
  if (!data.length) throw new Error("Calque non supprimé : il n'est pas à vous ou n'existe plus.");
}

/** Enregistre une forme. `id` est fourni par l'app (création ou annulation d'un effacement). */
export async function creerAnnotation({ id, driveFileId, eleveId, calqueId, contenu }) {
  if (!valider(contenu)) throw new Error('Annotation invalide.');
  const { error } = await supabase.from('annotations')
    .insert({ id, drive_file_id: driveFileId, eleve_id: eleveId, calque_id: calqueId, frame: null, contenu });
  if (error) throw error;
}

/** Supprime une de ses formes. Échoue si elle n'existe plus ou appartient à un autre prof. */
export async function supprimerAnnotation(id) {
  const { data, error } = await supabase.from('annotations').delete().eq('id', id).select('id');
  if (error) throw error;
  if (!data.length) throw new Error("Annotation non effacée : elle n'est pas à vous ou n'existe plus.");
}
