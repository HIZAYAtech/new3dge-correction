import { h } from './dom.js';

/** Compteur « x/y » avec barre (colonne Correction). */
export function progression(fait, total, titre) {
  const pct = total ? Math.round((fait / total) * 100) : 0;
  return [
    h('span', { class: 'compte', title: titre }, `${fait}/${total}`),
    h('span', { class: `progression${fait === total && total ? ' complete' : ''}`, role: 'img', 'aria-label': `${pct} %` },
      h('span', { style: `width:${pct}%` })),
  ];
}
