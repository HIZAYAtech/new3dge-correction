// Commentaires vidéo dans Supabase : un commentaire = un numéro d'image, dans un exercice.
// Les droits sont garantis par les règles RLS : tout prof actif lit tout,
// chacun ne crée, modifie et supprime que les siens.

import { supabase } from './supabase.js';
import { nomProf } from './droits.js';

const CHAMPS = 'id, prof_id, frame, texte, created_at, updated_at, profs(prenom, nom)';

const versCommentaire = (c) => ({
  id: c.id,
  profId: c.prof_id,
  profNom: nomProf(c.profs),
  image: c.frame,
  texte: c.texte,
  creeLe: c.created_at,
  majLe: c.updated_at,
  modifie: new Date(c.updated_at) - new Date(c.created_at) > 1000,
});

/** Par image, puis du plus ancien au plus récent. */
export const trier = (liste) => liste.sort((a, b) => a.image - b.image || a.creeLe.localeCompare(b.creeLe));

/** Commentaires d'une vidéo dans un exercice. `auteur` : id d'un prof, ou null pour tous. */
export async function chargerCommentaires({ driveFileId, exerciceId, auteur }) {
  let requete = supabase.from('commentaires_video').select(CHAMPS).eq('drive_file_id', driveFileId).eq('exercice_id', exerciceId);
  if (auteur) requete = requete.eq('prof_id', auteur);
  const { data, error } = await requete;
  if (error) throw error;
  return trier(data.map(versCommentaire));
}

export async function creerCommentaire({ driveFileId, eleveId, exerciceId, image, texte }) {
  const { data, error } = await supabase.from('commentaires_video')
    .insert({ drive_file_id: driveFileId, eleve_id: eleveId, exercice_id: exerciceId, frame: image, texte })
    .select(CHAMPS).single();
  if (error) throw error;
  return versCommentaire(data);
}

export async function modifierCommentaire(id, texte) {
  const { data, error } = await supabase.from('commentaires_video').update({ texte }).eq('id', id).select(CHAMPS);
  if (error) throw error;
  if (!data.length) throw new Error("il n'est pas à vous ou n'existe plus");
  return versCommentaire(data[0]);
}

/** Annule une suppression : le même commentaire, à ses dates. */
export async function retablirCommentaire(c, { driveFileId, eleveId, exerciceId }) {
  const { error } = await supabase.from('commentaires_video').insert({
    id: c.id, drive_file_id: driveFileId, eleve_id: eleveId, exercice_id: exerciceId, frame: c.image, texte: c.texte, created_at: c.creeLe, updated_at: c.majLe,
  });
  if (error) throw error;
}

export async function supprimerCommentaire(id) {
  const { data, error } = await supabase.from('commentaires_video').delete().eq('id', id).select('id');
  if (error) throw error;
  if (!data.length) throw new Error("il n'est pas à vous ou n'existe plus");
}
