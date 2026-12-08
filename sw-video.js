// Service worker : sert aux balises <video> les octets que la page lit sur le Drive.
// Il n'intercepte que flux-video/…, ne garde rien et ne connaît ni jeton ni Google.

const PREFIXE = new URL('flux-video/', self.registration.scope).pathname;
const DELAI = 60000;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (ev) => ev.waitUntil(self.clients.claim()));
self.addEventListener('message', (ev) => {
  if (ev.data?.type === 'prendre') ev.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (ev) => {
  const url = new URL(ev.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(PREFIXE) || ev.request.mode === 'navigate') return;
  ev.respondWith(servir(ev, url));
});

/** Pages qui peuvent fournir les octets : celle qui lit la vidéo d'abord. */
async function pages(ev) {
  const celleCi = ev.clientId ? await self.clients.get(ev.clientId) : null;
  if (celleCi) return [celleCi];
  return (await self.clients.matchAll({ type: 'window' })).filter((c) => c.url.includes('eleve.html'));
}

function demander(page, id, debut, fin) {
  return new Promise((ok, ko) => {
    const { port1, port2 } = new MessageChannel();
    const minuterie = setTimeout(() => ko(new Error('délai dépassé')), DELAI);
    port1.onmessage = ({ data }) => {
      clearTimeout(minuterie);
      port1.close();
      if (data.octets?.length) ok(data.octets); else ko(new Error(data.erreur || 'lecture vide'));
    };
    page.postMessage({ type: 'octets', id, debut, fin }, [port2]);
  });
}

/** Réponse de la première page qui a cette vidéo ouverte. */
async function octets(candidates, id, debut, fin) {
  let erreur = new Error('page fermée');
  for (const page of candidates) {
    try { return await demander(page, id, debut, fin); } catch (err) { erreur = err; }
  }
  throw erreur;
}

async function servir(ev, url) {
  const id = url.pathname.slice(PREFIXE.length);
  const taille = Number(url.searchParams.get('taille'));
  const type = url.searchParams.get('type') === 'video/webm' ? 'video/webm' : 'video/mp4';
  const plage = /^bytes=(\d+)-(\d*)$/.exec(ev.request.headers.get('range') ?? '');
  const debut = plage ? Number(plage[1]) : 0;
  const fin = plage?.[2] ? Math.min(Number(plage[2]), taille - 1) : taille - 1;
  if (!/^[\w-]+$/.test(id) || !(taille > 0)) return new Response(null, { status: 404 });
  if (debut > fin) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${taille}` } });

  const candidates = await pages(ev);
  let position = debut;
  const flux = new ReadableStream({
    async pull(controleur) {
      try {
        const partie = await octets(candidates, id, position, fin);
        position += partie.length;
        controleur.enqueue(partie);
        if (position > fin) controleur.close();
      } catch (err) {
        controleur.error(err);
      }
    },
  }, { highWaterMark: 0 });

  return new Response(flux, {
    status: plage ? 206 : 200,
    headers: {
      'Content-Type': type,
      'Content-Length': String(fin - debut + 1),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      ...(plage ? { 'Content-Range': `bytes ${debut}-${fin}/${taille}` } : {}),
    },
  });
}
