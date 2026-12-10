import { supabase } from './supabase.js';
import { nomProf } from './droits.js';
import { h, messageChargement } from './dom.js';
import { toutesLes } from './periodique.js';

export const MSG_REFUS = "Cette adresse n'a pas accès à l'outil, contactez Patrice.";
export const MSG_DESACTIVE = 'Compte désactivé';
const MSG_TROP = 'Trop de demandes. Attendez une minute, puis réessayez.';

const PERIODE_COMPTE = 3 * 60 * 1000;

/**
 * Demande un code de connexion (6 chiffres, par mail, sans lien).
 * Refuse avant tout envoi si l'email n'est pas un prof actif ; le hook
 * « Before User Created » côté Supabase refuse aussi en dernier recours.
 * @returns {{ ok: boolean, message: string, desactive?: boolean }}
 */
export async function demanderCode(emailBrut) {
  const email = emailBrut.trim().toLowerCase();
  if (!email) return { ok: false, message: 'Saisissez votre email.' };

  const { data: etat, error: errCheck } = await supabase.rpc('etat_prof', {
    p_email: email,
  });
  if (errCheck) {
    return { ok: false, message: 'Erreur technique, réessayez dans un instant.' };
  }
  if (etat === 'desactive') return { ok: false, message: MSG_DESACTIVE, desactive: true };
  if (!etat) return { ok: false, message: MSG_REFUS };

  const { error } = await supabase.auth.signInWithOtp({ email });
  if (error) {
    if (error.status === 403 || error.status === 422) return { ok: false, message: MSG_REFUS }; // refus du hook
    if (error.status === 429) return { ok: false, message: MSG_TROP };
    return { ok: false, message: "L'envoi du code a échoué, réessayez dans un instant." };
  }
  return { ok: true, message: '' };
}

/**
 * Vérifie le code reçu ; la session ouverte reste sur l'appareil (localStorage) jusqu'à la déconnexion.
 * @returns {{ ok: boolean, message: string }}
 */
export async function verifierCode(emailBrut, code) {
  const email = emailBrut.trim().toLowerCase();
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
  if (!error) return { ok: true, message: '' };
  if (error.status === 429) return { ok: false, message: MSG_TROP };
  if (error.status >= 500 || !error.status) return { ok: false, message: 'Pas de réponse du serveur. Vérifiez votre connexion, puis réessayez.' };
  return { ok: false, message: 'Code incorrect ou expiré.' };
}

/**
 * Garde de page : renvoie le prof connecté et actif, sinon redirige vers la connexion.
 * @returns {Promise<{ id: string, nom: string, role: string, exercices: string[] } | null>}
 */
export async function exigerProf() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    // Pas connecté, ou ancien lien magique expiré, déjà servi, ouvert ailleurs : la page de connexion, jamais une erreur.
    window.location.replace('index.html');
    return null;
  }

  // Null si l'email n'est pas (ou plus) celui d'un prof.
  const { data: prof, error } = await supabase.rpc('moi');
  if (error) { // panne passagère : on ne déconnecte personne pour autant
    document.body.prepend(h('p', { class: 'erreur', role: 'alert', style: 'padding: 24px' }, messageChargement('votre compte', error)));
    return null;
  }
  if (!prof || prof.desactive) {
    await congedier(prof ? 'desactive' : 'refus');
    return null;
  }
  // Désactivé pendant que la page est ouverte.
  toutesLes(PERIODE_COMPTE, async () => {
    const { data, error: panne } = await supabase.rpc('moi');
    if (!panne && data?.desactive) congedier('desactive');
  });
  return { ...prof, nom: nomProf(prof) };
}

async function congedier(motif) {
  oublierDrive();
  await supabase.auth.signOut();
  window.location.replace(`index.html?motif=${motif}`);
}

/** Efface de l'onglet le jeton Google et la liste des fichiers. */
function oublierDrive() {
  for (const cle of Object.keys(sessionStorage)) if (cle.startsWith('drive:')) sessionStorage.removeItem(cle);
}

export async function deconnecter() {
  oublierDrive();
  await supabase.auth.signOut({ scope: 'local' }); // cet appareil seulement : le téléphone reste connecté
  window.location.replace('index.html');
}

export async function sessionActive() {
  const { data: { session } } = await supabase.auth.getSession();
  return Boolean(session);
}
