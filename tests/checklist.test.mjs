// Lancer : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluer, analyserNom, normaliser, attendusPour } from '../js/checklist.js';

const DUPONT = { nom: 'DUPONT', prenom: 'Marie' };
const chara = { ...DUPONT, departement: 'chara' };
const enviro = { ...DUPONT, departement: 'enviro' };
const sansDept = { ...DUPONT, departement: null };

/** Construit un arbre Drive à partir de chemins « DOSSIER/SOUS/fichier.ext ». */
function arbre(chemins) {
  const racine = { chemin: '', fichiers: [], dossiers: [] };
  chemins.forEach((p, i) => {
    const parts = p.split('/');
    const name = parts.pop();
    let noeud = racine;
    for (const d of parts) {
      const chemin = noeud.chemin ? `${noeud.chemin}/${d}` : d;
      let enfant = noeud.dossiers.find((x) => x.chemin === chemin);
      if (!enfant) noeud.dossiers.push((enfant = { chemin, fichiers: [], dossiers: [] }));
      noeud = enfant;
    }
    noeud.fichiers.push({ id: `f${i}`, name, chemin: noeud.chemin });
  });
  return racine;
}

const item = (res, id) => res.items.find((i) => i.id === id);
const fichier = (res, name) => res.fichiers.find((f) => f.name === name);
const types = (f) => f.alertes.map((a) => a.type).sort();

// Livraison complète et parfaitement nommée.
const P = 'DUPONT_Marie_';
const COMMUN = [
  `CHARA/ASSET/${P}CHAUSSURES_34Avant.jpg`, `CHARA/ASSET/${P}CHAUSSURES_34Arriere.jpg`,
  `CHARA/MAIN/${P}MAIN_Paume.jpg`, `CHARA/MAIN/${P}MAIN_Dos.jpg`, `CHARA/MAIN/${P}MAIN_34.jpg`,
  `ENVIRO/ASSET/module_toit.png`,
  `DELIVERY/${P}SH030_LAYOUT.mp4`, `DELIVERY/${P}SH030_Brut.mp4`, `DELIVERY/${P}SH030_FINAL_Comp.mp4`,
  `FX/${P}MUR_V01.jpg`, `FX/${P}MUR_V02.jpg`, `FX/${P}MUR_V03.jpg`, `FX/${P}TENTE_Flipbook.mp4`,
  ...['VESTE', 'CHAUSSURES', 'MAIN', 'SH030', 'MUR'].flatMap((e) => [
    `CHARA/ASSET/${P}${e}_LayerManager.png`, `CHARA/ASSET/${P}${e}_AssetTracking.png`,
  ]),
];
const CHARA_SEUL = [
  `CHARA/ASSET/${P}VESTE_34Avant.jpg`, `CHARA/ASSET/${P}VESTE_34Arriere.jpg`,
  `CHARA/MAIN/${P}VISAGE_Face.jpg`, `CHARA/MAIN/${P}VISAGE_Profil.jpg`, `CHARA/MAIN/${P}VISAGE_34.jpg`,
  `CHARA/GROOM/${P}GROOM_Shot.jpg`, `CHARA/GROOM/${P}GROOM_Guides.png`,
  ...['Face', 'Gauche', 'Droite', 'Dos', '34Avant', '34Arriere'].map((v) => `CHARA/GROOM/${P}GROOM_${v}.jpg`),
  `CHARA/GROOM/${P}VISAGE_LayerManager.png`, `CHARA/GROOM/${P}VISAGE_AssetTracking.png`,
  `CHARA/GROOM/${P}GROOM_LayerManager.png`, `CHARA/GROOM/${P}GROOM_AssetTracking.png`,
];
const ENVIRO_SEUL = [
  `CHARA/ASSET/${P}VESTE_34Avant.jpg`, `CHARA/ASSET/${P}MANCHE_34Arriere.jpg`,
  ...['First', 'Mid', 'Last'].flatMap((f) =>
    ['Beauty', 'Gloss', 'Normal', 'Diffuse'].map((p) => `ENVIRO/MAIN/${P}SH030_${f}_${p}.jpg`)),
];

test('totaux par département (dont captures)', () => {
  assert.equal(attendusPour('chara').length, 26 + 7);
  assert.equal(attendusPour('enviro').length, 27 + 5);
  assert.equal(attendusPour(null).length, 13 + 5);
  assert.equal(attendusPour('autre').length, 13 + 5);
});

test('livraison chara complète : tout coché, aucune anomalie', () => {
  const res = evaluer(arbre([...COMMUN, ...CHARA_SEUL]), chara);
  assert.equal(res.presents, res.total);
  assert.equal(res.total, 33);
  assert.equal(res.anomalies, 0, JSON.stringify(res.fichiers.filter((f) => f.alertes.length), null, 1));
});

test('livraison enviro complète : tout coché, aucune anomalie', () => {
  const res = evaluer(arbre([...COMMUN, ...ENVIRO_SEUL]), enviro);
  assert.equal(res.presents, res.total);
  assert.equal(res.total, 32);
  assert.equal(res.anomalies, 0);
});

test('dossier vide : rien de coché, pas de plantage', () => {
  const res = evaluer(arbre([]), chara);
  assert.equal(res.presents, 0);
  assert.equal(res.fichiers.length, 0);
});

test('exemples du message aux élèves (chara)', () => {
  const noms = {
    'DUPONT_Marie_VESTE_34Avant.jpg': 'veste-34avant',
    'DUPONT_Marie_MAIN_Paume.jpg': 'main-paume',
    'DUPONT_Marie_VISAGE_Profil.jpg': 'visage-profil',
    'DUPONT_Marie_GROOM_Face.jpg': 'groom-face',
    'DUPONT_Marie_GROOM_Guides.png': 'groom-guides',
    'DUPONT_Marie_SH030_LAYOUT.mp4': 'delivery-layout',
    'DUPONT_Marie_SH030_Brut.mp4': 'delivery-brut',
    'DUPONT_Marie_SH030_FINAL_Comp.mp4': 'delivery-final',
    'DUPONT_Marie_MUR_V01.jpg': 'mur-v1',
    'DUPONT_Marie_TENTE_Flipbook.mp4': 'tente-flipbook',
    'DUPONT_Marie_SH030_LayerManager.png': 'captures-sh030',
  };
  for (const [nom, id] of Object.entries(noms)) {
    const a = analyserNom(nom, chara);
    assert.ok(a.prefixeOk, nom);
    assert.ok(a.correspondances.some((c) => c.regle.id === id), `${nom} → ${id}`);
  }
  assert.ok(analyserNom('DUPONT_Marie_SH030_First_Beauty.jpg', enviro)
    .correspondances.some((c) => c.regle.id === 'sh030-first-beauty'));
});

test('tolérances : casse, accents, tirets, CHAUSSURE, MANCHE, GROOM_Rendu, MUR_V1', () => {
  const res = evaluer(arbre([
    'CHARA/ASSET/dupont_marie_chaussure_3-4arrière.PNG',
    'CHARA/MAIN/DUPONT_Marie_MAIN_3-4.JPG',
    'CHARA/GROOM/DUPONT_Marie_GROOM_Rendu_v2.jpg',
    'FX/DUPONT_Marie_MUR_V1.jpg',
  ]), chara);
  for (const id of ['chaussures-34arriere', 'main-34', 'groom-shot', 'mur-v1']) assert.ok(item(res, id).present, id);
  // Casse non conforme au modèle : reconnu mais préfixe signalé.
  assert.deepEqual(types(fichier(res, 'dupont_marie_chaussure_3-4arrière.PNG')), ['prefixe']);
  assert.deepEqual(types(fichier(res, 'DUPONT_Marie_MAIN_3-4.JPG')), []);

  const resE = evaluer(arbre(['CHARA/ASSET/DUPONT_Marie_MANCHE_34Avant.jpg']), enviro);
  assert.ok(item(resE, 'manche-34avant').present);
});

test('mauvais dossier : compte comme présent, avec avertissement', () => {
  const res = evaluer(arbre(['FX/DUPONT_Marie_MAIN_Paume.jpg']), chara);
  assert.ok(item(res, 'main-paume').present);
  const f = fichier(res, 'DUPONT_Marie_MAIN_Paume.jpg');
  assert.deepEqual(types(f), ['dossier']);
  assert.match(f.alertes[0].message, /attendu dans CHARA\/MAIN/);
});

test('sous-dossier créé par l\'élève dans le bon dossier : pas d\'avertissement', () => {
  const res = evaluer(arbre(['CHARA/MAIN/v2/DUPONT_Marie_MAIN_Dos.jpg']), chara);
  assert.ok(item(res, 'main-dos').present);
  assert.equal(res.anomalies, 0);
});

test('préfixe absent, inversé ou d\'un autre élève : reconnu et signalé', () => {
  const res = evaluer(arbre([
    'CHARA/MAIN/MAIN_Dos.jpg',
    'CHARA/MAIN/Marie_DUPONT_MAIN_Paume.jpg',
    'CHARA/MAIN/DURAND_Paul_MAIN_34.jpg',
  ]), chara);
  for (const id of ['main-dos', 'main-paume', 'main-34']) assert.ok(item(res, id).present, id);
  assert.equal(res.anomalies, 3);
  for (const f of res.fichiers) assert.deepEqual(types(f), ['prefixe'], f.name);
});

test('nom non reconnu : listé comme anomalie, rien coché', () => {
  const res = evaluer(arbre(['DELIVERY/render_final_v3.jpg']), chara);
  assert.equal(res.presents, 0);
  assert.deepEqual(types(fichier(res, 'render_final_v3.jpg')), ['non-reconnu']);
});

test('ENVIRO/ASSET : n\'importe quel nom compte, sans alerte de nommage', () => {
  const res = evaluer(arbre(['ENVIRO/ASSET/Module Toit 02.png']), chara);
  assert.ok(item(res, 'enviro-assets').present);
  assert.equal(res.anomalies, 0);
});

test('.mov et .exr : comptés mais signalés', () => {
  const res = evaluer(arbre(['DELIVERY/DUPONT_Marie_SH030_Brut.mov', 'FX/DUPONT_Marie_MUR_V02.exr']), chara);
  assert.ok(item(res, 'delivery-brut').present);
  assert.ok(item(res, 'mur-v2').present);
  assert.deepEqual(types(fichier(res, 'DUPONT_Marie_SH030_Brut.mov')), ['format']);
  assert.match(fichier(res, 'DUPONT_Marie_SH030_Brut.mov').alertes[0].message, /MP4/);
});

test('captures : validées seulement quand les deux sont là', () => {
  let res = evaluer(arbre(['CHARA/MAIN/DUPONT_Marie_MAIN_LayerManager.png']), chara);
  const cap = item(res, 'captures-main');
  assert.equal(cap.present, false);
  assert.equal(cap.parties.find((p) => p.cle === 'layermanager').fichiers.length, 1);
  assert.equal(cap.parties.find((p) => p.cle === 'assettracking').fichiers.length, 0);
  // Une capture ne coche pas l'élément lui-même.
  res = evaluer(arbre([
    'CHARA/MAIN/DUPONT_Marie_MAIN_Paume_LayerManager.png',
    'CHARA/MAIN/DUPONT_Marie_MAIN_Paume_Asset_Tracking.png',
  ]), chara);
  assert.ok(item(res, 'captures-main').present);
  assert.equal(item(res, 'main-paume').present, false);
});

test('élément d\'un autre département : signalé si le département est connu', () => {
  const res = evaluer(arbre(['ENVIRO/MAIN/DUPONT_Marie_SH030_First_Beauty.jpg']), chara);
  const f = fichier(res, 'DUPONT_Marie_SH030_First_Beauty.jpg');
  assert.equal(f.statut, 'hors-departement');
  assert.match(f.alertes[0].message, /seulement pour les enviros/);
});

test('département vide : seuls les communs comptent, le spécifique n\'est pas une anomalie', () => {
  const res = evaluer(arbre([...COMMUN, ...CHARA_SEUL]), sansDept);
  assert.equal(res.departement, null);
  assert.equal(res.total, 18);
  assert.equal(res.presents, 18);
  assert.equal(res.anomalies, 0);
  assert.equal(fichier(res, 'DUPONT_Marie_VISAGE_Face.jpg').statut, 'specifique');
});

test('seuls le nom et l\'extension comptent, pas le mimeType', () => {
  const a = arbre(['CHARA/MAIN/DUPONT_Marie_MAIN_Paume.jpg', 'FX/DUPONT_Marie_TENTE_Flipbook.mov']);
  for (const f of a.dossiers.flatMap((d) => [...d.fichiers, ...d.dossiers.flatMap((x) => x.fichiers)])) f.mimeType = 'text/plain';
  const res = evaluer(a, chara);
  assert.ok(item(res, 'main-paume').present);
  assert.ok(item(res, 'tente-flipbook').present);
  assert.deepEqual(types(fichier(res, 'DUPONT_Marie_TENTE_Flipbook.mov')), ['format']);
});

test('normaliser', () => {
  assert.equal(normaliser('Arrière_3-4 É'), 'arriere34e');
});

test('vueExercice : éléments du dossier filtrés par élément (Main / Visage), fichier mal rangé dans sa case, autres fichiers', async () => {
  const { vueExercice } = await import('../js/checklist.js');
  const res = evaluer(arbre([
    'CHARA/MAIN/DUPONT_Marie_MAIN_Paume.jpg',
    'FX/DUPONT_Marie_MAIN_Dos.jpg', // mal rangé : apparaît quand même dans « Main — dos »
    'CHARA/MAIN/DUPONT_Marie_MAIN_LayerManager.png',
    'CHARA/MAIN/DUPONT_Marie_VISAGE_Face.jpg', // élément de l'exercice Visage : ni dans Main, ni dans ses « autres »
    'CHARA/MAIN/brouillon.jpg',
    'CHARA/MAIN/DUPONT_Marie_SH030_First_Beauty.jpg', // élément d'un autre dossier
  ]), chara);
  const main = vueExercice(res, { dossiers: ['CHARA/MAIN'], elements: ['MAIN'] });
  assert.deepEqual(main.items.map((i) => i.id), ['main-paume', 'main-dos', 'main-34', 'captures-main']);
  assert.equal(main.presents, 2);
  assert.deepEqual(main.autres.map((f) => f.name).sort(), ['DUPONT_Marie_SH030_First_Beauty.jpg', 'brouillon.jpg']);
  assert.equal(main.anomalies, 3); // mal rangé, non reconnu, autre département
  const visage = vueExercice(res, { dossiers: ['CHARA/MAIN'], elements: ['VISAGE'] });
  assert.deepEqual(visage.items.map((i) => i.id), ['visage-face', 'visage-profil', 'visage-34', 'captures-visage']);
  assert.equal(visage.presents, 1);
  const tout = vueExercice(res, { dossiers: ['CHARA/MAIN'] });
  assert.equal(tout.total, 8);
  const horsDrive = vueExercice(res, { dossiers: [] });
  assert.equal(horsDrive.total + horsDrive.autres.length, 0);
  assert.equal(vueExercice(evaluer(arbre([]), enviro), { dossiers: ['CHARA/GROOM'] }).total, 0);
});

test('vueExercice : plusieurs dossiers', async () => {
  const { vueExercice } = await import('../js/checklist.js');
  const res = evaluer(arbre(['FX/DUPONT_Marie_MUR_V01.jpg', 'DELIVERY/DUPONT_Marie_SH030_LAYOUT.mp4']), chara);
  const vue = vueExercice(res, { dossiers: ['FX', 'DELIVERY'] });
  assert.equal(vue.presents, 2);
  assert.ok(vue.items.some((i) => i.id === 'mur-v1') && vue.items.some((i) => i.id === 'delivery-layout'));
});
