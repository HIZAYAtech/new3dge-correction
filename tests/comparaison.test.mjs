// Lancer : node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { propositionComparaison, avertissement } from '../js/choix-comparaison.js';

const eleve = { nom: 'DUPONT', prenom: 'Marie' };
const liste = (...chemins) => chemins.map((p) => {
  const parts = p.split('/');
  const name = parts.pop();
  return { id: name, name: `DUPONT_Marie_${name}`, chemin: parts.join('/') };
});
const propose = (fichiers, ouvert) => {
  const { avant, apres } = propositionComparaison(liste(...fichiers), eleve, ouvert);
  return [avant, apres];
};

test('Brut ↔ Comp d\'abord', () => {
  assert.deepEqual(propose(['DELIVERY/Brut.mp4', 'DELIVERY/FINAL_Comp.mp4', 'DELIVERY/LAYOUT.mp4']), ['Brut.mp4', 'FINAL_Comp.mp4']);
  assert.deepEqual(propose(['DELIVERY/v2/BRUT.mp4', 'DELIVERY/COMP.mp4']), ['BRUT.mp4', 'COMP.mp4']);
});

test('Layout ↔ rendu en second choix', () => {
  assert.deepEqual(propose(['DELIVERY/FINAL.mp4', 'DELIVERY/EDEN_PRVZ_V006.mp4']), ['EDEN_PRVZ_V006.mp4', 'FINAL.mp4']);
  assert.deepEqual(propose(['DELIVERY/EDEN_PreComp.mp4', 'DELIVERY/LAYOUT.mp4']), ['LAYOUT.mp4', 'EDEN_PreComp.mp4']);
});

test('rien d\'évident : pas de paire inventée', () => {
  assert.deepEqual(propose(['DELIVERY/LAYOUT_1.mp4', 'DELIVERY/LAYOUT_2.mp4', 'DELIVERY/FINAL.mp4']), [null, null]);
  assert.deepEqual(propose(['DELIVERY/Brut.mp4', 'DELIVERY/PreComp.mp4']), [null, null]); // PreComp n'est pas la comp
  assert.deepEqual(propose(['FX/Brut.mp4', 'FX/Comp.mp4']), [null, null]); // hors DELIVERY
  assert.deepEqual(propose([]), [null, null]);
});

test('images et captures de DELIVERY ignorées', () => {
  assert.deepEqual(propose(['DELIVERY/Brut.mp4', 'DELIVERY/Comp.mp4', 'DELIVERY/Comp_LayerManager.png', 'DELIVERY/Comp.jpg']), ['Brut.mp4', 'Comp.mp4']);
});

test('un fichier ouvert hors de la paire l\'emporte', () => {
  const f = ['DELIVERY/Brut.mp4', 'DELIVERY/Comp.mp4', 'DELIVERY/LAYOUT.mp4', 'FX/WALL.jpg'];
  assert.deepEqual(propose(f, 'WALL.jpg'), [null, 'WALL.jpg']);
  assert.deepEqual(propose(f, 'Brut.mp4'), ['Brut.mp4', 'Comp.mp4']);
});

test('le nom de l\'élève ne fausse pas la proposition', () => {
  const brutus = { nom: 'BRUTUS', prenom: 'Compay' };
  const f = [{ id: 'a', name: 'BRUTUS_Compay_LAYOUT.mp4', chemin: 'DELIVERY' }, { id: 'b', name: 'BRUTUS_Compay_FINAL.mp4', chemin: 'DELIVERY' }];
  assert.deepEqual(propositionComparaison(f, brutus), { avant: 'a', apres: 'b' });
});

test('avertissement : cadences ou durées différentes', () => {
  const v = (images, cadence) => ({ images, cadence });
  assert.equal(avertissement(v(240, 24), v(240, 24)), '');
  assert.equal(avertissement(v(240, 24), v(241, 24)), ''); // une image d'écart : rien
  assert.equal(avertissement(v(344, 30), v(465, 30)), 'durées différentes : 11,5 s et 15,5 s');
  assert.equal(avertissement(v(240, 24), v(250, 25)), 'cadences différentes : 24 et 25 i/s');
  assert.equal(avertissement(v(240, 24), v(240, 23.976)), 'cadences différentes : 24 et 23,976 i/s');
});
