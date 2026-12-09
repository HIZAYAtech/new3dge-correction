import { h, vider } from './dom.js';
import { deconnecter } from './auth.js';
import { estSuperviseur } from './droits.js';
import { icone, menu, optionSombre } from './charte.js';
import { surOrdinateur } from './telephone.js';

/** Menu du compte, en haut à droite de chaque écran : interrupteur « Sombre » et déconnexion. */
export function compte(prof) {
  const options = () => [optionSombre(), { separateur: true }, { id: 'sortir', libelle: 'Se déconnecter' }];
  const choix = menu({
    libelle: prof.nom, classe: 'hz-btn hz-btn-plain hz-btn-sm', options: options(),
    surChoix: (id, allume) => { if (id === 'sombre') window.theme.choisir(allume); else deconnecter(); },
  });
  document.addEventListener('theme', () => choix.definir(options())); // changé ailleurs (autre onglet, système)
  return h('span', { class: 'compte' }, choix.element);
}

const ETROIT = matchMedia('(max-width: 900px)'); // comme css/ecran.css

/**
 * Cadre des écrans Accueil, Promo, Exercices et Profs : compte en haut à droite ; Nav à gauche (Accueil et
 * Promo ; Exercices et Profs en plus pour le superviseur), en bas sur un écran étroit.
 */
export function afficherCadre(prof, page) {
  const barre = document.getElementById('barre');
  vider(barre,
    h('span', { class: 'titre-app' }, 'Correction ', h('span', { class: 'hz-brand' }, 'New3dge')),
    compte(prof));
  barre.hidden = false;
  // Profs et Exercices : la gestion se fait sur ordinateur ; sur téléphone, une phrase à la place (css/ecran.css).
  const gestion = { profs: 'Profs', exercices: 'Exercices' }[page];
  if (gestion && !barre.parentElement.querySelector(':scope > .sur-ordinateur')) barre.after(surOrdinateur(gestion));

  const nav = document.getElementById('nav');
  const lien = (cible, nomIcone, libelle) => h('a', { class: 'hz-nav-item', href: `${cible}.html`, 'aria-current': cible === page && 'page' },
    icone(nomIcone), h('span', { class: 'hz-nav-label' }, libelle));
  vider(nav, h('div', { class: 'hz-nav-head' }, 'Correction ', h('span', { class: 'hz-brand' }, 'New3dge')), lien('accueil', 'maison', 'Accueil'),
    // Promo : rien à y voir pour un prof sans exercice assigné.
    ...(estSuperviseur(prof) || prof.exercices.length ? [lien('promo', 'revue', 'Promo')] : []),
    ...(estSuperviseur(prof) ? [lien('exercices', 'coche', 'Exercices'), lien('profs', 'personnes', 'Profs')] : []));
  const orienter = () => { nav.className = `hz-nav hz-nav-${ETROIT.matches ? 'bar' : 'rail'}`; };
  orienter();
  ETROIT.addEventListener('change', orienter);
  nav.hidden = false;
}
