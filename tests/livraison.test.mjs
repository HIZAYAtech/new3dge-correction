// Lancer : node --test tests/*.test.mjs
// Noms de fichiers réellement livrés ; seuls les noms des élèves sont remplacés.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vueExercice, planche, categorie, estCapture, estMedia, sansPrefixe, statut } from '../js/livraison.js';

const eleve = { nom: 'DUPONT', prenom: 'Marie' };
const P = 'DUPONT_Marie_';

const ASSET = { dossiers: ['CHARA/ASSET'], elements: [] };
const MAIN = { dossiers: ['CHARA/MAIN'], elements: ['MAIN'] };
const VISAGE = { dossiers: ['CHARA/MAIN'], elements: ['VISAGE'] };
const LAYOUT = { dossiers: ['DELIVERY'], elements: ['LAYOUT'] };
const COMP = { dossiers: ['DELIVERY'], elements: ['COMP'] };
const ENVIRO_MAIN = { dossiers: ['ENVIRO/MAIN'], elements: [] };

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
const noms = (l) => l.map((f) => f.name).sort();
const cat = (chemin, dossier, qui = eleve) => {
  const parts = chemin.split('/');
  const name = parts.pop();
  return categorie({ name, chemin: parts.join('/') }, dossier, qui);
};

test('Main / Visage : noms réels', () => {
  for (const n of ['HAND_Back.png', 'HAND_Palm.png', 'HAND_34arriere.jpg', 'HAND_34.jpg', 'HAND_FRONT.jpg', 'MITTEN_34avant.jpg',
    'MAIN_34Dos.jpg', 'MAIN_Paume.jpg', 'MAIN.jpg', 'HAND_Assettracking.png']) {
    assert.equal(cat(`CHARA/MAIN/${P}${n}`, 'CHARA/MAIN'), 'MAIN', n);
  }
  for (const n of ['LIKENESS_34.png', 'LIKENESS_Face.png', 'LIKENESS_Profile.png', 'VISAGE_34Avant.jpg', 'VISAGE_Face.jpg', 'VISAGE_Profil.jpg']) {
    assert.equal(cat(`CHARA/MAIN/${P}${n}`, 'CHARA/MAIN'), 'VISAGE', n);
  }
});

test('FACE est une vue, pas un visage', () => {
  assert.equal(cat(`CHARA/MAIN/PICTURES/${P}HAND_FACE.jpg`, 'CHARA/MAIN'), 'MAIN');
  assert.equal(cat(`CHARA/MAIN/PICTURES/${P}HAND_34Face.jpg`, 'CHARA/MAIN'), 'MAIN');
  assert.equal(cat(`CHARA/MAIN/${P}FACE_01.jpg`, 'CHARA/MAIN'), null); // seul : à trier
});

test('le dossier CHARA/MAIN lui-même ne classe pas tout en Main', () => {
  assert.equal(cat(`CHARA/MAIN/${P}34.jpg`, 'CHARA/MAIN'), null);
});

test('les sous-dossiers comptent, le nom du fichier l\'emporte, puis le sous-dossier le plus proche', () => {
  assert.equal(cat('CHARA/MAIN/HANDS/01.jpg', 'CHARA/MAIN'), 'MAIN');
  assert.equal(cat('CHARA/MAIN/HANDS/VISAGE_Face.jpg', 'CHARA/MAIN'), 'VISAGE');
  assert.equal(cat('CHARA/MAIN/HANDS/LIKENESS/01.jpg', 'CHARA/MAIN'), 'VISAGE');
  assert.equal(cat('CHARA/MAIN/LayeurManagement_AssetTraking/DUPONT_Marie_HAND_LayeurManageur.png', 'CHARA/MAIN'), 'MAIN');
  assert.equal(cat('CHARA/MAIN/MAIN_VISAGE.jpg', 'CHARA/MAIN'), null); // les deux : à trier
});

test('le nom de l\'élève ne fausse ni le tri ni les captures', () => {
  const germain = { nom: 'GERMAIN', prenom: 'Player' };
  assert.equal(cat('CHARA/MAIN/GERMAIN_Player_LIKENESS.jpg', 'CHARA/MAIN', germain), 'VISAGE');
  assert.equal(cat('CHARA/MAIN/GERMAIN_Player_34.jpg', 'CHARA/MAIN', germain), null);
  assert.equal(estCapture('GERMAIN_Player_34.jpg', germain), false);
  assert.equal(sansPrefixe(`${P}BOOTS_34ARR.png`, eleve), 'BOOTS_34ARR.png');
  assert.equal(sansPrefixe('BOOTS.png', eleve), 'BOOTS.png');
});

test('Layout / Comp : noms réels', () => {
  for (const n of ['EDEN_Layout.mp4', 'LAYOUT.mp4', 'FINAL_LAYOUT.mp4', 'FIRST_LAYOUT.mp4', 'EDEN_PRVZ_V006.mp4', 'Previz.mp4', 'previs_02.mp4']) {
    assert.equal(cat(`DELIVERY/${P}${n}`, 'DELIVERY'), 'LAYOUT', n);
  }
  for (const n of ['EDEN_PreComp.mp4', 'BEAUTY.mp4', 'Brut.mp4', 'FINAL_Comp.mp4', 'SH030_LayerManager.png']) {
    assert.equal(cat(`DELIVERY/${P}${n}`, 'DELIVERY'), 'COMP', n);
  }
  assert.equal(cat('DELIVERY/LAYOUT/shot.mp4', 'DELIVERY'), 'LAYOUT');
  assert.equal(cat('DELIVERY/COMPOSITED/shot.mp4', 'DELIVERY'), 'COMP');
});

test('captures : toutes les orthographes réelles, aucun rendu pris pour une capture', () => {
  for (const n of ['SH10_AssetTracking_A.png', 'SH10_LayerManager_B.png', 'JACKET_Assettracking.png', 'SHOES_Layermanager.png', 'BOOTS_AssetTraking_01.png',
    'BOOTS_LayeurManager.png', 'HAND_LayeurManageur.png', 'SH035_AssetTracker_04.jpg', 'SH015_LayerManager_01.jpg', 'sh030_asset_tracking.png',
    'Asset-Tracking 2.png', 'layer manager.png']) {
    assert.ok(estCapture(P + n, eleve), n);
  }
  for (const n of ['LAYOUT.mp4', 'JACKET_Back.png', 'ENVIRO_Library.png', 'LIB_Wall.jpg', 'SH35_PASSES.jpg', 'CITY_MODULES.jpg', 'HOUDINI_TripleSetup.png', 'CLOTHS.jpg']) {
    assert.ok(!estCapture(P + n, eleve), n);
  }
});

test('lecture récursive : les sous-dossiers des élèves comptent, quel que soit le nom', () => {
  const a = arbre([
    `CHARA/ASSET/JACKET/${P}JACKET_34avant.jpg`,
    `CHARA/ASSET/JAKET/${P}SLEEVE_34BACK.jpg`,
    `CHARA/ASSET/LayeurManageur_AssetTraking/${P}BOOTS_AssetTraking_01.png`,
    'CHARA/ASSET/a/b/c/nimportequoi.png',
    `CHARA/ASSETS_VIEUX/${P}BOOTS.jpg`, // autre dossier, même début de nom
    `FX/${P}WALL.jpg`,
  ]);
  const vue = vueExercice(a, ASSET, eleve);
  assert.deepEqual(noms(vue.rendus), [`${P}JACKET_34avant.jpg`, `${P}SLEEVE_34BACK.jpg`, 'nimportequoi.png'].sort());
  assert.deepEqual(noms(vue.captures), [`${P}BOOTS_AssetTraking_01.png`]);
  assert.equal(vue.affiches.size, 4);
  assert.ok(vue.rendus.every((f) => !f.aTrier));
});

test('un fichier à trier est dans les DEUX exercices, étiqueté ; un fichier classé dans un seul', () => {
  const a = arbre([`CHARA/MAIN/${P}HAND_Back.png`, `CHARA/MAIN/${P}LIKENESS_34.png`, 'CHARA/MAIN/render_v3.jpg']);
  const main = vueExercice(a, MAIN, eleve);
  const visage = vueExercice(a, VISAGE, eleve);
  assert.deepEqual(noms(main.rendus), [`${P}HAND_Back.png`, 'render_v3.jpg'].sort());
  assert.deepEqual(noms(visage.rendus), [`${P}LIKENESS_34.png`, 'render_v3.jpg'].sort());
  for (const v of [main, visage]) assert.deepEqual(noms(v.rendus.filter((f) => f.aTrier)), ['render_v3.jpg']);
});

test('DELIVERY : chaque fichier dans un seul exercice, jamais « à trier »', () => {
  const a = arbre([`DELIVERY/${P}Brut.mp4`, `DELIVERY/${P}FINAL_Comp.mp4`, `DELIVERY/${P}FINAL_LAYOUT.mp4`, `DELIVERY/${P}FIRST_LAYOUT.mp4`]);
  const layout = vueExercice(a, LAYOUT, eleve);
  const comp = vueExercice(a, COMP, eleve);
  assert.deepEqual(noms(layout.rendus), [`${P}FINAL_LAYOUT.mp4`, `${P}FIRST_LAYOUT.mp4`]);
  assert.deepEqual(noms(comp.rendus), [`${P}Brut.mp4`, `${P}FINAL_Comp.mp4`]);
  assert.ok([...layout.rendus, ...comp.rendus].every((f) => !f.aTrier));
});

test('exercice sans tri réglé, ou hors Drive', () => {
  const a = arbre([`DELIVERY/${P}Brut.mp4`, `DELIVERY/${P}LAYOUT.mp4`]);
  assert.equal(vueExercice(a, { dossiers: ['DELIVERY'], elements: [] }, eleve).rendus.length, 2);
  assert.equal(vueExercice(a, { dossiers: [], elements: [] }, eleve).affiches.size, 0);
});

test('images et vidéos seulement, d\'après l\'extension même si le type Drive est faux', () => {
  assert.ok(estMedia({ name: 'a.JPG', mimeType: 'text/plain' }));
  assert.ok(estMedia({ name: `${P}BOOTS_34Back.RGB_color.jpg` }));
  assert.ok(estMedia({ name: 'sans_extension', mimeType: 'image/png' }));
  assert.ok(!estMedia({ name: 'scene.max', mimeType: 'application/octet-stream' }));
  const vue = vueExercice(arbre(['FX/setup.hip', 'FX/notes.pdf']), { dossiers: ['FX'] }, eleve);
  assert.equal(vue.affiches.size, 0);
});

test('statut : n fichiers, ou rien de reconnu', () => {
  const s = (chemins, ex) => statut(vueExercice(arbre(chemins), ex, eleve));
  assert.deepEqual(s(['FX/a.jpg'], { dossiers: ['FX'] }), { texte: '1 fichier', vide: false });
  assert.deepEqual(s([`ENVIRO/MAIN/${P}SH35_PASSES.jpg`, `ENVIRO/MAIN/${P}SH035_LayerManager_01.jpg`, `ENVIRO/MAIN/${P}SH035_AssetTracker_01.jpg`], ENVIRO_MAIN),
    { texte: '1 fichier · 2 captures', vide: false });
  assert.deepEqual(s([], ASSET), { texte: 'rien de reconnu pour cet exercice', vide: true });
  // DELIVERY contient un layout, mais rien pour Comp.
  assert.deepEqual(s([`DELIVERY/${P}EDEN_PRVZ_V006.mp4`], COMP), { texte: 'rien de reconnu pour cet exercice', vide: true });
});

test('planche : tous les fichiers, dossiers dans l\'ordre de l\'arborescence', () => {
  const a = arbre(['ZZZ/x.jpg', 'FX/setup.hip', 'DELIVERY/Comp.mp4', 'CHARA/ASSET/BOOTS/b.jpg', 'CHARA/ASSET/a.jpg', 'notes.txt', 'ENVIRO/ASSET/e.jpg']);
  a.dossiers.push({ chemin: 'CHARA/GROOM', fichiers: [], dossiers: [] });
  const p = planche(a);
  assert.deepEqual(p.groupes.map((g) => g.chemin), ['CHARA/ASSET', 'CHARA/ASSET/BOOTS', 'DELIVERY', 'ENVIRO/ASSET', 'FX', '', 'ZZZ']);
  assert.equal(p.groupes.reduce((n, g) => n + g.fichiers.length, 0), 7);
  assert.deepEqual(p.vides, ['CHARA/GROOM']);
});
