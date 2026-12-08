// Lancer : node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criteresActifs, trierEleves, avancementCorrection, indexerNotes, texteExport, estEleveTest, sansCompteTest, COMMENTAIRE } from '../js/grille.js';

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
    { code: 'non-rendu', libelle: 'Non rendu' },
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

test('export sans en-tête : critères seuls, TEST exclu, intitulés exacts, cases vides', () => {
  const texte = texteExport({ eleves: ELEVES, evaluations: EVALS, grille: GRILLE, exercice: EXERCICE });
  assert.equal(texte, [
    'Excellent\t\tTrès Bien', // ABADIE
    '\t\t', // BENOIT
    '\t\t', // BRUN-COSTA
    '\t\t', // CARON
    '\tNon rendu\t', // ZOLA
  ].join('\n'));
});

test('export avec en-tête et noms', () => {
  const lignes = texteExport({ eleves: ELEVES, evaluations: EVALS, grille: GRILLE, exercice: EXERCICE, enTete: true, avecNoms: true }).split('\n');
  assert.equal(lignes[0], 'NOM\tPrénom\tExercice de façon globale\tRIGUEUR, RESPECT DE BRIEF & EFFICACITE DE PRODUCTION\tCOMPOSITING/COLOR GRADING');
  assert.equal(lignes[1], 'ABADIE\tLou\tExcellent\t\tTrès Bien');
  assert.equal(lignes.length, 6);
  assert.ok(lignes.every((l) => l.split('\t').length === 5));
});

test('export avec en-tête sans noms', () => {
  const premiere = texteExport({ eleves: ELEVES, evaluations: EVALS, grille: GRILLE, exercice: EXERCICE, enTete: true }).split('\n')[0];
  assert.equal(premiere.split('\t').length, 3);
  assert.ok(premiere.startsWith('Exercice de façon globale\t'));
});

test('curseur : 6 crans de Trop Insuffisant à Excellent, sans Non rendu ni Triche', async () => {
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

test('export d\'un exercice réservé : une ligne par élève, cases vides pour les non concernés', () => {
  const eleves = [{ id: 'a', nom: 'ABADIE', prenom: 'Lou', departement: 'chara' }, { id: 'b', nom: 'BENOIT', prenom: 'Jade', departement: 'enviro' }];
  const evals = [{ eleve_id: 'a', critere: 'global', niveau: 'excellent' }, { eleve_id: 'b', critere: 'global', niveau: 'excellent' }];
  const exercice = { criteres_actifs: ['global'], departements: ['chara'] };
  assert.equal(texteExport({ eleves, evaluations: evals, grille: GRILLE, exercice }), 'Excellent\n');
});

test('les notes du compte prof de test sont ignorées', () => {
  const notes = [{ critere: 'cfx', prof: { nom: 'A', compte_test: false } }, { critere: 'fx', prof: { nom: 'Test', compte_test: true } }, { critere: 'global' }];
  assert.deepEqual(sansCompteTest(notes).map((n) => n.critere), ['cfx', 'global']);
});
