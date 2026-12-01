import { h, vider } from './dom.js';
import { deconnecter } from './auth.js';

/** Barre du haut commune aux pages connectées. */
export function afficherEntete(prof) {
  const barre = document.getElementById('barre');
  vider(
    barre,
    h('a', { class: 'titre-app', href: 'promo.html' }, 'Correction New3dge'),
    h('span', { class: 'utilisateur' },
      h('span', null, prof.nom),
      h('button', { type: 'button', class: 'secondaire', onclick: deconnecter }, 'Déconnexion')),
  );
  barre.hidden = false;
}
