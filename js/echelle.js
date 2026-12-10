// Scale de la charte : les niveaux d'un critère, en traits qu'on remplit.
//
// - Souris / stylet : un clic suffit ; on peut aussi glisser. Le niveau visé est annoncé pendant le
//   survol et le geste (surApercu), et enregistré au relâchement seulement (surChoix).
// - Clavier (un arrêt de Tab par critère) : ← → changent de niveau (enregistré après une courte
//   pause), Début / Fin, Suppr ou Retour arrière pour effacer.
// « À noter » est un état à part : jamais un niveau par défaut.

import { h } from './dom.js';

const PAUSE_CLAVIER = 450;

/**
 * @param niveaux    [{ code, libelle, description }] de gauche à droite
 * @param surApercu  (niveau | null, geste) : niveau visé, null à la fin ; geste = faux au simple survol
 * @param surChoix   (code | null) au relâchement / après la pause clavier
 * @returns {{ element: HTMLElement, definir: (code: string | null, hors?: boolean) => void }}
 */
export function creerEchelle({ niveaux, libelle, surApercu, surChoix }) {
  const max = niveaux.length - 1;
  let index = null;
  let hors = false; // Non Rendu ou Triche : aucun trait
  let glisse = false;
  let indexAuDepart = null;
  let minuterie = null;

  const traits = niveaux.map(() => h('span', { class: 'hz-scale-bar', 'aria-hidden': 'true' }, h('i')));
  const element = h('div', {
    class: 'hz-scale-bars', role: 'slider', tabindex: '0',
    'aria-label': libelle, 'aria-valuemin': '0', 'aria-valuemax': String(max),
  }, traits);

  function afficher(i = index) {
    const note = i !== null && (!hors || glisse);
    traits.forEach((t, k) => t.classList.toggle('is-on', note && k <= i));
    element.classList.toggle('est-hors', hors && !glisse);
    if (note) {
      element.setAttribute('aria-valuenow', String(i));
      element.setAttribute('aria-valuetext', niveaux[i].libelle);
    } else {
      element.removeAttribute('aria-valuenow');
      element.setAttribute('aria-valuetext', hors ? 'hors échelle' : 'à noter');
    }
  }
  const viser = (i) => traits.forEach((t, k) => t.classList.toggle('is-hover', i !== null && k <= i));

  const indexSous = (clientX) => {
    const r = element.getBoundingClientRect();
    return Math.min(max, Math.max(0, Math.floor(((clientX - r.left) / r.width) * niveaux.length)));
  };

  // --- Souris / stylet --------------------------------------------------------
  let dernierX = 0; // au relâchement, certains navigateurs tactiles donnent (0, 0) : on garde la dernière position
  function apercu(ev) {
    dernierX = ev.clientX;
    const i = indexSous(ev.clientX);
    if (glisse) afficher(i); else viser(i);
    surApercu(niveaux[i], glisse);
  }
  element.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    element.focus({ preventScroll: true });
    element.setPointerCapture(ev.pointerId);
    glisse = true;
    indexAuDepart = hors ? null : index;
    viser(null);
    apercu(ev);
  });
  element.addEventListener('pointermove', apercu);
  element.addEventListener('pointerleave', () => {
    if (glisse) return;
    viser(null);
    if (!minuterie) surApercu(null, false);
  });
  const finir = (ev, annule) => {
    if (!glisse) return;
    glisse = false;
    surApercu(null, true);
    const i = annule ? indexAuDepart : indexSous(dernierX);
    if (annule) { afficher(); return; }
    const change = i !== indexAuDepart || hors;
    if (change) {
      index = i;
      hors = false;
    }
    afficher();
    if (change) surChoix(niveaux[i].code);
  };
  element.addEventListener('pointerup', (ev) => finir(ev, false));
  element.addEventListener('pointercancel', (ev) => finir(ev, true));

  // --- Clavier -----------------------------------------------------------------
  function choisirAuClavier(i) {
    index = i;
    hors = false;
    afficher();
    surApercu(niveaux[i], true);
    clearTimeout(minuterie);
    minuterie = setTimeout(valider, PAUSE_CLAVIER);
  }
  function valider() {
    const { code } = niveaux[index]; // figé avant que l'aperçu ne rafraîchisse l'affichage
    clearTimeout(minuterie);
    minuterie = null;
    surApercu(null, true);
    surChoix(code);
  }
  element.addEventListener('keydown', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const depart = index === null || hors ? index ?? Math.floor(max / 2) : null; // « à noter » : on part du milieu
    let i = null;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') i = depart ?? Math.min(max, index + 1);
    else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') i = depart ?? Math.max(0, index - 1);
    else if (ev.key === 'Home') i = 0;
    else if (ev.key === 'End') i = max;
    else if (ev.key !== 'Delete' && ev.key !== 'Backspace') return;
    ev.preventDefault();
    ev.stopPropagation(); // les flèches ne remontent pas aux autres raccourcis
    if (i !== null) { choisirAuClavier(i); return; }
    clearTimeout(minuterie);
    minuterie = null;
    surApercu(null, true);
    surChoix(null);
  });
  element.addEventListener('blur', () => { if (minuterie) valider(); }); // on quitte le critère : enregistrer tout de suite

  afficher();

  return {
    element,
    /** Met à jour l'affichage depuis l'extérieur (note enregistrée, chargée, effacée). */
    definir(code, estHors = false) {
      if (glisse || minuterie) return; // ne pas contrarier un geste en cours
      const i = niveaux.findIndex((n) => n.code === code);
      index = i >= 0 ? i : null;
      hors = estHors;
      afficher();
    },
  };
}
