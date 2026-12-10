// Lancer : node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lireArrivee, lienInvitation, chiffresDuCode } from '../js/lien-connexion.js';

test('?email= pré-remplit, nettoyé', () => {
  assert.deepEqual(lireArrivee('?email=Camille%40Exemple.fr'), { email: 'camille@exemple.fr', motif: null });
  assert.deepEqual(lireArrivee('email=+noa@exemple.com+'), { email: 'noa@exemple.com', motif: null });
  assert.equal(lireArrivee('?email=pas-une-adresse').email, '');
  assert.equal(lireArrivee('').email, '');
});

test('anciens liens magiques : jamais une erreur, seulement les motifs connus', () => {
  assert.deepEqual(lireArrivee('?error=access_denied&error_code=otp_expired'), { email: '', motif: null });
  assert.deepEqual(lireArrivee('?code=abc'), { email: '', motif: null });
  assert.deepEqual(lireArrivee('?motif=expire'), { email: '', motif: null });
  assert.equal(lireArrivee('?motif=refus').motif, 'refus');
  assert.equal(lireArrivee('?motif=desactive&email=a@b.fr').motif, 'desactive');
});

test('lien d’invitation : le site et l’adresse, aucun jeton', () => {
  assert.equal(lienInvitation('https://hizayatech.github.io/new3dge-correction/profs.html?x=1#y', ' Camille@Exemple.fr '),
    'https://hizayatech.github.io/new3dge-correction/profs.html?email=camille%40exemple.fr');
  assert.equal(lienInvitation('https://hizayatech.github.io/new3dge-correction/', 'a+b@c.fr'),
    'https://hizayatech.github.io/new3dge-correction/?email=a%2Bb%40c.fr');
  assert.equal(lireArrivee(new URL(lienInvitation('https://x.fr/', 'a+b@c.fr')).search).email, 'a+b@c.fr');
});

test('code : chiffres seulement, 6 au plus (collage « Code : 123 456 », remplissage automatique)', () => {
  assert.equal(chiffresDuCode('123456'), '123456');
  assert.equal(chiffresDuCode('Code : 123 456'), '123456');
  assert.equal(chiffresDuCode('１２３'), '');
  assert.equal(chiffresDuCode('12345678'), '123456');
  assert.equal(chiffresDuCode(''), '');
});
