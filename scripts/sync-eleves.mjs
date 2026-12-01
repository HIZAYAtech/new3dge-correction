// Génère le SQL qui remplit la table `eleves` depuis les sous-dossiers NOM_Prenom
// de LIVRAISON_VFX1. Ré-exécutable : ajoute les nouveaux, met à jour nom et prénom,
// ne touche jamais au département.
//
// Usage :
//   set -a; . ./.env.local; set +a          # GOOGLE_API_KEY
//   node scripts/sync-eleves.mjs > supabase/eleves.local.sql
//   supabase db query --linked -f supabase/eleves.local.sql
//
// Le fichier généré contient les noms des élèves : il est ignoré par git.

const KEY = process.env.GOOGLE_API_KEY;
const RACINE = process.argv[2] ?? '1PyPVhA3jP1ZW9xXKvC69ok2p7ACV9O2Q';
// La clé est restreinte par domaine : on se présente comme l'outil.
const REFERER = 'https://hizayatech.github.io/new3dge-correction/';

if (!KEY) {
  console.error('GOOGLE_API_KEY manquante (voir .env.local).');
  process.exit(1);
}

async function listerSousDossiers(id) {
  const dossiers = [];
  let pageToken;
  do {
    const params = new URLSearchParams({
      q: `'${id}' in parents and trashed=false and mimeType='application/vnd.google-apps.folder'`,
      fields: 'nextPageToken,files(id,name)',
      pageSize: '1000',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
      key: KEY,
    });
    if (pageToken) params.set('pageToken', pageToken);
    const reponse = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, { headers: { Referer: REFERER } });
    const corps = await reponse.json();
    if (!reponse.ok) throw new Error(`Drive ${reponse.status} : ${corps?.error?.message}`);
    dossiers.push(...corps.files);
    pageToken = corps.nextPageToken;
  } while (pageToken);
  return dossiers;
}

const sql = (texte) => `'${texte.replaceAll("'", "''")}'`;

const dossiers = await listerSousDossiers(RACINE);
const lignes = [];
for (const d of dossiers.sort((a, b) => a.name.localeCompare(b.name))) {
  const i = d.name.indexOf('_');
  if (i <= 0 || i === d.name.length - 1) {
    console.error(`Ignoré (pas au format NOM_Prenom) : ${d.name}`);
    continue;
  }
  lignes.push(`  (${sql(d.name.slice(0, i))}, ${sql(d.name.slice(i + 1))}, ${sql(d.id)})`);
}

console.log(`-- Généré par scripts/sync-eleves.mjs le ${new Date().toISOString()} — ${lignes.length} élèves. NE PAS COMMITER.
insert into public.eleves (nom, prenom, drive_folder_id) values
${lignes.join(',\n')}
on conflict (drive_folder_id) do update
  set nom = excluded.nom, prenom = excluded.prenom;`);
console.error(`${lignes.length} élèves.`);
