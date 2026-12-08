import { h, vider } from './dom.js';
import { groupesExercices } from './droits.js';

/** Compteur « x/y » avec barre (colonne Correction). */
export function progression(fait, total, titre) {
  const pct = total ? Math.round((fait / total) * 100) : 0;
  return [
    h('span', { class: 'compte', title: titre }, `${fait}/${total}`),
    h('span', { class: `progression${fait === total && total ? ' complete' : ''}`, role: 'img', 'aria-label': `${pct} %` },
      h('span', { style: `width:${pct}%` })),
  ];
}

/** Menu des exercices (Promo, Élève) : ceux du prof d'abord. */
export function remplirMenuExercices(menu, { exercices, prof, choisi, libelle }) {
  vider(menu, groupesExercices(exercices, prof).flatMap((g) => {
    const options = g.exercices.map((x) => h('option', { value: x.id, selected: x.id === choisi?.id }, libelle(x)));
    return g.titre ? h('optgroup', { label: g.titre }, options) : options;
  }));
}
