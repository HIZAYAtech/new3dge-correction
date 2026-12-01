// Lecture du Drive LIVRAISON_VFX1 par clé API (lecture seule).
//
// - Drive PARTAGÉ : chaque appel passe supportsAllDrives et includeItemsFromAllDrives.
// - Avec une clé API, Drive n'accepte qu'UN dossier parent par requête : l'arbre
//   d'un élève coûte ~10 requêtes. Elles sont limitées à MAX_PARALLELE en même temps
//   et réessayées en cas de limite de débit.
// - Cache de session (sessionStorage) partagé par Promo et Élève : on ne relit le
//   Drive que sur « Actualiser » ou à l'ouverture d'un nouvel onglet.

import { GOOGLE_API_KEY } from './config.js';

const API = 'https://www.googleapis.com/drive/v3/files';
const CHAMPS = 'nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink,thumbnailLink)';
const TYPE_DOSSIER = 'application/vnd.google-apps.folder';
const MAX_PARALLELE = 24;
const CLE_CACHE = 'drive:v2:'; // v2 : avec les liens de vignettes

export class ErreurDrive extends Error {
  constructor(message, statut) {
    super(message);
    this.statut = statut;
  }
}

// --- Limiteur de requêtes simultanées -------------------------------------
let actives = 0;
const enAttente = [];

async function avecLimite(fn) {
  if (actives < MAX_PARALLELE) actives += 1;
  else await new Promise((reprendre) => enAttente.push(reprendre));
  try {
    return await fn();
  } finally {
    const suivante = enAttente.shift();
    if (suivante) suivante(); // la place passe directement à la suivante
    else actives -= 1;
  }
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function requete(params, essai = 0) {
  const url = `${API}?${new URLSearchParams({
    ...params,
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
    key: GOOGLE_API_KEY,
  })}`;
  // Referer complet (et pas seulement l'origine) : la clé est restreinte par domaine.
  const reponse = await avecLimite(() => fetch(url, { referrerPolicy: 'no-referrer-when-downgrade' }));
  if (reponse.ok) return reponse.json();

  const corps = await reponse.json().catch(() => ({}));
  const raison = corps?.error?.errors?.[0]?.reason;
  const reessayable = reponse.status === 429 || reponse.status >= 500
    || raison === 'rateLimitExceeded' || raison === 'userRateLimitExceeded';
  if (reessayable && essai < 4) {
    await pause(400 * 2 ** essai + Math.random() * 300);
    return requete(params, essai + 1);
  }
  throw new ErreurDrive(corps?.error?.message || `Drive : erreur ${reponse.status}`, reponse.status);
}

/** Contenu direct d'un dossier (toutes les pages). */
export async function listerDossier(idDossier) {
  const elements = [];
  let pageToken;
  do {
    const page = await requete({
      q: `'${idDossier}' in parents and trashed=false`,
      fields: CHAMPS,
      pageSize: '1000',
      ...(pageToken ? { pageToken } : {}),
    });
    elements.push(...(page.files ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return elements.sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));
}

/**
 * Arbre complet d'un dossier.
 * Nœud : { id, nom, chemin, dossiers: [nœud…], fichiers: [{ id, name, mimeType, size,
 * modifiedTime, webViewLink, chemin }] } ; `chemin` est relatif au dossier de départ.
 */
export async function lireArbre(idDossier, nom = '', chemin = '') {
  const elements = await listerDossier(idDossier);
  const sousDossiers = elements.filter((e) => e.mimeType === TYPE_DOSSIER);
  const fichiers = elements.filter((e) => e.mimeType !== TYPE_DOSSIER).map((f) => ({ ...f, chemin }));
  const dossiers = await Promise.all(
    sousDossiers.map((d) => lireArbre(d.id, d.name, chemin ? `${chemin}/${d.name}` : d.name)),
  );
  return { id: idDossier, nom, chemin, dossiers, fichiers };
}

// --- Cache de session -------------------------------------------------------
function lireCache(idDossier) {
  try {
    return JSON.parse(sessionStorage.getItem(CLE_CACHE + idDossier));
  } catch {
    return null;
  }
}

/**
 * Arbre d'un dossier élève, depuis le cache de session si possible.
 * @returns {Promise<{ lu: number, arbre: object }>}  lu = horodatage de la lecture Drive
 */
export async function arbreEleve(idDossier, { forcer = false } = {}) {
  if (!forcer) {
    const enCache = lireCache(idDossier);
    if (enCache) return enCache;
  }
  const entree = { lu: Date.now(), arbre: await lireArbre(idDossier) };
  try {
    sessionStorage.setItem(CLE_CACHE + idDossier, JSON.stringify(entree));
  } catch {
    // Cache plein : on continue sans mettre en cache.
  }
  return entree;
}

export function viderCache() {
  for (const cle of Object.keys(sessionStorage)) {
    if (cle.startsWith(CLE_CACHE)) sessionStorage.removeItem(cle);
  }
}

export function heureLecture(horodatage) {
  return new Date(horodatage).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

// --- Images (visionneuse) ---------------------------------------------------
// Le fichier est téléchargé (alt=media) puis affiché depuis la mémoire : il n'est
// jamais modifié. Les dernières images restent en mémoire pour la page en cours.
const IMAGES_EN_MEMOIRE = 8;
const images = new Map(); // id → Promise<string> (URL blob)

async function telechargerImage(idFichier) {
  const url = `${API}/${idFichier}?${new URLSearchParams({
    alt: 'media',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
    key: GOOGLE_API_KEY,
  })}`;
  const reponse = await avecLimite(() => fetch(url, { referrerPolicy: 'no-referrer-when-downgrade' }));
  if (!reponse.ok) {
    const corps = await reponse.json().catch(() => ({}));
    throw new ErreurDrive(corps?.error?.message || `Drive : erreur ${reponse.status}`, reponse.status);
  }
  return URL.createObjectURL(await reponse.blob());
}

/** URL locale (blob) d'une image du Drive. */
export function urlImage(idFichier) {
  if (images.has(idFichier)) {
    const enCours = images.get(idFichier);
    images.delete(idFichier);
    images.set(idFichier, enCours); // la plus récemment utilisée passe en dernier
    return enCours;
  }
  const promesse = telechargerImage(idFichier);
  promesse.catch(() => images.delete(idFichier));
  images.set(idFichier, promesse);
  while (images.size > IMAGES_EN_MEMOIRE) {
    const [plusAncienne, url] = images.entries().next().value;
    images.delete(plusAncienne);
    url.then((u) => URL.revokeObjectURL(u)).catch(() => {});
  }
  return promesse;
}

export const estImage = (nomFichier) => /\.(jpe?g|png)$/i.test(nomFichier);

/**
 * Vignette Drive (≈ 320 px). Ces liens expirent au bout de quelques heures :
 * prévoir un repli (onerror) ; « Actualiser » les renouvelle.
 */
export const urlVignette = (fichier, taille = 320) => (fichier.thumbnailLink
  ? fichier.thumbnailLink.replace(/=s\d+$/, `=s${taille}`)
  : null);
