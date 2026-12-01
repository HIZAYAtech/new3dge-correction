import { supabase } from './supabase.js';

/** Les élèves, triés par nom puis prénom. */
export async function listerEleves() {
  const { data, error } = await supabase
    .from('eleves')
    .select('id, nom, prenom, departement, drive_folder_id')
    .order('nom')
    .order('prenom');
  if (error) throw error;
  return data;
}

export const libelleDepartement = (dept) => dept || 'non renseigné';
export const nomComplet = (e) => `${e.nom} ${e.prenom}`;

// Filtre de l'écran Promo, gardé pour la session (J/K suit le même ordre).
export const FILTRES = [
  { cle: 'tous', libelle: 'Tous', garde: () => true },
  { cle: 'chara', libelle: 'Chara', garde: (e) => e.departement === 'chara' },
  { cle: 'enviro', libelle: 'Enviro', garde: (e) => e.departement === 'enviro' },
  { cle: 'aucun', libelle: 'Non renseigné', garde: (e) => !e.departement },
];
const CLE_FILTRE = 'promo:filtre';

export function filtreCourant() {
  const cle = sessionStorage.getItem(CLE_FILTRE);
  return FILTRES.find((f) => f.cle === cle) ?? FILTRES[0];
}

export function choisirFiltre(cle) {
  sessionStorage.setItem(CLE_FILTRE, cle);
}
