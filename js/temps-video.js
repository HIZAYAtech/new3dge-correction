// Correspondance entre le temps d'une vidéo et ses numéros d'image (la première est la 0).
// Fonctions pures, testées par tests/video.test.mjs.

/** Repères à partir des instants exacts des images. */
export function reperesExacts(temps, cadence) {
  const derniere = temps.length - 1;
  return {
    cadence,
    images: temps.length,
    derniere,
    /** Image affichée à l'instant t (dernière image commencée). */
    imageA(t) {
      let bas = 0;
      let haut = derniere;
      while (bas < haut) {
        const m = Math.ceil((bas + haut) / 2);
        if (temps[m] <= t + 0.001) bas = m; else haut = m - 1; // 1 ms : arrondis du navigateur
      }
      return bas;
    },
    /** Milieu de l'image k : viser le milieu évite de tomber sur la voisine par arrondi. */
    milieu(k) {
      const suivante = k < derniere ? temps[k + 1] : temps[k] + 1 / cadence;
      return (temps[k] + suivante) / 2;
    },
  };
}

/** Repères à cadence fixe, quand le fichier ne dit rien. */
export function reperesFixes(duree, cadence) {
  const n = Math.max(1, Math.round(duree * cadence));
  return reperesExacts(Array.from({ length: n }, (_, k) => k / cadence), cadence);
}

const deux = (n) => String(n).padStart(2, '0');

/** Timecode HH:MM:SS:II de l'image k. */
export function timecode(k, cadence) {
  const base = Math.max(1, Math.round(cadence));
  const s = Math.floor(k / base);
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60, k % base].map(deux).join(':');
}
