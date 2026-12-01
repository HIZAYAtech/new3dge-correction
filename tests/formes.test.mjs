// Lancer : node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  versRelatif, simplifier, rectangle, pointeFleche, tropPetit, valider,
  contenuTrait, contenuFleche, contenuRect, contenuTexte, cheminTrait, COULEURS,
} from '../js/formes.js';

const ROUGE = COULEURS[0].hex;

test('versRelatif : même point de l\'image, quel que soit le zoom ou le déplacement', () => {
  // Le même point de l'image (40 %, 25 %) vu à deux zooms et positions différents.
  const zoom1 = { left: 100, top: 50, width: 1000, height: 500 };
  const zoom4 = { left: -800, top: -300, width: 4000, height: 2000 };
  assert.deepEqual(versRelatif(500, 175, zoom1), [0.4, 0.25]);
  assert.deepEqual(versRelatif(800, 200, zoom4), [0.4, 0.25]);
});

test('versRelatif : borné à l\'image', () => {
  assert.deepEqual(versRelatif(-50, 9999, { left: 0, top: 0, width: 100, height: 100 }), [0, 1]);
});

test('simplifier : une ligne droite se réduit à ses extrémités, une courbe garde sa forme', () => {
  const droite = Array.from({ length: 50 }, (_, i) => [i / 100, i / 100]);
  assert.deepEqual(simplifier(droite), [[0, 0], [0.49, 0.49]]);
  const coin = [[0, 0], [0.25, 0], [0.5, 0], [0.5, 0.25], [0.5, 0.5]];
  assert.deepEqual(simplifier(coin), [[0, 0], [0.5, 0], [0.5, 0.5]]);
});

test('rectangle : normalisé quel que soit le sens du tracé', () => {
  assert.deepEqual(rectangle([0.6, 0.7], [0.2, 0.3]), { x: 0.2, y: 0.3, l: 0.4, h: 0.4 });
});

test('pointeFleche : la pointe est au point d\'arrivée, les côtés en retrait', () => {
  const [pointe, g, d] = pointeFleche([0, 0.5], [1, 0.5], 1000, 500);
  assert.deepEqual(pointe, [1000, 250]);
  assert.ok(g[0] < 1000 && d[0] < 1000);
  assert.ok(Math.abs(g[1] - 250) === Math.abs(d[1] - 250));
});

test('pointeFleche : même taille de pointe en portrait et en paysage (référence = plus grand côté)', () => {
  const paysage = pointeFleche([0.1, 0.5], [0.9, 0.5], 2000, 1000);
  const portrait = pointeFleche([0.5, 0.1], [0.5, 0.9], 1000, 2000);
  const taille = ([p, g]) => Math.hypot(p[0] - g[0], p[1] - g[1]);
  assert.ok(Math.abs(taille(paysage) - taille(portrait)) < 1e-9);
});

test('tropPetit : un simple clic ne crée pas de forme', () => {
  assert.ok(tropPetit([0.5, 0.5], [0.501, 0.5]));
  assert.ok(!tropPetit([0.5, 0.5], [0.6, 0.5]));
});

test('valider : contenus construits valides', () => {
  assert.ok(valider(contenuTrait([[0.1, 0.1], [0.2, 0.2]], ROUGE)));
  assert.ok(valider(contenuFleche([0.1, 0.1], [0.2, 0.2], ROUGE)));
  assert.ok(valider(contenuRect([0.1, 0.1], [0.3, 0.4], ROUGE)));
  assert.ok(valider(contenuTexte([0.5, 0.5], '  Ombre trop dure ', ROUGE)));
  assert.equal(contenuTexte([0.5, 0.5], '  Ombre ', ROUGE).texte, 'Ombre');
});

test('valider : contenus invalides rejetés', () => {
  assert.ok(!valider(null));
  assert.ok(!valider({ v: 1, type: 'cercle', couleur: ROUGE }));
  assert.ok(!valider(contenuTrait([[0.1, 0.1]], ROUGE)));
  assert.ok(!valider(contenuTrait([[0.1, 1.5], [0.2, 0.2]], ROUGE)));
  assert.ok(!valider(contenuTexte([0.5, 0.5], '   ', ROUGE)));
  assert.ok(!valider(contenuTexte([0.5, 0.5], 'x'.repeat(501), ROUGE)));
  assert.ok(!valider({ ...contenuFleche([0, 0], [1, 1], ROUGE), couleur: 'red' }));
  assert.ok(!valider({ ...contenuRect([0, 0], [1, 1], ROUGE), x: 0.5 }));
});

test('cheminTrait : en pixels de l\'image', () => {
  assert.equal(cheminTrait([[0, 0], [0.5, 1]], 200, 100), 'M0.0 0.0 L100.0 100.0');
});
