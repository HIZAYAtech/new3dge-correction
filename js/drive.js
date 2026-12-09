// Lecture du Drive avec un jeton temporaire en lecture seule (voir acces-drive.js).
//
// - Drive PARTAGÉ : chaque appel passe supportsAllDrives et includeItemsFromAllDrives.
// - Les dossiers demandés au même moment sont lus ensemble (une requête pour 40 dossiers) :
//   une quinzaine de requêtes pour toute la promo. Google bloque les réseaux qui en font trop.
// - Cache de session (sessionStorage) partagé par Promo et Élève : on ne relit le
//   Drive que sur « Actualiser », dans un nouvel onglet, ou au bout de DUREE_CACHE : la
//   liste contient les liens des vignettes, que Google coupe au bout de quelques heures.

import { DRIVE_API } from './config.js';
import { jetonDrive } from './acces-drive.js';

const CHAMPS = 'nextPageToken,files(id,name,mimeType,size,modifiedTime,webViewLink,thumbnailLink,parents)';
const TYPE_DOSSIER = 'application/vnd.google-apps.folder';
const MAX_PARALLELE = 12;
const DOSSIERS_PAR_REQUETE = 40;
const ATTENTE_LOT = 15; // ms pendant lesquelles on regroupe les dossiers demandés
const CLE_CACHE = 'drive:v3:'; // v3 : liens de vignettes obtenus avec le jeton
const DUREE_CACHE = 30 * 60 * 1000; // bien moins que la vie d'un lien de vignette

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

/** Appel à l'API Drive : jeton, renouvellement s'il a expiré, réessai si Google limite le débit. */
async function appeler(chemin, params, entetes = {}) {
  const url = `${DRIVE_API}${chemin}?${new URLSearchParams({
    ...params, supportsAllDrives: 'true', includeItemsFromAllDrives: 'true',
  })}`;
  let jeton = await jetonDrive();
  let renouvele = false;
  for (let essai = 0; ; essai += 1) {
    let reponse;
    try {
      reponse = await avecLimite(() => fetch(url, { headers: { ...entetes, Authorization: `Bearer ${jeton}` } }));
    } catch {
      throw new ErreurDrive('Google ne répond pas : connexion coupée, ou réseau bloqué quelques heures par Google', 0);
    }
    if (reponse.ok) return reponse;
    if (reponse.status === 401 && !renouvele) {
      renouvele = true;
      jeton = await jetonDrive({ perime: jeton });
      continue;
    }
    const corps = await reponse.json().catch(() => ({}));
    const raison = corps?.error?.errors?.[0]?.reason;
    const reessayable = reponse.status === 429 || reponse.status >= 500
      || raison === 'rateLimitExceeded' || raison === 'userRateLimitExceeded';
    if (!reessayable || essai >= 4) {
      throw new ErreurDrive(corps?.error?.message || `Drive : erreur ${reponse.status}`, reponse.status);
    }
    await pause(400 * 2 ** essai + Math.random() * 300);
  }
}

// --- Contenu des dossiers ----------------------------------------------------
async function lireDossiers(ids) {
  const elements = [];
  let pageToken;
  do {
    const reponse = await appeler('', {
      q: `(${ids.map((id) => `'${id}' in parents`).join(' or ')}) and trashed=false`,
      fields: CHAMPS,
      pageSize: '1000',
      ...(pageToken ? { pageToken } : {}),
    });
    const page = await reponse.json();
    elements.push(...(page.files ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return elements;
}

let lot = null; // dossiers demandés, en attente d'être lus ensemble

async function traiterLot(demandes) {
  try {
    const elements = await lireDossiers([...new Set(demandes.map((d) => d.id))]);
    for (const { id, ok } of demandes) ok(elements.filter((e) => e.parents?.includes(id)));
  } catch (err) {
    // Un dossier introuvable ne doit pas emporter les autres : on les relit un par un.
    if (demandes.length > 1 && err.statut === 404) for (const d of demandes) traiterLot([d]);
    else for (const { ko } of demandes) ko(err);
  }
}

/** Contenu direct d'un dossier. */
export async function listerDossier(idDossier) {
  const elements = await new Promise((ok, ko) => {
    if (!lot) {
      lot = [];
      setTimeout(() => {
        const demandes = lot;
        lot = null;
        for (let i = 0; i < demandes.length; i += DOSSIERS_PAR_REQUETE) traiterLot(demandes.slice(i, i + DOSSIERS_PAR_REQUETE));
      }, ATTENTE_LOT);
    }
    lot.push({ id: idDossier, ok, ko });
  });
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
/** Vrai si une lecture du Drive est assez récente pour que ses liens de vignettes soient bons. */
export const cacheValable = (lu, maintenant = Date.now()) => {
  const age = maintenant - lu;
  return age >= 0 && age < DUREE_CACHE;
};

function lireCache(idDossier) {
  try {
    const entree = JSON.parse(sessionStorage.getItem(CLE_CACHE + idDossier));
    if (entree && cacheValable(entree.lu)) return entree;
    sessionStorage.removeItem(CLE_CACHE + idDossier);
  } catch { /* cache illisible : on relit le Drive */ }
  return null;
}

/**
 * Arbre d'un dossier élève, depuis le cache de session si possible.
 * @returns {Promise<{ lu: number, arbre: object }>}  lu = horodatage de la lecture Drive
 */
export async function arbreEleve(idDossier, { forcer = false } = {}) {
  if (!forcer) {
    const enCache = lireCache(idDossier);
    if (enCache) return enCache;
    if (enCours.has(idDossier)) return enCours.get(idDossier); // déjà demandé (lecture préparée)
  }
  const lecture = lireArbre(idDossier).then((arbre) => {
    const entree = { lu: Date.now(), arbre };
    try {
      sessionStorage.setItem(CLE_CACHE + idDossier, JSON.stringify(entree));
    } catch {
      // Cache plein : on continue sans mettre en cache.
    }
    return entree;
  }).finally(() => { if (enCours.get(idDossier) === lecture) enCours.delete(idDossier); });
  enCours.set(idDossier, lecture);
  return lecture;
}
const enCours = new Map(); // dossier → lecture en cours

/** Vrai si l'arbre de ce dossier est déjà lu (aucune attente à l'affichage). */
export const arbreEnCache = (idDossier) => Boolean(lireCache(idDossier));

/** Lit à l'avance le dossier d'un élève qu'on va probablement ouvrir. Sans effet s'il est déjà lu. */
export function preparerEleve(eleve) {
  if (eleve?.drive_folder_id) arbreEleve(eleve.drive_folder_id).catch(() => {});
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
  const reponse = await appeler(`/${idFichier}`, { alt: 'media' });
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

/** Fichier remplacé sur le Drive : sa copie en mémoire ne vaut plus. */
export function oublierImage(idFichier) {
  images.get(idFichier)?.then((url) => URL.revokeObjectURL(url)).catch(() => {});
  images.delete(idFichier);
}

/** Octets `debut` à `fin` (compris) d'un fichier. */
export async function lirePlage(idFichier, debut, fin) {
  const reponse = await appeler(`/${idFichier}`, { alt: 'media' }, { Range: `bytes=${debut}-${fin}` });
  const octets = new Uint8Array(await reponse.arrayBuffer());
  return reponse.status === 206 ? octets : octets.slice(debut, fin + 1);
}

export const estImage = (nomFichier) => /\.(jpe?g|png)$/i.test(nomFichier);
export const estVideo = (nomFichier) => /\.(mp4|m4v|webm)$/i.test(nomFichier);

/** Lien de vignette (≈ 320 px). Il expire au bout de quelques heures : passer par vignettes.js. */
export const urlVignette = (fichier, taille = 320) => (fichier.thumbnailLink
  ? fichier.thumbnailLink.replace(/=s\d+$/, `=s${taille}`)
  : null);
