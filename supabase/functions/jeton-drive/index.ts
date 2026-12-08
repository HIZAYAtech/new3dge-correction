// Remet à un prof connecté et actif un jeton Google temporaire (1 h au plus), en LECTURE SEULE.
// Le navigateur lit ensuite le Drive directement chez Google : ni image ni vidéo ne passe ici.
//
// Secret GOOGLE_COMPTE_SERVICE : clé JSON du compte de service, en base64.
// Déploiement : supabase functions deploy jeton-drive --use-api --no-verify-jwt
// (la session est vérifiée ci-dessous, par la base elle-même).

const PORTEE = 'https://www.googleapis.com/auth/drive.readonly';
const URL_JETON = 'https://oauth2.googleapis.com/token';
const MARGE = 10 * 60 * 1000; // un jeton remis est encore valable au moins 10 minutes
const ORIGINES = ['https://hizayatech.github.io', 'http://localhost:8000', 'http://127.0.0.1:8000'];

let enCache: { jeton: string; expire: number } | null = null;

const base64url = (octets: Uint8Array) =>
  btoa(String.fromCharCode(...octets)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const texte64 = (objet: unknown) => base64url(new TextEncoder().encode(JSON.stringify(objet)));

async function jetonGoogle() {
  if (enCache && enCache.expire - Date.now() > MARGE) return enCache;
  const compte = JSON.parse(atob(Deno.env.get('GOOGLE_COMPTE_SERVICE')!));
  const maintenant = Math.floor(Date.now() / 1000);
  const corps = `${texte64({ alg: 'RS256', typ: 'JWT', kid: compte.private_key_id })}.${texte64({
    iss: compte.client_email, scope: PORTEE, aud: URL_JETON, iat: maintenant, exp: maintenant + 3600,
  })}`;
  const pem = compte.private_key.replace(/-----[^-]+-----|\s/g, '');
  const cle = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', cle, new TextEncoder().encode(corps));
  const reponse = await fetch(URL_JETON, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${corps}.${base64url(new Uint8Array(signature))}`,
    }),
  });
  if (!reponse.ok) throw new Error(`Google a refusé le jeton (${reponse.status})`);
  const { access_token, expires_in } = await reponse.json();
  enCache = { jeton: access_token, expire: Date.now() + expires_in * 1000 };
  return enCache;
}

/** Vrai si la requête vient d'un prof actif : la base vérifie la session et répond son id. */
async function estProfActif(req: Request) {
  const authorization = req.headers.get('authorization');
  const apikey = req.headers.get('apikey');
  if (!authorization || !apikey) return false;
  const reponse = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/current_prof_id`, {
    method: 'POST',
    headers: { authorization, apikey, 'content-type': 'application/json' },
    body: '{}',
  });
  return reponse.ok && typeof (await reponse.json()) === 'string';
}

Deno.serve(async (req) => {
  const origine = req.headers.get('origin') ?? '';
  const entetes = {
    'access-control-allow-origin': ORIGINES.includes(origine) ? origine : ORIGINES[0],
    'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
    'access-control-allow-methods': 'POST',
    'cache-control': 'no-store',
    vary: 'origin',
  };
  const repondre = (statut: number, objet: unknown) => Response.json(objet, { status: statut, headers: entetes });

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: entetes });
  if (req.method !== 'POST') return repondre(405, { erreur: 'POST attendu' });
  try {
    if (!(await estProfActif(req))) return repondre(403, { erreur: 'Réservé aux profs connectés' });
    return repondre(200, await jetonGoogle());
  } catch (err) {
    console.error(err instanceof Error ? err.message : 'erreur inconnue');
    return repondre(502, { erreur: 'Accès au Drive indisponible' });
  }
});
