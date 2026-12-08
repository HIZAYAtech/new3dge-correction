// Lancer : node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nomSuivant, deplacer, empilement } from '../js/ordre-calques.js';

test('nom du prochain calque', () => {
  assert.equal(nomSuivant([]), 'Calque 1');
  assert.equal(nomSuivant(['Calque 1', 'Lumière']), 'Calque 2');
  assert.equal(nomSuivant(['Calque 4', 'Calque 2']), 'Calque 5');
  assert.equal(nomSuivant(['Calque 10', 'Calque 9']), 'Calque 11');
});

test('réordonner', () => {
  const l = ['a', 'b', 'c'].map((id) => ({ id }));
  const ids = (x) => x.map((c) => c.id).join('');
  assert.equal(ids(deplacer(l, 'c', 0)), 'cab');
  assert.equal(ids(deplacer(l, 'a', 2)), 'bca');
  assert.equal(ids(deplacer(l, 'b', 1)), 'abc');
  assert.equal(ids(deplacer(l, 'a', 99)), 'bca');
  assert.equal(ids(deplacer(l, 'zzz', 0)), 'abc');
});

test('empilement : les miens au-dessus, chaque prof dans son ordre', () => {
  const c = (id, profId, ordre) => ({ id, profId, profNom: profId, ordre });
  const l = [c('m1', 'moi', 1), c('z2', 'zoe', 2), c('m0', 'moi', 0), c('a5', 'ana', 5), c('z1', 'zoe', 1)];
  assert.deepEqual(empilement(l, 'moi').map((x) => x.id), ['a5', 'z1', 'z2', 'm0', 'm1']);
});
