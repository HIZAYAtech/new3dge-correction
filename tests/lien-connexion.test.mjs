// Lancer : node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { erreurLien } from '../js/lien-connexion.js';

test('lien expiré ou déjà servi : dans le fragment comme dans la requête', () => {
  assert.equal(erreurLien('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'), 'expire');
  assert.equal(erreurLien('', '?error=access_denied&error_code=otp_expired'), 'expire');
  assert.equal(erreurLien('#error=access_denied'), 'expire');
  assert.equal(erreurLien('#error_code=unexpected_failure'), 'expire');
});

test('lien ouvert dans un autre navigateur que celui de la demande', () => {
  assert.equal(erreurLien('#error=invalid_request&error_code=bad_code_verifier'), 'ailleurs');
  assert.equal(erreurLien('', '?error=invalid_request&error_code=flow_state_not_found'), 'ailleurs');
  assert.equal(erreurLien('', '?code=abc'), 'ailleurs');
  assert.equal(erreurLien('', '?code=abc', { session: true }), null);
});

test('arrivée normale : rien à signaler', () => {
  assert.equal(erreurLien(''), null);
  assert.equal(erreurLien('#access_token=x&refresh_token=y&type=magiclink'), null);
  assert.equal(erreurLien('', '?motif=refus'), null);
});
