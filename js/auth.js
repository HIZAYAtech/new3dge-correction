import { supabase } from './supabase.js';
import { nomProf } from './droits.js';
import { h, messageChargement } from './dom.js';
import { toutesLes } from './periodique.js';
import { erreurLien } from './lien-connexion.js';

export const MSG_REFUS =
  "Cet email n'est pas autorisé. Demandez au superviseur de vous ajouter.";
export const MSG_DESACTIVE = 'Compte désactivé';

const PERIODE_COMPTE = 3 * 60 * 1000;
const ACCUEIL_URL = () => new URL('accueil.html', window.location.href).href;

/**
 * Demande un lien de connexion.
 * Refuse avant tout envoi si l'email n'est pas un prof actif ; le hook
 * « Before User Created » côté Supabase refuse aussi en dernier recours.
 * @returns {{ ok: boolean, message: string, desactive?: boolean }}
 */
export async function demanderLien(emailBrut) {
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
  return envoyerLien(email);
}

/** Envoie le mail de connexion d'un prof. */
export async function envoyerLien(email) {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: ACCUEIL_URL() },
  });
  if (error) {
    if (error.status === 403) return { ok: false, message: MSG_REFUS };
    if (error.status === 429) {
      return { ok: false, message: 'Trop de demandes. Attendez une minute avant de redemander un lien.' };
    }
    return { ok: false, message: "L'envoi du lien a échoué, réessayez dans un instant." };
  }
  return {
    ok: true,
    message: `Lien envoyé à ${email}. Ouvrez le mail et cliquez sur « Me connecter ».`,
  };
}

/**
 * Garde de page : renvoie le prof connecté et actif, sinon redirige vers la connexion.
 * @returns {Promise<{ id: string, nom: string, role: string, exercices: string[] } | null>}
 */
export async function exigerProf() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    // Lien expiré, déjà servi ou ouvert ailleurs : la page de connexion l'explique (jamais le code d'erreur).
    const lien = erreurLien(window.__hashInitial ?? window.location.hash, window.__requeteInitiale ?? window.location.search);
    window.location.replace(lien ? `index.html?motif=${lien}` : 'index.html');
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
  await supabase.auth.signOut();
  window.location.replace('index.html');
}

export async function sessionActive() {
  const { data: { session } } = await supabase.auth.getSession();
  return Boolean(session);
}
