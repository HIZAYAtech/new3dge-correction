// Annotations d'image dans Supabase : une ligne par forme.
// Les droits sont garantis par les règles RLS : tout prof actif lit tout,
// chacun ne crée, modifie et supprime que les siennes.

import { supabase } from './supabase.js';
import { valider } from './formes.js';

/** Annotations d'un fichier image (frame vide), dans l'ordre de création. */
export async function chargerAnnotations(driveFileId) {
  const { data, error } = await supabase
    .from('annotations')
    .select('id, prof_id, contenu, created_at, profs(nom)')
    .eq('drive_file_id', driveFileId)
    .is('frame', null)
    .order('created_at');
  if (error) throw error;
  return data
    .filter((a) => valider(a.contenu))
    .map((a) => ({
      id: a.id,
      profId: a.prof_id,
      profNom: a.profs?.nom ?? 'Prof inconnu',
      contenu: a.contenu,
      creeLe: a.created_at,
    }));
}

/** Enregistre une forme. `id` est fourni par l'app (création ou annulation d'un effacement). */
export async function creerAnnotation({ id, driveFileId, eleveId, contenu }) {
  if (!valider(contenu)) throw new Error('Annotation invalide.');
  const { data, error } = await supabase
    .from('annotations')
    .insert({ id, drive_file_id: driveFileId, eleve_id: eleveId, frame: null, contenu })
    .select('id, created_at')
    .single();
  if (error) throw error;
  return data;
}

/** Supprime une de ses formes. Échoue si elle n'existe plus ou appartient à un autre prof. */
export async function supprimerAnnotation(id) {
  const { data, error } = await supabase.from('annotations').delete().eq('id', id).select('id');
  if (error) throw error;
  if (!data.length) throw new Error("Annotation non effacée : elle n'est pas à vous ou n'existe plus.");
}
