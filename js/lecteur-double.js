// Deux vidéos lues ensemble, pour la comparaison. L'« après » mène : barre de lecture, numéros
// d'image, son. L'« avant » montre l'image du même INSTANT (les cadences peuvent différer).
// En pause : exact. En lecture : l'« avant » est recalé en continu.

import { creerLecteur } from './lecteur-video.js';

const ECART_FORT = 0.2; // s : au-delà, on saute au lieu d'ajuster la vitesse
const PERIME = 300; // ms sans nouvelle image de l'« avant » : sa pendule n'est plus fiable

/** Même interface que creerLecteur, plus `avant` et `apres`. */
export function creerLecteurDouble({ fichierAvant, fichierApres, cadence, surEvenement = () => {} }) {
  let enLecture = false;
  let boucle = false;
  let vitesse = 1;
  let dernierSaut = 0;

  const avant = creerLecteur({ fichier: fichierAvant, cadence, muet: true, surEvenement: (t) => { if (t === 'pret' || t === 'echec') surPret(t); } });
  const apres = creerLecteur({ fichier: fichierApres, cadence, surEvenement: surApres });

  const prets = () => Boolean(avant.reperes && apres.reperes);

  function surPret(type) {
    if (type === 'echec' || prets()) surEvenement(type);
  }

  /** Image de l'« avant » à l'instant de l'image k de l'« après ». */
  const correspondante = (k) => avant.reperes.imageA(apres.reperes.milieu(k));
  const avantFini = () => apres.reperes.milieu(apres.image) >= avant.reperes.milieu(avant.reperes.derniere) + 0.5 / avant.reperes.cadence;

  function allerA(k) {
    if (!prets()) return;
    enLecture = false;
    apres.allerA(k);
    avant.allerA(correspondante(apres.image));
    avant.video.playbackRate = vitesse;
  }

  function lire() {
    if (!prets()) return;
    if (apres.image >= apres.reperes.derniere) allerA(0);
    enLecture = true;
    apres.lire();
    if (!avantFini()) avant.lire();
  }

  function caler() {
    if (!enLecture || avant.enPause || apres.enPause || !avant.horloge || !apres.horloge) return;
    const a = avant.horloge;
    const b = apres.horloge;
    const retard = b.instant - a.instant;
    const ecart = a.media - b.media + (retard < PERIME ? (vitesse * retard) / 1000 : 0); // > 0 : l'« avant » est en avance
    const t = performance.now();
    if (Math.abs(ecart) > ECART_FORT) {
      if (t - dernierSaut < 800 || avant.video.seeking) return;
      dernierSaut = t;
      avant.video.playbackRate = vitesse;
      avant.video.currentTime = Math.min(apres.video.currentTime + 0.06 * vitesse, avant.video.duration);
      return;
    }
    // Moins d'une demi-image : rien. Sinon, un peu plus vite ou plus lentement.
    const tolerance = 0.5 / avant.reperes.cadence;
    const cible = Math.abs(ecart) < tolerance / (avant.video.playbackRate === vitesse ? 1 : 3)
      ? vitesse
      : vitesse * (1 - Math.max(-0.2, Math.min(0.2, ecart * 2.5)));
    if (Math.abs(avant.video.playbackRate - cible) > 0.005) avant.video.playbackRate = cible;
  }

  function surApres(type) {
    if (type === 'pret' || type === 'echec') { surPret(type); return; }
    if (type === 'vitesse') return; // annoncé par notre propre réglage
    if (type === 'image') caler();
    if (type === 'fin') {
      if (boucle) { allerA(0); lire(); return; }
      allerA(apres.reperes.derniere);
    }
    surEvenement(type);
  }

  return {
    avant,
    apres,
    get reperes() { return prets() ? apres.reperes : null; },
    get image() { return apres.image; },
    get cadenceDuFichier() { return apres.cadenceDuFichier; },
    get enPause() { return !enLecture; },
    get vitesse() { return vitesse; },
    set vitesse(v) { vitesse = v; apres.vitesse = v; avant.vitesse = v; surEvenement('vitesse'); },
    get boucle() { return boucle; },
    set boucle(b) { boucle = b; },
    allerA,
    lire,
    basculer() { if (enLecture) allerA(apres.image); else lire(); },
    detruire() { avant.detruire(); apres.detruire(); },
  };
}
