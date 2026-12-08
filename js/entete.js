import { h, vider } from './dom.js';
import { deconnecter } from './auth.js';
import { estSuperviseur } from './droits.js';

/** Barre du haut commune aux pages connectées. `bouton` : classe du bouton Déconnexion. */
export function afficherEntete(prof, { page = null, bouton = 'secondaire' } = {}) {
  const barre = document.getElementById('barre');
  vider(
    barre,
    h('a', { class: 'titre-app', href: 'promo.html' }, 'Correction New3dge'),
    h('span', { class: 'utilisateur' },
      estSuperviseur(prof) ? h('a', { href: 'profs.html', 'aria-current': page === 'profs' && 'page' }, 'Profs') : null,
      h('span', null, prof.nom),
      h('button', { type: 'button', class: bouton, onclick: deconnecter }, 'Déconnexion')),
  );
  barre.hidden = false;
}
