// Commentaires vidéo dans Supabase : un commentaire = un numéro d'image.
// Les droits sont garantis par les règles RLS : tout prof actif lit tout,
// chacun ne crée, modifie et supprime que les siens.

import { supabase } from './supabase.js';

const CHAMPS = 'id, prof_id, frame, texte, created_at, updated_at, profs(nom)';

const versCommentaire = (c) => ({
  id: c.id,
  profId: c.prof_id,
  profNom: c.profs?.nom ?? 'Prof inconnu',
  image: c.frame,
  texte: c.texte,
  creeLe: c.created_at,
  modifie: new Date(c.updated_at) - new Date(c.created_at) > 1000,
});

/** Par image, puis du plus ancien au plus récent. */
export const trier = (liste) => liste.sort((a, b) => a.image - b.image || a.creeLe.localeCompare(b.creeLe));

export async function chargerCommentaires(driveFileId) {
  const { data, error } = await supabase.from('commentaires_video').select(CHAMPS).eq('drive_file_id', driveFileId);
  if (error) throw error;
  return trier(data.map(versCommentaire));
}

export async function creerCommentaire({ driveFileId, eleveId, image, texte }) {
  const { data, error } = await supabase.from('commentaires_video')
    .insert({ drive_file_id: driveFileId, eleve_id: eleveId, frame: image, texte })
    .select(CHAMPS).single();
  if (error) throw error;
  return versCommentaire(data);
}

export async function modifierCommentaire(id, texte) {
  const { data, error } = await supabase.from('commentaires_video').update({ texte }).eq('id', id).select(CHAMPS);
  if (error) throw error;
  if (!data.length) throw new Error("il n'est pas à toi ou n'existe plus");
  return versCommentaire(data[0]);
}

export async function supprimerCommentaire(id) {
  const { data, error } = await supabase.from('commentaires_video').delete().eq('id', id).select('id');
  if (error) throw error;
  if (!data.length) throw new Error("il n'est pas à toi ou n'existe plus");
}
