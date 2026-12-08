import test from 'node:test';
import assert from 'node:assert/strict';
import { nomProf, peutNoter, exerciceParDefaut, groupesExercices } from '../js/droits.js';

const exos = ['a', 'b', 'c'].map((id) => ({ id, nom: id.toUpperCase() }));
const prof = (exercices, role = 'prof') => ({ role, exercices });
const ids = (groupes) => groupes.map((g) => [g.titre, g.exercices.map((e) => e.id).join('')]);

test('nom affiché', () => {
  assert.equal(nomProf({ prenom: 'Ada', nom: 'Byron' }), 'Ada Byron');
  assert.equal(nomProf({ prenom: '', nom: 'Byron' }), 'Byron');
  assert.equal(nomProf(null), 'Prof inconnu');
});

test('un prof ne note que ses exercices, le superviseur partout', () => {
  assert.equal(peutNoter(prof(['b']), exos[1]), true);
  assert.equal(peutNoter(prof(['b']), exos[0]), false);
  assert.equal(peutNoter(prof([]), exos[0]), false);
  assert.equal(peutNoter(prof([], 'superviseur'), exos[0]), true);
});

test('exercice ouvert par défaut', () => {
  assert.equal(exerciceParDefaut(exos, prof(['c', 'b'])).id, 'b', 'premier assigné, dans l’ordre du menu');
  assert.equal(exerciceParDefaut(exos, prof(['b', 'c']), { dernier: 'c' }).id, 'c', 'dernier choisi, assigné');
  assert.equal(exerciceParDefaut(exos, prof(['b']), { dernier: 'a' }).id, 'b', 'dernier choisi, non assigné');
  assert.equal(exerciceParDefaut(exos, prof(['b']), { onglet: 'a', dernier: 'b' }).id, 'a', 'choix de l’onglet');
  assert.equal(exerciceParDefaut(exos, prof([]), { dernier: 'c' }).id, 'c');
  assert.equal(exerciceParDefaut(exos, prof(['disparu']), { onglet: 'x' }).id, 'a');
  assert.equal(exerciceParDefaut([], prof([])), null);
});

test('menu : mes exercices d’abord', () => {
  assert.deepEqual(ids(groupesExercices(exos, prof(['b']))), [['Mes exercices', 'b'], ['Autres exercices (lecture seule)', 'ac']]);
  assert.deepEqual(ids(groupesExercices(exos, prof([]))), [['Autres exercices (lecture seule)', 'abc']]);
  assert.deepEqual(ids(groupesExercices(exos, prof(['a', 'b', 'c']))), [['Mes exercices', 'abc']]);
  assert.deepEqual(ids(groupesExercices(exos, prof([], 'superviseur'))), [[null, 'abc']]);
  assert.deepEqual(ids(groupesExercices(exos, prof(['b'], 'superviseur'))), [['Mes exercices', 'b'], ['Autres exercices', 'ac']]);
});
