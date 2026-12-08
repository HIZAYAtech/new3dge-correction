import { h, vider } from './dom.js';
import { deconnecter } from './auth.js';
import { estSuperviseur } from './droits.js';
import { icone, interrupteurSombre, menu } from './charte.js';

/** Barre du haut de l'écran Élève, en attendant qu'il passe à la charte. */
export function afficherEntete(prof) {
  const barre = document.getElementById('barre');
  vider(
    barre,
    h('a', { class: 'titre-app', href: 'promo.html' }, 'Correction New3dge'),
    h('span', { class: 'utilisateur' },
      estSuperviseur(prof) ? h('a', { href: 'profs.html' }, 'Profs') : null,
      interrupteurSombre(),
      h('span', null, prof.nom),
      h('button', { type: 'button', class: 'secondaire', onclick: deconnecter }, 'Déconnexion')),
  );
  barre.hidden = false;
}

const ETROIT = matchMedia('(max-width: 900px)'); // comme css/ecran.css

/**
 * Cadre des écrans Promo et Profs : compte en haut à droite ; Nav à gauche pour le superviseur
 * (un prof n'a qu'une destination), en bas sur un écran étroit.
 */
export function afficherCadre(prof, page) {
  const barre = document.getElementById('barre');
  vider(barre,
    h('span', { class: 'titre-app' }, 'Correction New3dge'),
    h('span', { class: 'compte' },
      interrupteurSombre(),
      menu({ libelle: prof.nom, classe: 'hz-btn hz-btn-plain hz-btn-sm', options: [{ id: 'sortir', libelle: 'Se déconnecter' }], surChoix: deconnecter }).element));
  barre.hidden = false;
  if (!estSuperviseur(prof)) return;

  const nav = document.getElementById('nav');
  const lien = (cible, nomIcone, libelle) => h('a', { class: 'hz-nav-item', href: `${cible}.html`, 'aria-current': cible === page && 'page' },
    icone(nomIcone), h('span', { class: 'hz-nav-label' }, libelle));
  vider(nav, h('div', { class: 'hz-nav-head' }, 'Correction New3dge'), lien('promo', 'revue', 'Promo'), lien('profs', 'personnes', 'Profs'));
  const orienter = () => { nav.className = `hz-nav hz-nav-${ETROIT.matches ? 'bar' : 'rail'}`; };
  orienter();
  ETROIT.addEventListener('change', orienter);
  nav.hidden = false;
}
