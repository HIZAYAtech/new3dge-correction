// Donne aux pages la version du site : une empreinte de tous ses fichiers, ajoutée aux adresses
// des scripts et styles (?v=…). Dès qu'un fichier change, le navigateur reprend tout.
//
//   node scripts/versionner.mjs             met à jour les pages et version.json
//   node scripts/versionner.mjs --verifier  échoue si elles ne sont pas à jour
//
// Lancé à chaque commit par .githooks/pre-commit (une fois : git config core.hooksPath .githooks).
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const RACINE = new URL('../', import.meta.url);
const lire = (f) => { try { return readFileSync(new URL(f, RACINE), 'utf8'); } catch { return ''; } };
const PAGES = ['index.html', 'accueil.html', 'promo.html', 'eleve.html', 'profs.html', 'exercices.html'];
const MODULES = readdirSync(new URL('js/', RACINE)).filter((f) => f.endsWith('.js')).sort();

/** Page sans rien de ce que ce script y met. */
const nue = (html) => html
  .replace(/[ \t]*<!-- version[^]*?<!-- \/version -->\n/, '')
  .replace(/(href="css\/[\w/-]+\.css|src="js\/[\w-]+\.js)\?v=\w+"/g, '$1"');

function versionnee(html, version) {
  const imports = Object.fromEntries(MODULES.map((m) => [`./js/${m}`, `./js/${m}?v=${version}`]));
  const bloc = `  <!-- version : écrit par scripts/versionner.mjs, ne pas modifier -->
  <meta name="version" content="${version}">
  <script type="importmap">${JSON.stringify({ imports })}</script>
  <script defer src="js/version.js"></script>
  <!-- /version -->
`;
  return nue(html)
    .replace(/(<meta name="viewport"[^\n]*\n)/, `$1${bloc}`)
    .replace(/((?:href="css\/[\w/-]+\.css|src="js\/[\w-]+\.js))"/g, `$1?v=${version}"`);
}

const empreinte = createHash('sha256');
for (const p of PAGES) empreinte.update(nue(lire(p)));
for (const f of [...MODULES.map((m) => `js/${m}`), ...readdirSync(new URL('css/', RACINE), { recursive: true }).filter((f) => f.endsWith('.css')).sort().map((f) => `css/${f}`), 'sw-video.js']) empreinte.update(f).update(lire(f));
const version = empreinte.digest('hex').slice(0, 10);

const sorties = new Map([...PAGES.map((p) => [p, versionnee(lire(p), version)]), ['version.json', `${JSON.stringify({ version })}\n`]]);
const perimees = [...sorties].filter(([f, contenu]) => lire(f) !== contenu);
if (process.argv.includes('--verifier')) {
  if (perimees.length) { console.error(`Version périmée (${perimees.map(([f]) => f).join(', ')}) : node scripts/versionner.mjs`); process.exit(1); }
} else {
  for (const [f, contenu] of perimees) writeFileSync(new URL(f, RACINE), contenu);
}
console.log(`version ${version}`);
