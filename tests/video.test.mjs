// Lancer : node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireImages, PasUnMp4 } from '../js/mp4.js';
import { reperesExacts, reperesFixes, timecode } from '../js/temps-video.js';

// --- Petit fabricant de MP4 (en-têtes seulement) ----------------------------
const u32 = (...n) => Buffer.concat(n.map((x) => { const b = Buffer.alloc(4); b.writeInt32BE(x | 0); return b; }));
const boite = (type, ...contenu) => { const c = Buffer.concat(contenu); return Buffer.concat([u32(c.length + 8), Buffer.from(type), c]); };
const hdlr = (type) => boite('hdlr', u32(0, 0), Buffer.from(type), u32(0, 0, 0));
const piste = ({ type = 'vide', ech, stts, ctts, elst }) => boite('trak',
  ...(elst ? [boite('edts', boite('elst', u32(0, elst.length), ...elst.map(([d, m]) => u32(d, m, 65536))))] : []),
  boite('mdia', boite('mdhd', u32(0, 0, 0, ech, 0, 0)), hdlr(type),
    boite('minf', boite('stbl', boite('stts', u32(0, stts.length), ...stts.map((x) => u32(...x))),
      ...(ctts ? [boite('ctts', u32(0, ctts.length), ...ctts.map((x) => u32(...x)))] : [])))));
const moov = (...pistes) => boite('moov', boite('mvhd', u32(0, 0, 0, 1000, 0)), ...pistes);
const ftyp = boite('ftyp', Buffer.from('isom'), u32(0));
const mdat = boite('mdat', Buffer.alloc(5000));
const lire = (b) => lireImages(async (de, a) => new Uint8Array(b.subarray(de, a + 1)), b.length);
const proche = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

test('cadence du fichier : 24, 25, 30 et 29,97 i/s, en-têtes au début ou à la fin', async () => {
  for (const [ech, d, attendu] of [[24, 1, 24], [12800, 512, 25], [15360, 512, 30], [30000, 1001, 29.97]]) {
    const m = moov(piste({ ech, stts: [[100, d]] }));
    for (const b of [Buffer.concat([ftyp, m, mdat]), Buffer.concat([ftyp, mdat, m])]) {
      const r = await lire(b);
      assert.equal(r.cadence, attendu);
      assert.equal(r.temps.length, 100);
      proche(r.temps[99], (99 * d) / ech);
    }
  }
});

test('la piste son ne compte pas', async () => {
  const r = await lire(Buffer.concat([ftyp, moov(piste({ type: 'soun', ech: 48000, stts: [[500, 1024]] }), piste({ ech: 24, stts: [[48, 1]] }))]));
  assert.equal(r.cadence, 24);
  assert.equal(r.temps.length, 48);
});

test('images B : remises dans l’ordre d’affichage, décalage du montage retiré', async () => {
  // Ordre du fichier I P B B : affichage 0, 3, 1, 2, décalé d’une image.
  const r = await lire(Buffer.concat([ftyp, moov(piste({ ech: 24, stts: [[4, 1]], ctts: [[1, 1], [1, 3], [2, 0]], elst: [[167, 1]] }))]));
  r.temps.forEach((t, i) => proche(t, i / 24));
  assert.equal(r.temps.length, 4);
});

test('cadence variable : chaque image garde son instant exact', async () => {
  const r = await lire(Buffer.concat([ftyp, moov(piste({ ech: 1000, stts: [[3, 40], [1, 120], [3, 40]] }))]));
  const x = reperesExacts(r.temps, r.cadence);
  proche(r.temps[4], 0.24);
  assert.equal(x.imageA(0.2), 3); // l’image 3 dure 120 ms
  for (let k = 0; k < x.images; k += 1) assert.equal(x.imageA(x.milieu(k)), k);
});

test('faux MP4 : refusé ; MP4 sans en-têtes exploitables : cadence de l’exercice', async () => {
  await assert.rejects(lire(Buffer.from('fichier de test')), PasUnMp4);
  await assert.rejects(lire(Buffer.from('ceci est un fichier texte assez long pour un en-tête')), PasUnMp4);
  await assert.rejects(lire(Buffer.alloc(0)), PasUnMp4);
  assert.equal(await lire(Buffer.concat([ftyp, mdat])), null);
  assert.equal(await lire(Buffer.concat([ftyp, moov(piste({ ech: 24, stts: [] }))])), null); // MP4 fragmenté
});

test('aller à une image puis relire le temps redonne la même image', () => {
  for (const c of [23.976, 24, 25, 29.97, 30, 60]) {
    const x = reperesFixes(20, c);
    for (let k = 0; k < x.images; k += 1) {
      assert.equal(x.imageA(x.milieu(k)), k);
      assert.equal(x.imageA(k / c), k); // instant de début, arrondi compris
      assert.equal(x.imageA(Math.floor((k / c) * 1e6) / 1e6), k);
    }
    assert.equal(x.imageA(-1), 0);
    assert.equal(x.imageA(999), x.derniere);
  }
});

test('timecode', () => {
  assert.equal(timecode(0, 24), '00:00:00:00');
  assert.equal(timecode(156, 24), '00:00:06:12');
  assert.equal(timecode(156, 30), '00:00:05:06');
  assert.equal(timecode(30, 29.97), '00:00:01:00');
  assert.equal(timecode(24 * 3661, 24), '01:01:01:00');
});
