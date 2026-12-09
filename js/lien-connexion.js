// Lien de connexion qui n'a pas abouti : ce que dit l'adresse d'arrivée. Sans DOM ni réseau.

const AILLEURS = /code_verifier|flow_state/; // lien à code, ouvert hors du navigateur de la demande

/**
 * Supabase renvoie l'erreur dans le fragment (#error=…&error_code=otp_expired) ou dans la requête (?error=…).
 * Un « ?code=… » resté sans session vient d'un lien ouvert dans un autre navigateur que celui de la demande.
 * @returns {'expire' | 'ailleurs' | null} jamais le code d'erreur lui-même : il n'est pas montré
 */
export function erreurLien(fragment = '', requete = '', { session = false } = {}) {
  const p = new URLSearchParams(`${String(fragment).replace(/^#/, '')}&${String(requete).replace(/^\?/, '')}`);
  const code = p.get('error_code') ?? '';
  if (AILLEURS.test(code)) return 'ailleurs';
  if (p.get('error') || code) return 'expire'; // otp_expired, access_denied… : expiré ou déjà servi
  if (p.get('code') && !session) return 'ailleurs';
  return null;
}

/** Textes de l'écran d'arrivée. */
export const TEXTES_LIEN = {
  expire: {
    titre: 'Ce lien a expiré',
    texte: 'Les liens de connexion sont valables 1 heure et ne servent qu’une fois.',
  },
  ailleurs: {
    titre: 'Ce lien a été ouvert dans un autre navigateur',
    texte: 'Il ne s’ouvre que dans le navigateur où il a été demandé. Demandez-en un nouveau ici : il fonctionnera dans ce navigateur.',
  },
};
