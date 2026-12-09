import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';

const racine = new URL('../', import.meta.url);
const lire = (f) => readFileSync(new URL(f, racine), 'utf8');

test('les pages portent la version des fichiers actuels', () => {
  execFileSync('node', [new URL('scripts/versionner.mjs', racine).pathname, '--verifier']);
});

test('même version partout ; tout module importé passe par elle', () => {
  const { version } = JSON.parse(lire('version.json'));
  for (const page of ['index.html', 'accueil.html', 'promo.html', 'eleve.html', 'profs.html', 'exercices.html']) {
    const html = lire(page);
    assert.match(html, new RegExp(`<meta name="version" content="${version}">`));
    for (const [, v] of html.matchAll(/\?v=(\w+)/g)) assert.equal(v, version);
    assert.doesNotMatch(html, /(href="css\/|src="js\/)[^"?]+"/, `${page} : fichier sans version`);
    const { imports } = JSON.parse(/<script type="importmap">(.*?)<\/script>/.exec(html)[1]);
    for (const f of readdirSync(new URL('js/', racine)).filter((x) => x.endsWith('.js'))) assert.equal(imports[`./js/${f}`], `./js/${f}?v=${version}`);
    assert.ok(html.indexOf('importmap') < html.indexOf('type="module"'), `${page} : importmap après un module`);
  }
});
