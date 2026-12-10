// Comportements des composants de la charte Hizaya, en JS simple : mêmes classes hz-…, mêmes
// gestes que la version de référence (React). Les styles sont dans css/charte/.
import { h, vider } from './dom.js';

// --- Icônes : trait de 1,5 px, grille de 24 --------------------------------------
const TRACES = {
  ajuster: ['M8 3H5a2 2 0 0 0-2 2v3', 'M21 8V5a2 2 0 0 0-2-2h-3', 'M3 16v3a2 2 0 0 0 2 2h3', 'M16 21h3a2 2 0 0 0 2-2v-3'],
  alerte: ['M12 4l9 16H3z', 'M12 10v4', 'M12 17h.01'],
  annuler: ['M9 14L4 9l5-5', 'M4 9h10.5a5.5 5.5 0 0 1 0 11H11'],
  bas: ['M6 9l6 6 6-6'],
  boucle: ['M17 2l4 4-4 4', 'M3 11v-1a4 4 0 0 1 4-4h14', 'M7 22l-4-4 4-4', 'M21 13v1a4 4 0 0 1-4 4H3'],
  cadenas: ['M6 11h12v9H6z', 'M8 11V8a4 4 0 0 1 8 0v3'],
  coche: ['M5 12.5l4.5 4.5L19 7.5'],
  corbeille: ['M4 7h16', 'M10 11v6', 'M14 11v6', 'M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12', 'M9 7V4h6v3'],
  deplacer: ['M18 11V6a2 2 0 0 0-4 0', 'M14 10V4a2 2 0 0 0-4 0v2', 'M10 10.5V6a2 2 0 0 0-4 0v8', 'M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15'],
  droite: ['M9 6l6 6-6 6'],
  fermer: ['M6 6l12 12', 'M18 6L6 18'],
  fleche: ['M7 7h10v10', 'M7 17L17 7'],
  gauche: ['M15 6l-6 6 6 6'],
  gomme: ['M21 21H8a2 2 0 0 1-1.42-.587l-3.994-3.999a2 2 0 0 1 0-2.828l10-10a2 2 0 0 1 2.829 0l5.999 6a2 2 0 0 1 0 2.828L12.834 21', 'M5.082 11.09l8.828 8.828'],
  oeil: ['M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  oeilBarre: ['M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49', 'M14.084 14.158a3 3 0 0 1-4.242-4.242', 'M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143', 'M2 2l20 20'],
  info: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 11v5.5', 'M12 7.5h.01'],
  inverser: ['M8 3L4 7l4 4', 'M4 7h16', 'M16 21l4-4-4-4', 'M20 17H4'],
  lecture: ['M8 5.5v13l10.5-6.5z'],
  maison: ['M4 10.5L12 4l8 6.5V20H4z', 'M10 20v-5h4v5'],
  moins: ['M5 12h14'],
  panneau: ['M4 5h16v14H4z', 'M15 5v14'],
  pause: ['M8.5 5.5v13', 'M15.5 5.5v13'],
  personnes: ['M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z', 'M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6', 'M16 4.5a3.5 3.5 0 0 1 0 6.5', 'M18 14.5c1.8.8 3 2.8 3 5.5'],
  pinceau: ['M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z', 'M15 5l4 4'],
  plus: ['M12 5v14', 'M5 12h14'],
  recherche: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M20 20l-4-4'],
  rectangle: ['M4 6h16v12H4z'],
  revue: ['M4 5h16v11H9l-5 4z', 'M8.5 10.5l2 2 4-4'],
  options: ['M4.1 12a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0 -1.8 0', 'M11.1 12a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0 -1.8 0', 'M18.1 12a0.9 0.9 0 1 0 1.8 0a0.9 0.9 0 1 0 -1.8 0'],
  texte: ['M12 5v14', 'M5 8V5h14v3', 'M9.5 19h5'],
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

/** Spinner : une attente dont on ne connaît pas la durée. */
export function spinner(taille = 16) {
  const rond = svg({ width: taille, height: taille, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round' }, ['M14.5 8A6.5 6.5 0 0 0 8 1.5']);
  const cercle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  for (const [k, v] of Object.entries({ cx: 8, cy: 8, r: 6.5, 'stroke-opacity': 0.2 })) cercle.setAttribute(k, v);
  rond.prepend(cercle);
  return h('span', { class: 'hz-spinner', 'aria-hidden': 'true' }, rond);
}
export const boutonIcone = (nom, libelle, surClic, taille = 18) => h('button', {
  type: 'button', class: 'hz-iconbtn', 'aria-label': libelle, title: libelle, onclick: surClic,
}, icone(nom, taille));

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
 * Segmented : un choix parmi deux à quatre (ou aucun : null).
 * @param options [{ id, libelle, titre }]
 * @returns {{ element: HTMLElement, definir: (id) => void, permettre: (id, oui: boolean) => void }}
 */
export function segmente({ libelle, options, valeur, desactive = false, petit = false, surChoix }) {
  let choisi = valeur;
  let place = null; // { x, l } : où est la goutte
  const goutte = h('span', { class: 'hz-seg-drop', 'aria-hidden': 'true' });
  const boutons = options.map((o) => h('button', {
    type: 'button', 'data-choix': o.id, disabled: desactive, title: o.titre, onclick: () => surChoix(o.id),
  }, o.libelle));
  const element = h('div', { class: `hz-seg${petit ? ' hz-seg-sm' : ''}`, role: 'group', 'aria-label': libelle }, goutte, boutons);

  function placer(anime) {
    const b = boutons.find((x) => x.dataset.choix === choisi);
    if (!b) { // aucun choix : pas de goutte
      place = null;
      goutte.classList.remove('is-ready');
      return;
    }
    if (!b.offsetWidth) return; // pas encore affiché : ResizeObserver y reviendra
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
  const permettre = (id, oui) => { boutons.find((b) => b.dataset.choix === id).disabled = !oui; };
  return { element, definir, permettre };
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

/**
 * Piste d'un Slider et sa goutte.
 * @param surApercu (valeur) pendant le geste ; surChoix (valeur) une fois relâché
 */
export function piste({ libelle, max = 100, surApercu, surChoix = () => {} }) {
  const champ = h('input', { type: 'range', class: 'hz-range', min: 0, max, step: 1, value: 0, 'aria-label': libelle });
  const goutte = h('span', { class: 'hz-range-drop', 'aria-hidden': 'true' });
  const element = h('div', { class: 'hz-range-wrap' }, champ, goutte);
  let tenu = false;
  function montrer() {
    const part = Number(champ.max) ? champ.value / champ.max : 0;
    element.style.setProperty('--p', part);
    champ.style.setProperty('--pct', `${part * 100}%`);
  }
  champ.addEventListener('input', () => { montrer(); surApercu(Number(champ.value)); });
  champ.addEventListener('change', () => surChoix(Number(champ.value)));
  const tenir = (oui) => {
    if (tenu === oui) return;
    tenu = oui;
    element.classList.toggle('is-dragging', oui);
    goutte.classList.toggle('is-liquid', oui);
    if (oui) return;
    const etape = (echelle, offset, verre = false) => ({ transform: `translate(-50%, -50%) scale(${echelle})`, offset, verre });
    animerGoutte(goutte, [etape('1.6, 1.5', 0, true), etape('0.9, 1.08', 0.45), etape('1.05, 0.97', 0.72), etape('1', 1)], 460);
  };
  champ.addEventListener('pointerdown', () => { if (!champ.disabled) tenir(true); });
  for (const fin of ['pointerup', 'pointercancel', 'change', 'blur']) champ.addEventListener(fin, () => tenir(false));
  return {
    element,
    champ,
    estTenue: () => tenu,
    definir(valeur, nouveauMax = champ.max) {
      champ.max = nouveauMax;
      champ.value = valeur;
      montrer();
    },
  };
}

/**
 * Slider : une valeur en %, réglée en voyant l'effet.
 * @param surApercu (valeur) pendant le geste ; surChoix (valeur) une fois relâché
 * @returns {{ element: HTMLElement, definir: (valeur: number, possible: boolean) => void }}
 */
export function reglage({ libelle, surApercu, surChoix }) {
  const lue = h('span', { class: 'hz-slider-value' });
  const { element, champ, estTenue, definir } = piste({ libelle, surApercu: (v) => { montrer(); surApercu(v); }, surChoix });
  const montrer = () => { lue.textContent = champ.disabled ? '—' : `${champ.value} %`; };
  return {
    element: h('div', { class: 'hz-slider' }, h('div', { class: 'hz-slider-head' }, h('span', { class: 'hz-slider-label' }, libelle), lue), element),
    definir(valeur, possible) {
      if (estTenue()) return; // ne pas contrarier un geste en cours
      champ.disabled = !possible;
      definir(valeur);
      montrer();
    },
  };
}

/** Option « Sombre » d'un menu (celui du compte) : un interrupteur, le menu reste ouvert. */
export const optionSombre = () => ({ id: 'sombre', libelle: 'Sombre', bascule: window.theme.estSombre() });

/** Interrupteur « Sombre » de l'outil (js/theme.js). */
export function interrupteurSombre() {
  const { theme } = window;
  const sombre = interrupteur({ libelle: 'Sombre', allume: theme.estSombre(), surChangement: theme.choisir });
  document.addEventListener('theme', () => sombre.definir(theme.estSombre()));
  return sombre.element;
}

// --- Petits éléments -----------------------------------------------------------------
/** Checkbox : un choix dans une sélection multiple. */
export const caseACocher = ({ libelle, valeur, cochee, surChangement }) => h('label', { class: 'hz-check' },
  h('input', { type: 'checkbox', class: 'hz-check-input', value: valeur, checked: cochee, onchange: surChangement }),
  h('span', { class: 'hz-check-box', 'aria-hidden': 'true' }, svg({ viewBox: '0 0 16 16', width: 16, height: 16 }, ['M3.5 8.5l3 3 6-6.5'])),
  h('span', { class: 'hz-check-text' }, libelle));

/** Tag : un filtre qu'on active. */
export const pastille = ({ libelle, compte, active, surClic }) => h('button', {
  type: 'button', class: 'hz-tag', 'aria-pressed': String(active), onclick: surClic,
}, active ? icone('coche', 14) : null, libelle, h('span', { class: 'hz-tag-count' }, compte));

/** Status : l'état d'un objet. @param ton 'ok' | 'warn' | 'danger' | 'idle' */
export const etat = (ton, mot, valeur) => h('span', { class: `hz-status hz-status-${ton}` },
  h('span', { class: 'hz-status-dot', 'aria-hidden': 'true' }), mot, h('span', { class: 'hz-status-value' }, valeur));

/** Field de recherche ; Échap ou la croix l'effacent. @param surSaisie appelé avec le texte */
export function recherche({ libelle, surSaisie }) {
  const champ = h('input', { class: 'hz-input', type: 'text', placeholder: libelle, 'aria-label': libelle, autocomplete: 'off', spellcheck: 'false' });
  const croix = h('button', { type: 'button', class: 'hz-input-clear', 'aria-label': 'Effacer', hidden: true, onclick: () => { changer(''); champ.focus(); } }, icone('fermer', 14));
  const loupe = icone('recherche', 16);
  loupe.classList.add('hz-input-icon');
  function changer(texte) {
    if (champ.value !== texte) champ.value = texte;
    croix.hidden = !texte;
    surSaisie(texte);
  }
  champ.addEventListener('input', () => changer(champ.value));
  champ.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape' || !champ.value) return;
    ev.stopPropagation();
    changer('');
  });
  return h('div', { class: 'hz-field' }, h('div', { class: 'hz-input-wrap' }, loupe, champ, croix));
}

/**
 * DataTable. Les colonnes `detail` n'apparaissent qu'avec detailler(true) ; sinon la cellule
 * `apercu` de chaque ligne, visible au survol, les résume.
 * @param colonnes [{ id, libelle, detail }], la première n'est jamais un détail
 * @param tri { colonne, descendant } ; surTri reçoit le nouveau, à l'appelant de ranger `corps`
 * @returns {{ element, corps, ligne: (surClic) => { tr, cellules: object }, detailler: (oui) => void }}
 */
export function tableau({ colonnes, tri, surTri }) {
  let courant = tri;
  const [premiere, ...suite] = colonnes;
  const places = [premiere, { id: 'apercu' }, ...suite];
  const classe = (c) => (c.id === 'apercu' ? 'hz-td-peek' : c.detail ? 'est-detail' : null);
  const entetes = colonnes.map((c) => {
    const fleche = icone('bas', 14);
    fleche.classList.add('hz-th-arrow');
    const bouton = h('button', {
      type: 'button', class: 'hz-th-btn',
      onclick: () => { courant = { colonne: c.id, descendant: courant.colonne === c.id && !courant.descendant }; montrerTri(); surTri(courant); },
    }, c.libelle, fleche);
    return { c, bouton, fleche, th: h('th', { class: classe(c), 'data-colonne': c.id }, bouton) };
  });
  function montrerTri() {
    for (const { c, bouton, fleche, th } of entetes) {
      const actif = c.id === courant.colonne;
      bouton.classList.toggle('is-on', actif);
      fleche.classList.toggle('is-up', actif && !courant.descendant);
      if (actif) th.setAttribute('aria-sort', courant.descendant ? 'descending' : 'ascending'); else th.removeAttribute('aria-sort');
    }
  }
  montrerTri();
  const [th1, ...ths] = entetes.map((e) => e.th);
  const corps = h('tbody');
  const element = h('table', { class: 'hz-table' },
    h('thead', null, h('tr', null, th1, h('th', { class: 'hz-th-peek', 'aria-hidden': 'true' }), ths)), corps);
  return {
    element,
    corps,
    ligne(surClic) {
      const cellules = Object.fromEntries(places.map((c) => [c.id, h('td', { class: classe(c), 'data-colonne': c.id })]));
      const tr = h('tr', { class: 'is-clickable', onclick: (ev) => { if (!ev.target.closest('a, button')) surClic(); } }, Object.values(cellules));
      return { tr, cellules };
    },
    detailler(oui) { element.classList.toggle('avec-details', oui); },
  };
}

// --- Messages ----------------------------------------------------------------------
const DUREE_AVIS = 6000;

/**
 * Toast, dans `zone` (class="avis" role="status", présente dès le chargement de la page).
 * @returns {{ annoncer: (message, action?: { libelle, icone, faire }, nomIcone?, duree?) => void, fermer: () => void }}
 */
export function messages(zone) {
  let minuterie = null;
  function fermer() {
    clearTimeout(minuterie);
    vider(zone);
  }
  function annoncer(message, action = null, nomIcone = 'coche', duree = DUREE_AVIS) {
    fermer();
    zone.append(h('div', { class: 'hz-toast' },
      h('span', { class: 'hz-toast-icon' }, icone(nomIcone)),
      h('span', { class: 'hz-toast-msg' }, message),
      action ? h('button', { type: 'button', class: 'hz-btn hz-btn-plain hz-btn-sm', onclick: () => { fermer(); action.faire(); } },
        action.icone === false ? null : icone('annuler', 16), action.libelle ?? 'Annuler') : null,
      boutonIcone('fermer', 'Fermer', fermer)));
    minuterie = setTimeout(fermer, duree);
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
 * @param options [{ id, libelle, icone, touche, danger, desactive, choisi } | { id, libelle, bascule } | { separateur: true } | { titre }]
 *   `bascule` (vrai / faux) : un interrupteur ; surChoix(id, allume), et le menu reste ouvert.
 * @returns {{ element: HTMLElement, definir: (options, libelle?) => void }}
 */
export function menu({ libelle = null, classe = 'hz-btn', etiquette = 'Plus d’options', aGauche = false, options, surChoix }) {
  let liste = options;
  let panneau = null;
  let suivi = 0; // requestAnimationFrame : le menu suit son bouton (défilement, redimensionnement)
  const texte = h('span', null, libelle ?? '');
  const props = { type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: () => (panneau ? fermer() : ouvrir()) };
  const chevron = icone('bas', 16);
  chevron.classList.add('hz-menu-chev');
  const bouton = libelle !== null
    ? h('button', { ...props, class: classe }, texte, chevron)
    : h('button', { ...props, class: 'hz-iconbtn', 'aria-label': etiquette, title: etiquette }, icone('options'));
  const element = h('span', { class: `hz-menu${aGauche ? ' is-left' : ''}` }, bouton);
  const choix = () => [...panneau.querySelectorAll('.hz-menu-item:not(:disabled)')];

  function fermer(rendreFocus = true) {
    if (!panneau) return;
    cancelAnimationFrame(suivi);
    panneau.remove();
    panneau = null;
    bouton.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', dehors, true);
    if (rendreFocus && bouton.isConnected) bouton.focus();
  }
  const dehors = (ev) => {
    if (element.contains(ev.target) || panneau?.contains(ev.target)) return;
    fermer(false);
    // Au doigt, toucher à côté ferme le menu, et rien d'autre : ni plein écran, ni geste sur l'image.
    if (ev.pointerType === 'touch') ev.stopPropagation();
  };

  /** Ni séparateur en tête, en fin ou en double, ni titre sans rien dessous. */
  function nettoyer(options) {
    const l = options.filter((o, i, t) => !o.titre || (t[i + 1] && !t[i + 1].titre && !t[i + 1].separateur));
    return l.filter((o, i, t) => !o.separateur || (i > 0 && i < t.length - 1 && !t[i + 1].separateur));
  }

  // Le menu vit dans une couche au-dessus de tout (fin de <body>) : rien de la page ne passe dessus,
  // ni en-tête, ni panneau, ni image. Placé sous son bouton, ou au-dessus si la place manque en bas.
  let hauteur = 0;
  function placer() {
    if (!panneau) return;
    if (!bouton.isConnected || !bouton.getClientRects().length) { fermer(false); return; }
    const r = bouton.getBoundingClientRect();
    const MARGE = 8, ECART = 6;
    const dessous = innerHeight - r.bottom - ECART - MARGE, dessus = r.top - ECART - MARGE;
    const enHaut = hauteur > dessous && dessus > dessous;
    const place = Math.max(120, enHaut ? dessus : dessous);
    const h1 = Math.min(hauteur, place);
    const l = panneau.offsetWidth;
    const gauche = aGauche ? r.left : r.right - l;
    panneau.style.maxHeight = `${place}px`;
    panneau.style.top = `${Math.round(enHaut ? r.top - ECART - h1 : r.bottom + ECART)}px`;
    panneau.style.left = `${Math.round(Math.min(Math.max(MARGE, gauche), innerWidth - MARGE - l))}px`;
    panneau.classList.toggle('vers-haut', enHaut);
  }
  const suivre = () => { placer(); if (panneau) suivi = requestAnimationFrame(suivre); };

  function ouvrir() {
    const lignes = nettoyer(liste);
    // Retrait à gauche seulement si une ligne au moins montre une icône ou une coche : sinon, aucun vide.
    const avecIcones = lignes.some((o) => o.icone || o.choisi === true);
    const vide = () => (avecIcones ? h('span', { class: 'hz-menu-gap' }) : null);
    panneau = h('div', { class: 'hz-menu-pop is-calque', role: 'menu', 'aria-label': libelle ?? etiquette }, lignes.map((o) => {
      if (o.separateur) return h('div', { class: 'hz-menu-sep', role: 'separator' });
      if (o.titre) return h('div', { class: 'hz-menu-titre', role: 'presentation' }, o.titre);
      if (o.bascule !== undefined) {
        const visuel = h('span', { class: 'hz-switch hz-menu-switch', 'aria-hidden': 'true', 'aria-checked': String(o.bascule) }, h('span', { class: 'hz-switch-knob' }));
        return h('button', {
          type: 'button', class: 'hz-menu-item', 'data-choix': o.id, role: 'menuitemcheckbox', 'aria-checked': String(o.bascule),
          onclick: (ev) => {
            const allume = ev.currentTarget.getAttribute('aria-checked') !== 'true';
            o.bascule = allume;
            ev.currentTarget.setAttribute('aria-checked', String(allume));
            visuel.setAttribute('aria-checked', String(allume));
            surChoix(o.id, allume);
          },
        }, vide(), h('span', { class: 'hz-menu-label' }, o.libelle), visuel);
      }
      const exclusif = o.choisi !== undefined;
      return h('button', {
        type: 'button', class: `hz-menu-item${o.danger ? ' is-danger' : ''}`, 'data-choix': o.id, disabled: o.desactive,
        role: exclusif ? 'menuitemradio' : 'menuitem', 'aria-checked': exclusif ? String(o.choisi) : null,
        onclick: () => { fermer(); surChoix(o.id); },
      },
      o.icone || o.choisi ? icone(o.icone ?? 'coche', 16) : vide(),
      h('span', { class: 'hz-menu-label' }, o.libelle),
      o.touche ? h('span', { class: 'hz-menu-hint' }, o.touche) : null);
    }));
    // Ouvert depuis une capsule sombre posée sur une image, il en garde le thème.
    const theme = bouton.parentElement?.closest('[data-theme]');
    if (theme && theme !== document.documentElement) panneau.setAttribute('data-theme', theme.getAttribute('data-theme'));
    panneau.addEventListener('keydown', clavier);
    document.body.append(panneau);
    hauteur = panneau.offsetHeight;
    bouton.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', dehors, true);
    suivre();
    (panneau.querySelector('[aria-checked="true"]') ?? choix()[0])?.focus({ preventScroll: true });
  }

  function clavier(ev) {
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
  }
  element.addEventListener('keydown', clavier);

  return {
    element,
    definir(nouvelles, nouveauLibelle = null) {
      liste = nouvelles;
      if (nouveauLibelle !== null) texte.textContent = nouveauLibelle;
    },
  };
}

/**
 * Quand la place manque : `etapes` s'appliquent une à une, dans l'ordre (d'abord les actions secondaires
 * dans « Plus d'options », puis les sélecteurs en menus…), jusqu'à ce que `conteneur` ne déborde plus.
 * Chaque étape : (appliquer: boolean) => void. Tout est rejoué à chaque changement de taille de `observe`
 * (un élément ou plusieurs). `marge` : débord voulu (bouton décalé pour l'alignement optique).
 */
export function ranger(conteneur, etapes, observe = conteneur, marge = 0) {
  const deborde = () => conteneur.scrollWidth > conteneur.clientWidth + marge + 1;
  const rejouer = () => {
    if (!conteneur.isConnected) return;
    for (const e of [...etapes].reverse()) e(false);
    for (const e of etapes) { if (!deborde()) break; e(true); }
  };
  const observateur = new ResizeObserver(rejouer);
  for (const el of [observe].flat().filter(Boolean)) observateur.observe(el);
  document.fonts?.ready.then(rejouer);
  return { rejouer, arreter: () => observateur.disconnect() };
}

/**
 * Segmented qui devient un menu déroulant quand la place manque (étape de ranger()).
 * Mêmes paramètres que segmente ; `libelle` nomme le menu quand rien n'est choisi.
 * @returns {{ element, definir, permettre, enMenu: (oui: boolean) => void }}
 */
export function segmenteSouple(params) {
  const seg = segmente(params);
  const permis = new Map(params.options.map((o) => [o.id, !params.desactive]));
  let choisi = params.valeur;
  const options = () => params.options.map((o) => ({ id: o.id, libelle: o.libelle, choisi: o.id === choisi, desactive: !permis.get(o.id) }));
  const nom = () => params.options.find((o) => o.id === choisi)?.libelle ?? params.libelle;
  const deroulant = menu({ libelle: nom(), classe: `hz-btn hz-btn-sm hz-seg-menu${params.petit ? ' is-small' : ''}`, aGauche: true, options: options(), surChoix: params.surChoix });
  deroulant.element.hidden = true;
  const element = h('span', { class: 'hz-seg-souple' }, seg.element, deroulant.element);
  return {
    element,
    definir(id) { choisi = id; seg.definir(id); deroulant.definir(options(), nom()); },
    permettre(id, oui) { permis.set(id, oui); seg.permettre(id, oui); deroulant.definir(options()); },
    enMenu(oui) { seg.element.hidden = oui; deroulant.element.hidden = !oui; },
  };
}
