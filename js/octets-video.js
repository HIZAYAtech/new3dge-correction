// Octets d'une vidéo du Drive, lus par morceaux et gardés en mémoire pour la page :
// relire, boucler ou revenir en arrière ne retélécharge rien.

import { lirePlage } from './drive.js';

const MORCEAU = 2 * 1024 * 1024;
const AVANCE = 2; // morceaux lus d'avance
const FICHIERS_EN_MEMOIRE = 3;
const lecteurs = new Map(); // id → lecteur, du plus ancien au plus récent

/** Lecteur d'octets d'un fichier du Drive (le même tant qu'il reste en mémoire). */
export function octetsVideo(fichier) {
  const taille = Number(fichier.size) || 0;
  let lecteur = lecteurs.get(fichier.id);
  if (lecteur?.taille !== taille) lecteur = creer(fichier.id, taille); // jamais lue, ou remplacée sur le Drive
  lecteurs.delete(fichier.id);
  lecteurs.set(fichier.id, lecteur);
  while (lecteurs.size > FICHIERS_EN_MEMOIRE) lecteurs.delete(lecteurs.keys().next().value);
  return lecteur;
}

export const octetsOuverts = (id) => lecteurs.get(id) ?? null;

function creer(id, taille) {
  const morceaux = new Map(); // numéro → Promise<Uint8Array>
  const nombre = Math.ceil(taille / MORCEAU);

  function morceau(i) {
    if (!morceaux.has(i)) {
      const promesse = lirePlage(id, i * MORCEAU, Math.min(taille, (i + 1) * MORCEAU) - 1);
      promesse.then(() => { lecteur.erreur = null; }, (err) => { lecteur.erreur = err; morceaux.delete(i); });
      morceaux.set(i, promesse);
    }
    return morceaux.get(i);
  }

  const lecteur = {
    taille,
    erreur: null, // dernière erreur de lecture, pour expliquer un échec du lecteur vidéo

    /** Octets à partir de `debut`, au plus jusqu'à `fin` (compris) : s'arrête au bout d'un morceau. */
    async suite(debut, fin) {
      const i = Math.floor(debut / MORCEAU);
      const demande = morceau(i);
      for (let k = i + 1; k <= i + AVANCE && k < nombre; k += 1) morceau(k).catch(() => {});
      return (await demande).slice(debut - i * MORCEAU, fin + 1 - i * MORCEAU);
    },

    /** Exactement les octets `debut` à `fin` (compris), bornés à la fin du fichier. */
    async lire(debut, fin) {
      const dernier = Math.min(fin, taille - 1);
      const resultat = new Uint8Array(Math.max(0, dernier - debut + 1));
      for (let p = debut; p <= dernier;) {
        const i = Math.floor(p / MORCEAU);
        const partie = (await morceau(i)).subarray(p - i * MORCEAU, dernier + 1 - i * MORCEAU);
        if (!partie.length) throw new Error('lecture incomplète du fichier');
        resultat.set(partie, p - debut);
        p += partie.length;
      }
      return resultat;
    },

    /** Fichier complet (si la lecture progressive n'est pas possible). */
    async tout(type, surProgres) {
      const parties = [];
      for (let i = 0; i < nombre; i += 1) {
        surProgres?.(i / nombre);
        if (i + 1 < nombre) morceau(i + 1).catch(() => {});
        parties.push(await morceau(i));
      }
      return new Blob(parties, { type });
    },
  };
  return lecteur;
}
