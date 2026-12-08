import { supabase } from './supabase.js';

export const MSG_REFUS =
  "Cet email n'est pas autorisé. Demande au superviseur de t'ajouter.";

const PROMO_URL = () => new URL('promo.html', window.location.href).href;

/**
 * Demande un lien de connexion.
 * Refuse avant tout envoi si l'email n'est pas un prof actif ; le hook
 * « Before User Created » côté Supabase refuse aussi en dernier recours.
 * @returns {{ ok: boolean, message: string }}
 */
export async function demanderLien(emailBrut) {
  const email = emailBrut.trim().toLowerCase();
  if (!email) return { ok: false, message: 'Saisis ton email.' };

  const { data: autorise, error: errCheck } = await supabase.rpc('prof_autorise', {
    p_email: email,
  });
  if (errCheck) {
    return { ok: false, message: 'Erreur technique, réessaie dans un instant.' };
  }
  if (!autorise) return { ok: false, message: MSG_REFUS };

  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: PROMO_URL() },
  });
  if (error) {
    if (error.status === 403) return { ok: false, message: MSG_REFUS };
    if (error.status === 429) {
      return { ok: false, message: 'Trop de demandes. Attends une minute avant de redemander un lien.' };
    }
    return { ok: false, message: "L'envoi du lien a échoué, réessaie dans un instant." };
  }
  return {
    ok: true,
    message: `Lien envoyé à ${email}. Ouvre le mail et clique sur « Me connecter ».`,
  };
}

/**
 * Garde de page : renvoie le prof connecté et actif, sinon redirige vers la connexion.
 * @returns {Promise<{ id: string, nom: string, role: string } | null>}
 */
export async function exigerProf() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    const lienInvalide = (window.__hashInitial || '').includes('error');
    window.location.replace(lienInvalide ? 'index.html?motif=lien' : 'index.html');
    return null;
  }

  // Les RLS ne renvoient la ligne que si le prof est présent et actif.
  const { data: prof, error } = await supabase
    .from('profs')
    .select('id, nom, role')
    .eq('email', session.user.email.toLowerCase())
    .eq('actif', true)
    .maybeSingle();

  if (error || !prof) {
    oublierDrive();
    await supabase.auth.signOut();
    window.location.replace('index.html?motif=refus');
    return null;
  }
  return prof;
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
