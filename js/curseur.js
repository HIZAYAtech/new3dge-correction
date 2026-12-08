// Curseur de notation à crans (Trop insuffisant → Excellent).
//
// Composant maison plutôt que <input type="range"> : un curseur natif a toujours une
// valeur, alors qu'ici « non noté » doit être un état distinct (piste grisée, sans
// poignée) et le premier clic doit pouvoir choisir n'importe quel cran.
//
// - Souris / stylet : on glisse, le niveau est annoncé pendant le déplacement
//   (surApercu) et enregistré au relâchement seulement (surChoix).
// - Clavier (curseur sélectionné) : ← → changent de cran (enregistré après une courte
//   pause), Début / Fin, Suppr ou Retour arrière pour effacer.

import { h } from './dom.js';

const PAUSE_CLAVIER = 450;

/**
 * @param niveaux    [{ code, libelle, description }] de gauche à droite
 * @param valeur     code du niveau choisi, ou null
 * @param neutralise vrai si la note est hors curseur (Non Rendu, Triche) : curseur grisé
 * @param surApercu  (niveau | null) pendant le déplacement ; null à la fin
 * @param surChoix   (code | null) au relâchement / après la pause clavier
 */
export function creerCurseur({ niveaux, valeur = null, neutralise = false, libelle, surApercu, surChoix }) {
  const max = niveaux.length - 1;
  let index = indexDe(valeur);
  let horsCurseur = neutralise;
  let glisse = false;
  let indexAuDepart = null;
  let minuterie = null;

  function indexDe(code) {
    const i = niveaux.findIndex((n) => n.code === code);
    return i >= 0 ? i : null;
  }

  const poignee = h('span', { class: 'curseur-poignee' });
  const remplissage = h('span', { class: 'curseur-remplissage' });
  const crans = niveaux.map((n, i) => h('span', { class: 'curseur-cran', style: `left:${(i / max) * 100}%` }));
  const piste = h('span', { class: 'curseur-piste' }, remplissage, crans, poignee);
  const element = h('div', {
    class: 'curseur', role: 'slider', tabindex: '0',
    'aria-label': libelle, 'aria-valuemin': '0', 'aria-valuemax': String(max),
  }, piste);

  function afficher(i = index) {
    const note = i !== null && !horsCurseur;
    element.classList.toggle('non-note', i === null && !horsCurseur);
    element.classList.toggle('neutralise', horsCurseur && !glisse);
    const pct = note || glisse ? ((i ?? 0) / max) * 100 : 0;
    poignee.style.left = `${pct}%`;
    remplissage.style.width = `${pct}%`;
    if (i === null || (horsCurseur && !glisse)) {
      element.removeAttribute('aria-valuenow');
      element.setAttribute('aria-valuetext', horsCurseur ? 'hors curseur' : 'non noté');
    } else {
      element.setAttribute('aria-valuenow', String(i));
      element.setAttribute('aria-valuetext', niveaux[i].libelle);
    }
  }

  const indexSous = (clientX) => {
    const r = piste.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    return Math.round(ratio * max);
  };

  // --- Souris / stylet --------------------------------------------------------
  element.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    element.focus({ preventScroll: true });
    element.setPointerCapture(ev.pointerId);
    glisse = true;
    indexAuDepart = horsCurseur ? null : index;
    element.classList.add('glisse');
    const i = indexSous(ev.clientX);
    afficher(i);
    surApercu?.(niveaux[i]);
  });
  element.addEventListener('pointermove', (ev) => {
    if (!glisse) return;
    const i = indexSous(ev.clientX);
    afficher(i);
    surApercu?.(niveaux[i]);
  });
  const finir = (ev, annule) => {
    if (!glisse) return;
    glisse = false;
    element.classList.remove('glisse');
    surApercu?.(null);
    const i = annule ? indexAuDepart : indexSous(ev.clientX); // calculé avant l'aperçu
    if (annule) { afficher(); return; }
    if (i !== indexAuDepart || horsCurseur) {
      index = i;
      horsCurseur = false;
      afficher();
      surChoix(niveaux[i].code);
    } else {
      afficher();
    }
  };
  element.addEventListener('pointerup', (ev) => finir(ev, false));
  element.addEventListener('pointercancel', (ev) => finir(ev, true));

  // --- Clavier -----------------------------------------------------------------
  function choisirAuClavier(i) {
    index = i;
    horsCurseur = false;
    afficher();
    surApercu?.(niveaux[i]);
    clearTimeout(minuterie);
    minuterie = setTimeout(() => {
      const code = niveaux[index].code; // figé avant que l'aperçu ne rafraîchisse l'affichage
      minuterie = null;
      surApercu?.(null);
      surChoix(code);
    }, PAUSE_CLAVIER);
  }
  element.addEventListener('keydown', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    const depart = index ?? Math.floor(max / 2); // depuis « non noté » : on part du milieu
    let i = null;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') i = index === null || horsCurseur ? depart : Math.min(max, index + 1);
    else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') i = index === null || horsCurseur ? depart : Math.max(0, index - 1);
    else if (ev.key === 'Home') i = 0;
    else if (ev.key === 'End') i = max;
    else if (ev.key === 'Delete' || ev.key === 'Backspace') {
      ev.preventDefault();
      ev.stopPropagation();
      clearTimeout(minuterie);
      minuterie = null;
      surApercu?.(null);
      surChoix(null);
      return;
    } else return;
    ev.preventDefault();
    ev.stopPropagation(); // les flèches ne remontent pas aux autres raccourcis
    choisirAuClavier(i);
  });
  element.addEventListener('blur', () => {
    if (minuterie) { // on quitte le curseur : enregistrer tout de suite
      const code = niveaux[index].code;
      clearTimeout(minuterie);
      minuterie = null;
      surApercu?.(null);
      surChoix(code);
    }
  });

  afficher();

  return {
    element,
    /** Met à jour l'affichage depuis l'extérieur (note enregistrée, chargée, effacée). */
    definir(code, estHorsCurseur = false) {
      if (glisse || minuterie) return; // ne pas contrarier un geste en cours
      index = indexDe(code);
      horsCurseur = estHorsCurseur;
      afficher();
    },
  };
}
