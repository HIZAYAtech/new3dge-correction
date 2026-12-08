import { h, vider } from './dom.js';
import { groupesExercices } from './droits.js';

/** Menu des exercices (Élève) : ceux du prof d'abord. */
export function remplirMenuExercices(menu, { exercices, prof, choisi, libelle }) {
  vider(menu, groupesExercices(exercices, prof).flatMap((g) => {
    const options = g.exercices.map((x) => h('option', { value: x.id, selected: x.id === choisi?.id }, libelle(x)));
    return g.titre ? h('optgroup', { label: g.titre }, options) : options;
  }));
}
