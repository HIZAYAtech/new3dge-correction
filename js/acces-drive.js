// Jeton Google temporaire, en lecture seule, remis par la fonction Supabase « jeton-drive »
// aux seuls profs connectés. Gardé pour l'onglet (sessionStorage), effacé à la déconnexion.

import { supabase } from './supabase.js';

const CLE = 'drive:jeton';
const MARGE = 60 * 1000;

let courant = null; // { jeton, expire }
let demande = null; // demande en cours, partagée

function lire() {
  if (!courant) {
    try { courant = JSON.parse(sessionStorage.getItem(CLE)); } catch { /* rien en mémoire */ }
  }
  return courant && courant.expire - Date.now() > MARGE ? courant.jeton : null;
}

async function demander() {
  const { data, error } = await supabase.functions.invoke('jeton-drive');
  if (error || !data?.jeton) {
    const refuse = error?.context?.status === 403;
    throw new Error(refuse
      ? 'accès au Drive réservé aux profs connectés : reconnectez-vous'
      : 'accès au Drive indisponible pour le moment : réessayez dans un instant');
  }
  courant = data;
  try { sessionStorage.setItem(CLE, JSON.stringify(data)); } catch { /* sans importance */ }
  return data.jeton;
}

/** Vrai si un jeton valable est déjà là : pas d'attente de la fonction. */
export const jetonEnMain = () => Boolean(lire());

/** Jeton valable. `perime` : jeton que Google vient de refuser, à ne pas resservir. */
export async function jetonDrive({ perime } = {}) {
  const jeton = lire();
  if (jeton && jeton !== perime) return jeton;
  demande ??= demander().finally(() => { demande = null; });
  return demande;
}
