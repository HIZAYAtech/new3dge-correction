// Lancer : node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avancement, elevesConcernes, indexParExercice, nouveauxDepots, resumeProf, resumeSuperviseur, salutation, texteAvancement, texteDepots, titreDate, quand } from '../js/avancement.js';

// Noms fictifs (le dépôt est public).
const ELEVES = [
  { id: 'z', nom: 'ZOLA', prenom: 'Max', departement: 'chara' },
  { id: 'b', nom: 'BERT', prenom: 'Léa', departement: 'enviro' },
  { id: 'a', nom: 'ABEL', prenom: 'Tom', departement: 'chara' },
  { id: 't', nom: 'TEST', prenom: 'Élève', departement: 'chara' },
  { id: 'e', nom: 'ÉMILE', prenom: 'Ana', departement: null },
];
const GRILLE = { criteres: [{ code: 'global' }, { code: 'compo' }, { code: 'fx' }], niveaux: [] };
const CHARA = { id: 'x1', grille: GRILLE, criteres_actifs: ['global', 'compo'], departements: ['chara'], dossiers: ['CHARA/MAIN'] };
const TOUS = { id: 'x2', grille: GRILLE, criteres_actifs: ['global'], departements: ['chara', 'enviro'], dossiers: [] };
const note = (eleve, exercice, critere, niveau = 'bien', test = false) => ({ eleve_id: eleve, exercice_id: exercice, critere, niveau, prof: { compte_test: test } });

test('élèves concernés : ordre alphabétique, élève de test et autres départements exclus', () => {
  assert.deepEqual(elevesConcernes(CHARA, ELEVES).map((e) => e.id), ['a', 'e', 'z']);
  assert.deepEqual(elevesConcernes(TOUS, ELEVES).map((e) => e.id), ['a', 'b', 'e', 'z']);
});

test('avancement : noté = tous les critères actifs ; prochain = premier pas encore noté', () => {
  const index = indexParExercice([
    note('a', 'x1', 'global'), note('a', 'x1', 'compo'), // ABEL noté
    note('e', 'x1', 'global'), // ÉMILE à moitié : pas noté
    note('z', 'x1', 'global', 'bien', true), note('z', 'x1', 'compo', 'bien', true), // compte de test : ignoré
    note('b', 'x2', 'global'),
  ]);
  const r = avancement(CHARA, ELEVES, index.get('x1'));
  assert.deepEqual([r.notes, r.total, r.prochain.id, r.termine], [1, 3, 'e', false]);
  assert.equal(avancement(TOUS, ELEVES, index.get('x2')).prochain.id, 'a');
  assert.equal(avancement(TOUS, ELEVES).notes, 0, 'sans aucune note');
});

test('avancement : terminé quand tous les élèves concernés sont notés', () => {
  const index = indexParExercice(['a', 'e', 'z'].flatMap((id) => [note(id, 'x1', 'global'), note(id, 'x1', 'compo')]));
  const r = avancement(CHARA, ELEVES, index.get('x1'));
  assert.deepEqual([r.notes, r.total, r.prochain, r.termine], [3, 3, null, true]);
  // Niveau vide (commentaire seul) : pas noté.
  const vide = indexParExercice([note('a', 'x2', 'global', null)]);
  assert.equal(avancement(TOUS, ELEVES, vide.get('x2')).notes, 0);
  // Aucun critère actif : jamais terminé.
  assert.equal(avancement({ ...TOUS, criteres_actifs: [] }, ELEVES).termine, false);
});

test('nouveaux dépôts : élèves concernés avec un fichier de l’exercice modifié après la visite', () => {
  const arbre = (date, dossier = 'CHARA/MAIN') => ({ fichiers: [], dossiers: [{ fichiers: [{ id: date, name: 'rendu.jpg', chemin: dossier, mimeType: 'image/jpeg', modifiedTime: date }], dossiers: [] }] });
  const arbres = new Map([
    ['a', arbre('2026-12-09T10:00:00Z')],
    ['e', arbre('2026-12-07T10:00:00Z')], // avant la visite
    ['z', arbre('2026-12-09T10:00:00Z', 'ENVIRO/MAIN')], // autre dossier
    ['b', arbre('2026-12-09T10:00:00Z')], // non concerné
  ]);
  assert.equal(nouveauxDepots(CHARA, ELEVES, arbres, '2026-12-08T00:00:00Z'), 1);
  assert.equal(nouveauxDepots(TOUS, ELEVES, arbres, '2026-12-08T00:00:00Z'), null, 'hors Drive');
});

test('textes : date, avancement, dépôts', () => {
  assert.equal(titreDate(new Date(2026, 11, 9)), 'Mercredi 9 décembre');
  assert.equal(texteAvancement({ notes: 12, total: 34 }), '12 / 34 notés');
  const maintenant = new Date(2026, 11, 9, 16, 0);
  assert.equal(quand(new Date(2026, 11, 9, 9, 5), maintenant), '09:05');
  assert.equal(quand(new Date(2026, 11, 8, 9, 5), maintenant), 'le 8 décembre');
  assert.equal(texteDepots({ visite: new Date(2026, 11, 8), lu: true, nouveaux: 3 }, maintenant), '3 nouveaux dépôts depuis le 8 décembre');
  assert.equal(texteDepots({ visite: new Date(2026, 11, 8), lu: true, nouveaux: 1 }, maintenant), '1 nouveau dépôt depuis le 8 décembre');
  assert.equal(texteDepots({ visite: new Date(2026, 11, 8), lu: true, nouveaux: 0 }, maintenant), 'Aucun nouveau dépôt depuis le 8 décembre');
  assert.equal(texteDepots({ visite: null }), 'Pas encore ouvert');
  assert.equal(texteDepots({ hors: true }), 'Hors Drive');
  assert.equal(texteDepots({ visite: new Date(), lu: false }), 'Lecture du Drive…');
});

const phrase = (morceaux) => morceaux.map((m) => (typeof m === 'string' ? m : m.fort)).join('');

test('résumé du prof', () => {
  assert.equal(phrase(resumeProf([{ nom: 'Comp', reste: 22 }, { nom: 'FX', reste: 0 }])), 'Il vous reste 22 élèves à noter en Comp.');
  assert.equal(phrase(resumeProf([{ nom: 'Comp', reste: 1 }])), 'Il vous reste 1 élève à noter en Comp.');
  assert.equal(phrase(resumeProf([{ nom: 'Comp', reste: 22 }, { nom: 'FX', reste: 4 }])), 'Il vous reste 22 élèves à noter en Comp et 4 en FX.');
  assert.equal(phrase(resumeProf([{ nom: 'A', reste: 2 }, { nom: 'B', reste: 3 }, { nom: 'C', reste: 5 }])), 'Il vous reste 10 élèves à noter dans 3 exercices.');
  assert.equal(phrase(resumeProf([{ nom: 'Comp', reste: 0 }])), 'Tout est noté en Comp.');
  assert.equal(phrase(resumeProf([{ nom: 'Comp', reste: 0 }, { nom: 'FX', reste: 0 }])), 'Tout est noté dans vos exercices.');
});

test('salutation', () => {
  assert.equal(salutation({ prenom: 'Camille', nom: 'Fictif' }), 'Bonjour Camille');
  assert.equal(salutation({ prenom: ' ', nom: 'Fictif' }), 'Bonjour');
  assert.equal(salutation(null), 'Bonjour');
});

test('résumé du superviseur', () => {
  const x = (assignes, termine = false) => ({ assignes, termine });
  assert.equal(phrase(resumeSuperviseur([x(0), x(0), x(1)])), '2 exercices ne sont assignés à personne. Aucun n’est encore terminé.');
  assert.equal(phrase(resumeSuperviseur([x(0), x(1, true), x(1)])), '1 exercice n’est assigné à personne. 1 sur 3 est terminé.');
  assert.equal(phrase(resumeSuperviseur([x(1, true), x(2, true)])), 'Chaque exercice a son prof. Tous sont terminés.');
});
