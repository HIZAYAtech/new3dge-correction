// Comportements des composants de la charte Hizaya, en JS simple : mêmes classes hz-…, mêmes
// gestes que la version de référence (React). Les styles sont dans css/charte/.
import { h, vider } from './dom.js';

// --- Icônes : trait de 1,5 px, grille de 24 --------------------------------------
const TRACES = {
  alerte: ['M12 4l9 16H3z', 'M12 10v4', 'M12 17h.01'],
  annuler: ['M9 14L4 9l5-5', 'M4 9h10.5a5.5 5.5 0 0 1 0 11H11'],
  bas: ['M6 9l6 6 6-6'],
  coche: ['M5 12.5l4.5 4.5L19 7.5'],
  droite: ['M9 6l6 6-6 6'],
  fermer: ['M6 6l12 12', 'M18 6L6 18'],
  gauche: ['M15 6l-6 6 6 6'],
  options: ['M4.1 12a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0 -1.8 0', 'M11.1 12a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0 -1.8 0', 'M18.1 12a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0 -1.8 0'],
};

export function svg(attributs, traces) {
  const creer = (nom, props) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', nom);
    for (const [k, v] of Object.entries(props)) el.setAttribute(k, v);
    return el;
  };
  const el = creer('svg', attributs);
  el.append(...traces.map((d) => creer('path', { d })));
  return el;
}

export const icone = (nom, taille = 18) => svg({
  class: 'hz-icon', width: taille, height: taille, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
}, TRACES[nom]);

export const boutonIcone = (nom, libelle, surClic) => h('button', {
  type: 'button', class: 'hz-iconbtn', 'aria-label': libelle, title: libelle, onclick: surClic,
}, icone(nom));

// --- Goutte : pleine au repos, de verre le temps d'un geste ------------------------
const ELAN = 'cubic-bezier(.3, .7, .4, 1)';
const VERRE = {
  backgroundColor: 'rgba(255, 255, 255, 0.06)',
  boxShadow: 'inset 0 1px 1.5px rgba(255,255,255,.95), inset 0 -1px 2px rgba(255,255,255,.5), inset 0 0 8px rgba(255,255,255,.28), inset 0 -6px 10px -6px rgba(0,0,0,.16), 0 8px 20px -6px rgba(0,0,0,.3)',
};
const REPOS = 'inset 0 1px 1.5px rgba(255,255,255,0), inset 0 -1px 2px rgba(255,255,255,0), inset 0 0 8px rgba(255,255,255,0), inset 0 -6px 10px -6px rgba(0,0,0,0), 0 3px 10px -3px rgba(0,0,0,.2)';

/** @param etapes [{ …style, offset, verre }] */
function animerGoutte(goutte, etapes, duree) {
  const refuse = (q) => matchMedia(`(prefers-reduced-${q}: reduce)`).matches;
  if (!goutte.animate || !goutte.isConnected || refuse('motion')) return;
  const plein = getComputedStyle(goutte).getPropertyValue(goutte.classList.contains('hz-seg-drop') ? '--seg-drop' : '--drop').trim();
  const sansVerre = refuse('transparency');
  goutte.animate(etapes.map(({ verre, ...style }) => ({
    ...style, ...(verre && !sansVerre ? VERRE : { backgroundColor: plein, boxShadow: REPOS }),
  })), { duration: duree, easing: ELAN });
}

/**
 * Segmented : un choix parmi deux à quatre.
 * @param options [{ id, libelle }]
 * @returns {{ element: HTMLElement, definir: (id) => void }}
 */
export function segmente({ libelle, options, valeur, desactive = false, petit = false, surChoix }) {
  let choisi = valeur;
  let place = null; // { x, l } : où est la goutte
  const goutte = h('span', { class: 'hz-seg-drop', 'aria-hidden': 'true' });
  const boutons = options.map((o) => h('button', {
    type: 'button', 'data-choix': o.id, disabled: desactive, onclick: () => surChoix(o.id),
  }, o.libelle));
  const element = h('div', { class: `hz-seg${petit ? ' hz-seg-sm' : ''}`, role: 'group', 'aria-label': libelle }, goutte, boutons);

  function placer(anime) {
    const b = boutons.find((x) => x.dataset.choix === choisi);
    if (!b?.offsetWidth) return; // pas encore affiché : ResizeObserver y reviendra
    const de = place;
    const a = { x: b.offsetLeft, l: b.offsetWidth };
    place = a;
    goutte.style.transform = `translateX(${a.x}px)`;
    goutte.style.width = `${a.l}px`;
    goutte.classList.add('is-ready');
    if (!anime || !de || de.x === a.x) return;
    const sens = a.x > de.x ? 1 : -1;
    const l = (de.l + a.l) / 2 + Math.abs(a.x - de.x) * 0.45;
    const x = (de.x + a.x) / 2 + ((de.l + a.l) / 2 - l) / 2;
    const etape = (tx, sx, sy, largeur, offset, verre = false) => ({ transform: `translateX(${tx}px) scale(${sx}, ${sy})`, width: `${largeur}px`, offset, verre });
    animerGoutte(goutte, [
      etape(de.x, 1, 1, de.l, 0), etape(de.x, 1.06, 1.22, de.l, 0.14, true), etape(x, 1, 1.1, l, 0.46, true),
      etape(a.x + sens * 2, 1.05, 0.94, a.l, 0.7, true), etape(a.x, 0.98, 1.03, a.l, 0.86), etape(a.x, 1, 1, a.l, 1),
    ], 560);
  }
  function definir(id, anime = true) {
    choisi = id;
    for (const b of boutons) b.setAttribute('aria-pressed', String(b.dataset.choix === id));
    placer(anime);
  }
  definir(valeur, false);
  new ResizeObserver(() => placer(false)).observe(element); // affichage, police chargée
  return { element, definir };
}

/**
 * Switch : un réglage qui s'applique tout de suite.
 * @returns {{ element: HTMLElement, definir: (allume: boolean) => void }}
 */
export function interrupteur({ libelle, allume = false, desactive = false, surChangement }) {
  let etat = null;
  const goutte = h('span', { class: 'hz-switch-knob', 'aria-hidden': 'true' });
  const bouton = h('button', {
    type: 'button', role: 'switch', class: 'hz-switch', disabled: desactive,
    onclick: () => { definir(!etat); surChangement(etat); },
  }, goutte);
  function definir(nouveau) {
    const avant = etat;
    etat = nouveau;
    bouton.setAttribute('aria-checked', String(etat));
    if (avant === null || avant === etat) return;
    const [a, b] = avant ? [12, 0] : [0, 12];
    const sens = b > a ? 1 : -1;
    const etape = (x, echelle, largeur, offset, verre = false) => ({ transform: `translateX(${x}px) scale(${echelle})`, width: `${largeur}px`, offset, verre });
    animerGoutte(goutte, [
      etape(a, '1.28', 30, 0, true), etape(sens > 0 ? a + 2 : b - 6, '1.24, 1.12', 40, 0.34, true),
      etape(b + sens * 1.5, '1.06, 0.95', 29, 0.62, true), etape(b, '0.97, 1.04', 28, 0.8), etape(b, '1', 28, 1),
    ], 520);
  }
  definir(allume);
  return { element: h('label', { class: 'hz-switch-row' }, bouton, h('span', null, libelle)), definir };
}

// --- Messages ----------------------------------------------------------------------
const DUREE_AVIS = 6000;

/**
 * Toast, dans `zone` (class="avis" role="status", présente dès le chargement de la page).
 * @returns {{ annoncer: (message, action?: { libelle, icone, faire }, nomIcone?) => void, fermer: () => void }}
 */
export function messages(zone) {
  let minuterie = null;
  function fermer() {
    clearTimeout(minuterie);
    vider(zone);
  }
  function annoncer(message, action = null, nomIcone = 'coche') {
    fermer();
    zone.append(h('div', { class: 'hz-toast' },
      h('span', { class: 'hz-toast-icon' }, icone(nomIcone)),
      h('span', { class: 'hz-toast-msg' }, message),
      action ? h('button', { type: 'button', class: 'hz-btn hz-btn-plain hz-btn-sm', onclick: () => { fermer(); action.faire(); } },
        action.icone === false ? null : icone('annuler', 16), action.libelle ?? 'Annuler') : null,
      boutonIcone('fermer', 'Fermer', fermer)));
    minuterie = setTimeout(fermer, DUREE_AVIS);
  }
  return { annoncer, fermer };
}

/**
 * Confirm : seulement pour ce qui ne s'annule pas. Échap ou un clic à côté annule.
 * @returns {Promise<boolean>}
 */
export function confirmer({ titre, corps, libelle, danger = true }) {
  return new Promise((resoudre) => {
    let accepte = false;
    const annuler = h('button', { type: 'button', class: 'hz-btn', onclick: () => fenetre.close() }, 'Annuler');
    const fenetre = h('dialog', { class: 'hz-confirm-scrim', role: 'alertdialog', 'aria-labelledby': 'confirmation-titre', 'aria-describedby': 'confirmation-corps' },
      h('div', { class: 'hz-confirm' },
        h('h2', { class: 'hz-confirm-title', id: 'confirmation-titre' }, titre),
        h('p', { class: 'hz-confirm-body', id: 'confirmation-corps' }, corps),
        h('div', { class: 'hz-confirm-actions' }, annuler,
          h('button', { type: 'button', class: `hz-btn ${danger ? 'hz-btn-danger-solid' : 'hz-btn-primary'}`, onclick: () => { accepte = true; fenetre.close(); } }, libelle))));
    fenetre.addEventListener('click', (ev) => { if (ev.target === fenetre) fenetre.close(); });
    fenetre.addEventListener('close', () => { fenetre.remove(); resoudre(accepte); });
    document.body.append(fenetre);
    fenetre.showModal();
    annuler.focus(); // Entrée ne détruit jamais rien par surprise
  });
}

/**
 * Menu : bouton nommé (`libelle`) ou « Plus d'options » (`etiquette`).
 * @param options [{ id, libelle, icone, touche, danger, desactive, choisi } | { separateur: true } | { titre }]
 * @returns {{ element: HTMLElement, definir: (options, libelle?) => void }}
 */
export function menu({ libelle = null, etiquette = 'Plus d’options', aGauche = false, options, surChoix }) {
  let liste = options;
  let panneau = null;
  const texte = h('span', null, libelle ?? '');
  const props = { type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: () => (panneau ? fermer() : ouvrir()) };
  const chevron = icone('bas', 16);
  chevron.classList.add('hz-menu-chev');
  const bouton = libelle !== null
    ? h('button', { ...props, class: 'hz-btn' }, texte, chevron)
    : h('button', { ...props, class: 'hz-iconbtn', 'aria-label': etiquette, title: etiquette }, icone('options'));
  const element = h('span', { class: `hz-menu${aGauche ? ' is-left' : ''}` }, bouton);
  const choix = () => [...panneau.querySelectorAll('.hz-menu-item:not(:disabled)')];

  function fermer(rendreFocus = true) {
    if (!panneau) return;
    panneau.remove();
    panneau = null;
    bouton.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', dehors, true);
    if (rendreFocus) bouton.focus();
  }
  const dehors = (ev) => { if (!element.contains(ev.target)) fermer(false); };

  function ouvrir() {
    panneau = h('div', { class: 'hz-menu-pop', role: 'menu', 'aria-label': libelle ?? etiquette }, liste.map((o) => {
      if (o.separateur) return h('div', { class: 'hz-menu-sep', role: 'separator' });
      if (o.titre) return h('div', { class: 'hz-menu-titre', role: 'presentation' }, o.titre);
      const exclusif = o.choisi !== undefined;
      return h('button', {
        type: 'button', class: `hz-menu-item${o.danger ? ' is-danger' : ''}`, 'data-choix': o.id, disabled: o.desactive,
        role: exclusif ? 'menuitemradio' : 'menuitem', 'aria-checked': exclusif ? String(o.choisi) : null,
        onclick: () => { fermer(); surChoix(o.id); },
      },
      o.icone || o.choisi ? icone(o.icone ?? 'coche', 16) : h('span', { class: 'hz-menu-gap' }),
      h('span', { class: 'hz-menu-label' }, o.libelle),
      o.touche ? h('span', { class: 'hz-menu-hint' }, o.touche) : null);
    }));
    element.append(panneau);
    bouton.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', dehors, true);
    (panneau.querySelector('[aria-checked="true"]') ?? choix()[0])?.focus();
  }

  element.addEventListener('keydown', (ev) => {
    if (!panneau) return;
    ev.stopPropagation(); // menu ouvert : aucun raccourci de la page
    if (ev.key === 'Escape') { ev.preventDefault(); fermer(); return; }
    if (ev.key === 'Tab') { fermer(false); return; }
    const c = choix();
    const i = c.indexOf(document.activeElement);
    const cible = { ArrowDown: (i + 1) % c.length, ArrowUp: (i - 1 + c.length) % c.length, Home: 0, End: c.length - 1 }[ev.key];
    if (cible === undefined) return;
    ev.preventDefault();
    c[cible]?.focus();
  });

  return {
    element,
    definir(nouvelles, nouveauLibelle = null) {
      liste = nouvelles;
      if (nouveauLibelle !== null) texte.textContent = nouveauLibelle;
    },
  };
}
