// Vignettes : Google coupe les liens de miniature au bout de quelques heures, sans prévenir.
// Une vignette refusée redemande un lien neuf, deux essais au plus, puis affiche l'extension.

import { h } from './dom.js';
import { urlVignette } from './drive.js';

const ESSAIS = 2; // après le premier échec
const DELAI_RELECTURE = 60 * 1000; // jamais plus d'une relecture du Drive par minute
const ATTENTE = 1500; // ms avant de retenter un lien neuf refusé (Google limite le débit)
const ATTENTE_RESEAU = 4000; // ms avant de relire le Drive s'il n'a pas répondu (Mac qui se réveille)

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param relire  () => Promise<object[]> : relit le Drive, renvoie les fichiers à jour.
 *                Un seul appel sert à toutes les vignettes en échec.
 * @returns {(fichier: object, taille: number, repli: Node) => Node}  image, ou repli
 */
export function fabriqueVignettes(relire) {
  let relecture = null; // Promise<Map id → fichier>
  let relueA = -Infinity;

  function liensNeufs() {
    if (!relecture || Date.now() - relueA > DELAI_RELECTURE) {
      relueA = Date.now();
      relecture = relire().then((fichiers) => new Map(fichiers.map((f) => [f.id, f])));
      relecture.catch(() => { relecture = null; }); // échec : la prochaine demande relira
    }
    return relecture;
  }

  return (fichier, taille, repli) => {
    const url = urlVignette(fichier, taille);
    if (!url) return repli;
    let refuse = url;
    let essais = 0;

    async function surErreur() {
      if (essais >= ESSAIS) { image.replaceWith(repli); return; }
      essais += 1;
      image.style.visibility = 'hidden'; // pas d'icône d'image cassée entre-temps
      let neuf = null;
      try {
        const f = (await liensNeufs()).get(fichier.id);
        neuf = f ? urlVignette(f, taille) : null;
      } catch {
        await pause(ATTENTE_RESEAU);
        surErreur();
        return;
      }
      if (!neuf) { image.replaceWith(repli); return; }
      if (neuf === refuse) await pause(ATTENTE);
      refuse = neuf;
      image.removeAttribute('src'); // sinon un lien identique ne serait pas redemandé
      image.src = neuf;
    }

    const image = h('img', {
      // `src` en DERNIER : Safari lance le chargement dès qu'il le lit, sans attendre
      // referrerpolicy, et Google refuse alors la miniature.
      alt: '', loading: 'lazy', referrerpolicy: 'no-referrer',
      onload: () => { image.style.visibility = ''; },
      onerror: surErreur,
      src: url,
    });
    return image;
  };
}
