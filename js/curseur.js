// Notation au doigt (téléphone) : un curseur de la charte par critère, à la place des traits.
// Six crans, de Trop Insuffisant à Excellent ; la goutte s'aimante au cran le plus proche et le nom du
// niveau s'affiche en grand pendant le geste. Un tap pose directement le niveau touché.
// Le geste reste au curseur : la feuille ne défile pas, l'image ne change pas. Un geste vertical qui
// commence sur le curseur fait défiler la feuille, sans rien noter.
// Même interface que l'échelle de l'ordinateur (js/echelle.js) : { element, definir }.
import { h } from './dom.js';

const PAUSE_CLAVIER = 450;
const SEUIL = 8; // px avant de décider : glisser le curseur ou faire défiler

/** Le premier ancêtre qui défile verticalement. */
function defileur(el) {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement;
}

/**
 * @param niveaux    [{ code, libelle }] de gauche à droite (Trop Insuffisant → Excellent)
 * @param surApercu  (niveau | null, geste) : niveau visé pendant le geste, null à la fin
 * @param surChoix   (code | null) au relâchement
 */
export function creerCurseur({ niveaux, libelle, surApercu, surChoix }) {
  const max = niveaux.length - 1;
  let index = null;
  let hors = false;
  let geste = null; // { id, x0, y0, i0, sens: null | 'curseur' | 'defiler', vise, dernierY, zone }
  let minuterie = null;

  const crans = niveaux.map((_, k) => h('span', { class: 'curseur-cran', 'aria-hidden': 'true', style: `left: ${(k / max) * 100}%` }));
  const rempli = h('span', { class: 'curseur-rempli', 'aria-hidden': 'true' });
  const goutte = h('span', { class: 'curseur-goutte', 'aria-hidden': 'true' });
  const grand = h('span', { class: 'curseur-grand', 'aria-hidden': 'true', hidden: true });
  const element = h('div', {
    class: 'curseur', role: 'slider', tabindex: '0',
    'aria-label': libelle, 'aria-valuemin': '0', 'aria-valuemax': String(max),
  }, h('span', { class: 'curseur-piste', 'aria-hidden': 'true' }, rempli, crans), goutte, grand);

  /** Position (0..1) du cran i sur la piste. */
  const part = (i) => i / max;
  function afficher(i = index, tenu = false) {
    const note = i !== null && (!hors || tenu);
    element.classList.toggle('est-note', note);
    element.classList.toggle('est-hors', hors && !tenu);
    element.classList.toggle('est-tenu', tenu);
    if (note) element.style.setProperty('--p', part(i));
    crans.forEach((c, k) => c.classList.toggle('est-passe', note && k <= i));
    if (note) {
      element.setAttribute('aria-valuenow', String(i));
      element.setAttribute('aria-valuetext', niveaux[i].libelle);
    } else {
      element.removeAttribute('aria-valuenow');
      element.setAttribute('aria-valuetext', hors ? 'hors échelle' : 'à noter');
    }
  }

  /** Cran le plus proche d'une abscisse (aimant). */
  const cranSous = (clientX) => {
    const r = element.querySelector('.curseur-piste').getBoundingClientRect();
    return Math.min(max, Math.max(0, Math.round(((clientX - r.left) / r.width) * max)));
  };

  function montrerGrand(i) {
    grand.textContent = niveaux[i].libelle;
    grand.hidden = false;
    grand.style.setProperty('--p', part(i));
  }

  function viser(i) {
    if (geste.vise === i) return;
    geste.vise = i;
    afficher(i, true);
    montrerGrand(i);
    surApercu(niveaux[i], true);
  }

  // --- Doigt (et souris) ----------------------------------------------------------
  element.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 || geste) return;
    ev.stopPropagation(); // ni la feuille ni l'image ne prennent ce geste
    if (ev.pointerType !== 'touch') ev.preventDefault();
    try { element.setPointerCapture(ev.pointerId); } catch { /* doigt déjà levé */ }
    geste = { id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, x: ev.clientX, y: ev.clientY, sens: ev.pointerType === 'touch' ? null : 'curseur', vise: null, zone: null };
    if (geste.sens === 'curseur') viser(cranSous(ev.clientX));
  });
  element.addEventListener('pointermove', (ev) => {
    if (!geste || ev.pointerId !== geste.id) return;
    ev.stopPropagation();
    const dy = ev.clientY - geste.y;
    geste.x = ev.clientX;
    geste.y = ev.clientY;
    if (!geste.sens) {
      const ax = Math.abs(ev.clientX - geste.x0), ay = Math.abs(ev.clientY - geste.y0);
      if (Math.max(ax, ay) < SEUIL) return;
      geste.sens = ay > ax * 1.2 ? 'defiler' : 'curseur';
      if (geste.sens === 'defiler') { geste.zone = defileur(element); geste.zone.scrollTop -= ev.clientY - geste.y0; return; }
    }
    if (geste.sens === 'defiler') { geste.zone.scrollTop -= dy; return; }
    viser(cranSous(ev.clientX));
  });
  // iOS Safari : sans cela, un glisser commencé sur le curseur ferait défiler la page.
  element.addEventListener('touchmove', (ev) => { if (geste) ev.preventDefault(); }, { passive: false });

  const finir = (ev, annule) => {
    if (!geste || ev.pointerId !== geste.id) return;
    ev.stopPropagation();
    const g = geste;
    geste = null;
    grand.hidden = true;
    if (g.sens === 'defiler' || annule) { afficher(); surApercu(null, true); return; }
    // La dernière position connue : certains navigateurs donnent (0, 0) au relâchement.
    const i = g.vise ?? cranSous(g.x);
    surApercu(null, true);
    const change = i !== index || hors;
    if (change) { index = i; hors = false; }
    afficher();
    if (change) surChoix(niveaux[i].code);
  };
  element.addEventListener('pointerup', (ev) => finir(ev, false));
  element.addEventListener('pointercancel', (ev) => finir(ev, true));
  element.addEventListener('lostpointercapture', (ev) => { if (geste && ev.pointerId === geste.id) finir(ev, false); });

  // --- Clavier (lecteurs d'écran, clavier externe) ---------------------------------
  function valider() {
    clearTimeout(minuterie);
    minuterie = null;
    surApercu(null, true);
    surChoix(niveaux[index].code);
  }
  element.addEventListener('keydown', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const depart = index === null || hors ? index ?? Math.floor(max / 2) : null;
    let i = null;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') i = depart ?? Math.min(max, index + 1);
    else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') i = depart ?? Math.max(0, index - 1);
    else if (ev.key === 'Home') i = 0;
    else if (ev.key === 'End') i = max;
    else return;
    ev.preventDefault();
    ev.stopPropagation();
    index = i;
    hors = false;
    afficher();
    surApercu(niveaux[i], true);
    clearTimeout(minuterie);
    minuterie = setTimeout(valider, PAUSE_CLAVIER);
  });
  element.addEventListener('blur', () => { if (minuterie) valider(); });

  afficher();
  return {
    element,
    definir(code, estHors = false) {
      if (geste || minuterie) return; // ne pas contrarier un geste en cours
      const i = niveaux.findIndex((n) => n.code === code);
      index = i >= 0 ? i : null;
      hors = estHors;
      afficher();
    },
  };
}
