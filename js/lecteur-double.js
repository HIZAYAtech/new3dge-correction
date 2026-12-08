// Deux vidéos lues ensemble, pour la comparaison. L'« après » mène : barre de lecture, numéros
// d'image, son. L'« avant » montre l'image du même INSTANT (les cadences peuvent différer).
// En pause : exact. En lecture : la vidéo en avance attend l'autre, par micro-pauses. On ne touche
// ni à la vitesse ni à la position : Safari fige alors l'image jusqu'à plus d'une seconde.

import { creerLecteur } from './lecteur-video.js';

const PERIME = 300; // ms sans nouvelle image de l'« avant » : sa pendule n'est plus fiable
const RELEVES = 8; // mesures d'écart avant de décider (médiane)
const STABILISATION = 500; // ms à attendre après une reprise avant de mesurer
const ATTENTE_MAX = 3; // s
const reprises = { avant: 0, apres: 0 }; // s perdues par le navigateur à chaque reprise, apprises en cours de lecture

/** Même interface que creerLecteur, plus `avant` et `apres`. */
export function creerLecteurDouble({ fichierAvant, fichierApres, cadence, surEvenement = () => {} }) {
  let enLecture = false;
  let boucle = false;
  let vitesse = 1;
  let releves = [];
  let mesurerDes = 0;
  let correction = null; // dernière micro-pause : { qui, ecart, attente }
  let lancement = null; // lecture en cours ; change à chaque départ
  const avances = new Map(); // vitesse → s : l'« avant » part plus vite que l'« après », retenu par son son (apprises)

  const avant = creerLecteur({ fichier: fichierAvant, cadence, muet: true, surEvenement: (t) => { if (t === 'pret' || t === 'echec') surPret(t); } });
  const apres = creerLecteur({ fichier: fichierApres, cadence, surEvenement: surApres });

  // L'« avant » est muet : sans sa piste audio, Safari ne règle plus son départ sur l'horloge du
  // son, par pas de plusieurs images.
  const couperSonAvant = () => { for (const piste of avant.video.audioTracks ?? []) piste.enabled = false; };

  const prets = () => Boolean(avant.reperes && apres.reperes);

  function surPret(type) {
    couperSonAvant();
    if (type === 'echec' || prets()) surEvenement(type);
  }

  /** Image de l'« avant » à l'instant de l'image k de l'« après ». */
  const correspondante = (k) => avant.reperes.imageA(apres.reperes.milieu(k));
  const avantFini = () => apres.reperes.milieu(apres.image) >= avant.reperes.milieu(avant.reperes.derniere) + 0.5 / avant.reperes.cadence;

  function recommencerMesures(delai = STABILISATION) {
    releves = [];
    mesurerDes = performance.now() + delai;
  }

  function allerA(k) {
    if (!prets()) return;
    enLecture = false;
    correction = null;
    lancement = null;
    apres.allerA(k);
    avant.allerA(correspondante(apres.image));
  }

  function lire() {
    if (!prets()) return;
    if (apres.image >= apres.reperes.derniere) allerA(0);
    enLecture = true;
    correction = null;
    recommencerMesures();
    couperSonAvant();
    apres.lire();
    if (avantFini()) return;
    const celui = { vitesse, mesure: false };
    lancement = celui;
    const avance = avances.get(vitesse);
    if (!avance) avant.lire();
    else setTimeout(() => { if (lancement === celui) avant.lire(); }, avance * 1000);
  }

  /** À chaque image de l'« après » : mesure l'écart et, s'il se voit, fait attendre la vidéo en avance. */
  function caler() {
    if (!enLecture || avant.enPause || apres.enPause || !avant.horloge || !apres.horloge || performance.now() < mesurerDes) return;
    const retard = apres.horloge.instant - avant.horloge.instant;
    releves.push(avant.horloge.media - apres.horloge.media + (retard < PERIME ? (vitesse * retard) / 1000 : 0));
    if (releves.length < RELEVES) return;
    const ecart = releves.sort((x, y) => x - y)[RELEVES / 2]; // > 0 : l'« avant » est en avance
    releves = [];
    if (lancement && !lancement.mesure) {
      lancement.mesure = true; // premier relevé depuis le départ
      if (lancement.vitesse === vitesse) avances.set(vitesse, Math.max(0, Math.min(0.5, (avances.get(vitesse) ?? 0) + ecart / vitesse)));
    }
    if (correction) { // ce que la micro-pause a réellement coûté
      const obtenu = Math.abs(ecart - correction.ecart) / vitesse;
      reprises[correction.qui] = Math.max(0, Math.min(0.4, obtenu - correction.attente));
      correction = null;
    }
    const qui = ecart > 0 ? 'avant' : 'apres';
    const duree = Math.abs(ecart) / vitesse;
    // Moins d'une demi-image, ou moins que ce qu'une micro-pause ferait gagner : on laisse.
    if (Math.abs(ecart) < 0.6 / apres.reperes.cadence || duree < 0.6 * reprises[qui]) return;
    const attente = Math.min(ATTENTE_MAX, Math.max(0, duree - reprises[qui]));
    const celle = { qui, ecart, attente };
    correction = celle;
    const { video } = qui === 'avant' ? avant : apres;
    video.pause();
    setTimeout(() => { if (enLecture && correction === celle) video.play().catch(() => {}); }, attente * 1000);
    recommencerMesures(attente * 1000 + STABILISATION);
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
    set vitesse(v) { vitesse = v; correction = enLecture ? correction : null; recommencerMesures(); apres.vitesse = v; avant.vitesse = v; surEvenement('vitesse'); },
    get boucle() { return boucle; },
    set boucle(b) { boucle = b; },
    allerA,
    lire,
    basculer() { if (enLecture) allerA(apres.image); else lire(); },
    detruire() { avant.detruire(); apres.detruire(); },
  };
}
