// Lecture progressive : une balise <video> ne sait pas envoyer le jeton Google. Elle lit donc
// une adresse du site (flux-video/…) que le service worker sw-video.js intercepte ; celui-ci
// demande les octets à cette page, seule à connaître le jeton.

import { octetsOuverts } from './octets-video.js';

const RACINE = new URL('../', import.meta.url);
let ecoute = false;

async function surDemande({ data, ports: [port] }) {
  if (data?.type !== 'octets' || !port) return;
  try {
    const lecteur = octetsOuverts(data.id);
    if (!lecteur) throw new Error('vidéo fermée');
    const octets = await lecteur.suite(data.debut, data.fin);
    port.postMessage({ octets }, [octets.buffer]);
  } catch (err) {
    port.postMessage({ erreur: err.message });
  }
}

/** Prépare la lecture progressive. Faux si le navigateur ne le permet pas. */
export async function fluxDisponible() {
  const sw = navigator.serviceWorker;
  if (!sw) return false;
  try {
    if (!ecoute) {
      ecoute = true;
      sw.addEventListener('message', surDemande);
      sw.startMessages();
    }
    await sw.register(new URL('sw-video.js', RACINE), { updateViaCache: 'none' });
    const delai = new Promise((r) => setTimeout(r, 4000));
    const inscrit = await Promise.race([sw.ready, delai]);
    if (inscrit && !sw.controller) { // page rechargée sans le cache : le service worker doit la reprendre
      const repris = new Promise((r) => sw.addEventListener('controllerchange', r, { once: true }));
      inscrit.active.postMessage({ type: 'prendre' });
      await Promise.race([repris, delai]);
    }
    return Boolean(sw.controller);
  } catch {
    return false;
  }
}

const typeVideo = (nom) => (/\.webm$/i.test(nom) ? 'video/webm' : 'video/mp4');

export const urlFlux = (fichier) => new URL(
  `flux-video/${fichier.id}?${new URLSearchParams({ taille: fichier.size, type: typeVideo(fichier.name) })}`, RACINE,
).href;

/** Vidéo entière en mémoire : le secours quand la lecture progressive est impossible. */
export const urlComplete = async (fichier, octets, surProgres) => URL.createObjectURL(
  await octets.tout(typeVideo(fichier.name), surProgres),
);
