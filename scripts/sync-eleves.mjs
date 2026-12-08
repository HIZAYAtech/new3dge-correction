// Génère le SQL qui remplit la table `eleves` depuis les sous-dossiers NOM_Prenom
// de LIVRAISON_VFX1. Ré-exécutable : ajoute les nouveaux, met à jour nom et prénom,
// ne touche jamais au département.
//
// Usage :
//   node scripts/sync-eleves.mjs <id du dossier> <clé JSON du compte de service> > supabase/eleves.local.sql
//   supabase db query --linked -f supabase/eleves.local.sql
//
// L'id du dossier est à la fin de son adresse dans le Drive ; il ne doit jamais être commité
// (dépôt public), pas plus que la clé. Le fichier généré contient les noms des élèves :
// il est ignoré par git.

import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const [RACINE, FICHIER_CLE] = process.argv.slice(2);
if (!RACINE || !FICHIER_CLE) {
  console.error('Usage : node scripts/sync-eleves.mjs <id du dossier> <clé JSON du compte de service>');
  process.exit(1);
}

/** Jeton Google d'une heure, en lecture seule. */
async function jeton() {
  const compte = JSON.parse(readFileSync(FICHIER_CLE, 'utf8'));
  const b64 = (objet) => Buffer.from(JSON.stringify(objet)).toString('base64url');
  const maintenant = Math.floor(Date.now() / 1000);
  const corps = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: compte.client_email, scope: 'https://www.googleapis.com/auth/drive.readonly',
    aud: 'https://oauth2.googleapis.com/token', iat: maintenant, exp: maintenant + 3600,
  })}`;
  const signature = createSign('RSA-SHA256').update(corps).sign(compte.private_key, 'base64url');
  const reponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${corps}.${signature}` }),
  });
  if (!reponse.ok) throw new Error(`Google a refusé la clé (${reponse.status})`);
  return (await reponse.json()).access_token;
}

async function listerSousDossiers(id) {
  const headers = { Authorization: `Bearer ${await jeton()}` };
  const dossiers = [];
  let pageToken;
  do {
    const params = new URLSearchParams({
      q: `'${id}' in parents and trashed=false and mimeType='application/vnd.google-apps.folder'`,
      fields: 'nextPageToken,files(id,name)',
      pageSize: '1000',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    if (pageToken) params.set('pageToken', pageToken);
    const reponse = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, { headers });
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
