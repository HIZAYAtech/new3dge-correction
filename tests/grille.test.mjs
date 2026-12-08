// Lancer : node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criteresActifs, trierEleves, avancementCorrection, indexerNotes, texteSheet, estEleveTest, COLONNES_SHEET, LIGNES_SHEET, sansCompteTest, COMMENTAIRE } from '../js/grille.js';

const GRILLE = {
  criteres: [
    { code: 'global', libelle: 'Exercice de façon globale' },
    { code: 'rigueur-brief', libelle: 'RIGUEUR, RESPECT DE BRIEF & EFFICACITE DE PRODUCTION' },
    { code: 'cfx', libelle: 'CFX' },
    { code: 'fx', libelle: 'FX' },
    { code: 'compositing', libelle: 'COMPOSITING/COLOR GRADING' },
  ],
  niveaux: [
    { code: 'excellent', libelle: 'Excellent' },
    { code: 'tres-bien', libelle: 'Très Bien' },
    { code: 'non-rendu', libelle: 'Non Rendu' },
  ],
};
// Ordre volontairement différent de la grille : l'export suit la grille.
const EXERCICE = { criteres_actifs: ['compositing', 'global', 'rigueur-brief'] };

// Noms fictifs (le dépôt est public) : nom composé, élève de test, ordre mélangé.
const ELEVES = [
  { id: 'z', nom: 'ZOLA', prenom: 'Max' },
  { id: 'c', nom: 'CARON', prenom: 'Emma' },
  { id: 'bd', nom: 'BRUN-COSTA', prenom: 'Hugo' },
  { id: 'b', nom: 'ABADIE', prenom: 'Lou' },
  { id: 't', nom: 'TEST', prenom: 'Eleve' },
  { id: 'bo', nom: 'BENOIT', prenom: 'Jade' },
];
const EVALS = [
  { eleve_id: 'b', critere: 'global', niveau: 'excellent' },
  { eleve_id: 'b', critere: 'compositing', niveau: 'tres-bien' },
  { eleve_id: 'b', critere: 'cfx', niveau: 'excellent' }, // critère inactif : ignoré
  { eleve_id: 'b', critere: COMMENTAIRE, niveau: null, commentaire: 'Très bien\tvu' },
  { eleve_id: 'z', critere: 'rigueur-brief', niveau: 'non-rendu' },
  { eleve_id: 't', critere: 'global', niveau: 'excellent' },
];

test('critères actifs dans l\'ordre de la grille', () => {
  assert.deepEqual(criteresActifs(GRILLE, EXERCICE).map((c) => c.code), ['global', 'rigueur-brief', 'compositing']);
});

test('tri NOM puis Prénom (nom composé à sa place alphabétique)', () => {
  assert.deepEqual(trierEleves(ELEVES).map((e) => e.nom), ['ABADIE', 'BENOIT', 'BRUN-COSTA', 'CARON', 'TEST', 'ZOLA']);
  assert.deepEqual(trierEleves([{ nom: 'MARTIN', prenom: 'Zoe' }, { nom: 'MARTIN', prenom: 'Alice' }]).map((e) => e.prenom), ['Alice', 'Zoe']);
});

test('élève TEST reconnu', () => {
  assert.ok(estEleveTest({ nom: 'TEST' }));
  assert.ok(!estEleveTest({ nom: 'TESTARD' }));
});

test('avancement : critères actifs notés seulement', () => {
  const actifs = criteresActifs(GRILLE, EXERCICE);
  const index = indexerNotes(EVALS);
  assert.deepEqual(avancementCorrection(index.get('b'), actifs), { notes: 2, total: 3 });
  assert.deepEqual(avancementCorrection(index.get('c'), actifs), { notes: 0, total: 3 });
});

// Sheet : 34 élèves fictifs, plus TEST ; le premier et le dernier notés.
const PROMO = Array.from({ length: LIGNES_SHEET }, (_, i) => ({ id: `e${i}`, nom: `NOM${String(i).padStart(2, '0')}`, prenom: 'X', departement: i % 2 ? 'enviro' : 'chara' }));
const MELANGEE = [{ id: 't', nom: 'TEST', prenom: 'Eleve' }, ...[...PROMO].reverse()];
const bloc = (o) => texteSheet({ eleves: MELANGEE, grille: GRILLE, exercice: EXERCICE, evaluations: [], ...o }).split('\n').map((l) => l.split('\t'));
const note = (eleve_id, critere, niveau, prof) => ({ eleve_id, critere, niveau, prof });

test('Sheet : toujours 34 lignes × 11 colonnes, vide compris', () => {
  const lignes = bloc();
  assert.equal(lignes.length, 34);
  assert.ok(lignes.every((l) => l.length === 11 && l.every((v) => v === '')));
});

test('Sheet : chaque note dans sa colonne, libellés exacts, TEST exclu', () => {
  const lignes = bloc({ evaluations: [
    note('e0', 'global', 'excellent'), note('e0', 'compositing', 'tres-bien'), note('e33', 'rigueur-brief', 'non-rendu'),
    note('e0', COMMENTAIRE, null), note('t', 'global', 'excellent'),
  ] });
  assert.deepEqual([lignes[0][0], lignes[0][10], lignes[33][1]], ['Excellent', 'Très Bien', 'Non Rendu']);
  assert.equal(lignes.flat().filter(Boolean).length, 3);
});

test('Sheet : vide si critère désactivé, élève non concerné ou note d’un compte de test', () => {
  const exercice = { criteres_actifs: ['global'], departements: ['chara'] };
  const lignes = bloc({ exercice, evaluations: [
    note('e0', 'cfx', 'excellent'), note('e1', 'global', 'excellent'), note('e2', 'global', 'excellent', { compte_test: true }), note('e4', 'global', 'excellent', { compte_test: false }),
  ] });
  assert.deepEqual(lignes.flatMap((l, i) => l.flatMap((v, c) => (v ? [[i, c, v]] : []))), [[4, 0, 'Excellent']]);
});

test('Sheet : refusé si l’effectif n’est pas celui du Sheet', () => {
  assert.throws(() => bloc({ eleves: PROMO.slice(1) }), /34 élèves, la base en compte 33/);
});

test('Sheet : colonnes D à N', () => assert.equal(new Set(COLONNES_SHEET).size, 11));

test('curseur : 6 crans de Trop Insuffisant à Excellent, sans Non Rendu ni Triche', async () => {
  const { niveauxCurseur } = await import('../js/grille.js');
  const grille = { niveaux: ['excellent', 'tres-bien', 'bien', 'satisfaisant', 'insuffisant', 'trop-insuffisant', 'non-rendu', 'triche'].map((code) => ({ code })) };
  assert.deepEqual(niveauxCurseur(grille).map((n) => n.code), ['trop-insuffisant', 'insuffisant', 'satisfaisant', 'bien', 'tres-bien', 'excellent']);
});

test('concerné : selon le département de l\'élève (vide = concerné)', async () => {
  const { estConcerne } = await import('../js/grille.js');
  const groom = { departements: ['chara'] };
  assert.ok(estConcerne(groom, { departement: 'chara' }));
  assert.ok(!estConcerne(groom, { departement: 'enviro' }));
  assert.ok(estConcerne(groom, { departement: null }));
  assert.ok(estConcerne({ departements: ['chara', 'enviro'] }, { departement: 'enviro' }));
});

test('les notes du compte prof de test sont ignorées', () => {
  const notes = [{ critere: 'cfx', prof: { nom: 'A', compte_test: false } }, { critere: 'fx', prof: { nom: 'Test', compte_test: true } }, { critere: 'global' }];
  assert.deepEqual(sansCompteTest(notes).map((n) => n.critere), ['cfx', 'global']);
});
