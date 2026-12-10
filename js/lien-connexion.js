// Arrivée sur la page de connexion : ce que dit l'adresse. Sans DOM ni réseau.
// Les anciens liens magiques (expirés, déjà servis, ouverts ailleurs) y mènent avec #error=… ou ?code=… :
// rien de cela n'est montré, seule compte l'adresse email si le lien la donne.

/**
 * @param requete  window.location.search, ex. « ?email=camille%40exemple.fr »
 * @returns {{ email: string, motif: 'refus' | 'desactive' | null }}
 */
export function lireArrivee(requete = '') {
  const p = new URLSearchParams(String(requete).replace(/^\?/, ''));
  const email = (p.get('email') ?? '').trim().toLowerCase();
  const motif = p.get('motif');
  return {
    email: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : '',
    motif: motif === 'refus' || motif === 'desactive' ? motif : null,
  };
}

/** Lien d'invitation : le site, l'adresse pré-remplie. N'expire jamais (aucun jeton dedans). */
export function lienInvitation(site, email) {
  const u = new URL(site);
  u.search = '';
  u.hash = '';
  u.searchParams.set('email', email.trim().toLowerCase());
  return u.href;
}

/** Les chiffres d'un code saisi, collé ou rempli par le téléphone : 6 au plus. */
export const chiffresDuCode = (texte) => String(texte).replace(/[^0-9]/g, '').slice(0, 6);

/** Mail d'invitation, préparé pour la messagerie du superviseur (rien n'est envoyé par l'outil). */
export function mailInvitation({ prenom, email }, site) {
  const lien = lienInvitation(site, email);
  const sujet = 'Votre accès à l’outil de correction New3dge';
  const corps = [
    `Bonjour${prenom ? ` ${prenom.trim()}` : ''},`,
    '',
    'Votre accès à l’outil de correction New3dge est ouvert :',
    lien,
    '',
    'Ouvrez ce lien, choisissez « Recevoir mon code », puis saisissez les 6 chiffres reçus par mail. La connexion reste ensuite ouverte sur cet appareil.',
    '',
    'Ce lien n’expire pas : gardez-le pour revenir.',
  ].join('\n');
  return { lien, sujet, corps, href: `mailto:${encodeURIComponent(email.trim())}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}` };
}
