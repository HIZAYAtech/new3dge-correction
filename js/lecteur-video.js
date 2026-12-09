// Moteur de lecture d'une vidéo du Drive, image par image. Pas de boutons ici : voir
// panneau-video.js. La comparaison en fait tourner deux (lecteur-double.js).
//
// Le numéro d'image fait foi ; la vidéo est toujours amenée au MILIEU de cette image,
// pour qu'un commentaire renvoie exactement au même endroit partout.

import { h } from './dom.js';
import { octetsVideo } from './octets-video.js';
import { fluxDisponible, urlFlux, urlComplete } from './flux-video.js';
import { lireImages, PasUnMp4 } from './mp4.js';
import { reperesExacts, reperesFixes } from './temps-video.js';

const ILLISIBLE = 'Vidéo illisible : ce fichier n’est pas un MP4 (H.264) valide. Ouvrez-le dans le Drive pour vérifier, ou demandez un nouveau MP4.';

/**
 * @param cadence       celle de l'exercice, si le fichier ne dit pas la sienne
 * @param muet          sans le son
 * @param surEvenement  (type) : 'pret', 'echec', 'image', 'lecture', 'vitesse' ou 'fin'
 */
export function creerLecteur({ fichier, cadence, muet = false, surEvenement = () => {} }) {
  const etat = {
    image: 0,
    reperes: null, // correspondance temps ↔ images, connue une fois la vidéo prête
    cadenceDuFichier: false,
    enLecture: false,
    saut: null, // image visée par le saut en cours
    sautEnAttente: false,
    affichee: null, // image réellement à l'écran, quand le navigateur sait le dire
    essais: 0,
    horloge: null, // { media, instant } de la dernière image affichée (s, ms)
    urlLocale: null,
    detruit: false,
  };
  const octets = octetsVideo(fichier);

  const video = h('video', { class: 'vv-video', playsinline: true, preload: 'auto' });
  video.muted = muet;
  const message = h('div', { class: 'vi-message vv-message' }, 'Chargement de la vidéo…');
  const element = h('div', { class: 'vv-ecran' }, video, message);

  // --- Sauts --------------------------------------------------------------------
  // Un saut à la fois, le dernier demandé gagne. Le suivant attend que l'image du précédent
  // soit PEINTE : sinon Safari annonce le saut terminé mais l'écran reste figé.
  let minuterie = null;

  function viser() {
    if (etat.saut !== null) { etat.sautEnAttente = true; return; }
    etat.essais = 0;
    sauter(etat.image);
  }

  function sauter(k) {
    etat.sautEnAttente = false;
    etat.saut = k;
    clearTimeout(minuterie);
    minuterie = setTimeout(finirSaut, 3000); // sécurité : ne jamais rester bloqué
    video.currentTime = etat.reperes.milieu(k);
  }

  /** L'image du saut en cours est à l'écran, ou on renonce à l'attendre. */
  function finirSaut() {
    clearTimeout(minuterie);
    etat.saut = null;
    if (etat.detruit || !etat.reperes || !video.paused) return;
    if (etat.sautEnAttente) viser();
    else if (etat.affichee !== null && etat.affichee !== etat.image && etat.essais < 6) {
      // Pas la bonne image : passer par la voisine oblige le navigateur à redessiner.
      etat.essais += 1;
      sauter(etat.essais % 2 ? Math.min(Math.abs(etat.image - 1), etat.reperes.derniere) : etat.image);
    }
  }
  const imagePeinte = () => { if (etat.saut !== null && !video.seeking && etat.affichee === etat.saut) finirSaut(); };
  video.addEventListener('seeked', () => {
    if (etat.saut === null) return;
    clearTimeout(minuterie);
    minuterie = setTimeout(finirSaut, 100);
    imagePeinte();
  });

  /** Met en pause sur l'image k, exactement. */
  function allerA(k) {
    if (!etat.reperes) return;
    if (!video.paused) video.pause();
    etat.enLecture = false;
    etat.image = Math.max(0, Math.min(etat.reperes.derniere, k));
    surEvenement('image');
    viser();
  }

  /** Lit à partir de l'image annoncée (du début si on est à la fin). */
  function lire() {
    if (!etat.reperes) return;
    const aLaFin = etat.image >= etat.reperes.derniere;
    if (aLaFin) etat.image = 0;
    if (aLaFin || etat.saut !== null) sauter(etat.image);
    etat.enLecture = true;
    video.play().catch((err) => { if (err.name !== 'AbortError') console.warn(err); });
  }

  // --- Suivi de la lecture --------------------------------------------------------
  function suivre(t) {
    if (video.paused || video.seeking || !etat.reperes) return;
    etat.image = etat.reperes.imageA(t);
    surEvenement('image');
  }
  if (video.requestVideoFrameCallback) {
    const surImage = (maintenant, infos) => {
      if (etat.detruit) return;
      etat.horloge = { media: infos.mediaTime, instant: infos.expectedDisplayTime || maintenant };
      if (etat.reperes) etat.affichee = etat.reperes.imageA(infos.mediaTime);
      suivre(infos.mediaTime);
      imagePeinte();
      video.requestVideoFrameCallback(surImage);
    };
    video.requestVideoFrameCallback(surImage);
  } else {
    video.addEventListener('timeupdate', () => {
      etat.horloge = { media: video.currentTime, instant: performance.now() };
      suivre(video.currentTime);
    });
  }
  for (const ev of ['play', 'pause', 'ended']) video.addEventListener(ev, () => surEvenement('lecture'));
  video.addEventListener('ratechange', () => surEvenement('vitesse'));
  video.addEventListener('ended', () => {
    if (!etat.reperes || !etat.enLecture) return; // viser la dernière image le déclenche aussi
    etat.enLecture = false;
    etat.image = etat.reperes.derniere;
    surEvenement('image');
    surEvenement('fin');
  });
  const attendreImage = (attend) => { message.textContent = 'Chargement…'; message.hidden = !attend; };
  video.addEventListener('waiting', () => { if (etat.reperes) attendreImage(true); });
  for (const ev of ['canplay', 'playing', 'seeked']) video.addEventListener(ev, () => { if (etat.reperes) attendreImage(false); });

  // --- Chargement -------------------------------------------------------------------
  function echouer(texte) {
    if (etat.detruit) return;
    etat.reperes = null;
    message.hidden = false;
    message.textContent = texte;
    message.classList.add('erreur');
    surEvenement('echec');
  }

  const metadonneesLues = (url) => new Promise((ok, ko) => {
    video.addEventListener('loadedmetadata', ok, { once: true });
    video.addEventListener('error', ko, { once: true });
    video.src = url;
  });

  async function charger() {
    let infos = null;
    try {
      if (!octets.taille) throw new PasUnMp4();
      const [progressif, lues] = await Promise.all([
        fluxDisponible(),
        /\.webm$/i.test(fichier.name) ? null : lireImages(octets.lire, octets.taille),
      ]);
      infos = lues;
      if (etat.detruit) return;
      const complet = async () => {
        etat.urlLocale = await urlComplete(fichier, octets, (p) => { message.textContent = `Téléchargement de la vidéo… ${Math.round(p * 100)} %`; });
        if (!etat.detruit) await metadonneesLues(etat.urlLocale);
      };
      if (progressif) await metadonneesLues(urlFlux(fichier)).catch(() => (etat.detruit ? null : complet()));
      else await complet();
      if (etat.detruit) return;
    } catch (err) {
      echouer(err instanceof PasUnMp4 || err instanceof Event
        ? (octets.erreur ? `Impossible de charger la vidéo : ${octets.erreur.message}` : ILLISIBLE)
        : `Impossible de charger la vidéo : ${err.message}`);
      return;
    }
    if (!video.videoWidth) { echouer(ILLISIBLE); return; } // son seul, ou image non décodable
    let imageVue = video.readyState >= 2;
    video.addEventListener('loadeddata', () => { imageVue = true; }, { once: true });
    const surErreur = () => {
      if (octets.erreur) echouer(`Lecture interrompue : ${octets.erreur.message}. Rouvrez la vidéo pour réessayer.`);
      else echouer(imageVue ? 'Lecture interrompue. Rouvrez la vidéo pour réessayer.' : ILLISIBLE);
    };
    if (video.error) { surErreur(); return; }
    video.addEventListener('error', surErreur, { once: true });
    etat.cadenceDuFichier = Boolean(infos);
    etat.reperes = infos ? reperesExacts(infos.temps, infos.cadence) : reperesFixes(video.duration, cadence || 24);
    message.hidden = true;
    viser();
    surEvenement('pret');
  }
  charger();

  return {
    element,
    video,
    fichier,
    get reperes() { return etat.reperes; },
    get image() { return etat.image; },
    get cadenceDuFichier() { return etat.cadenceDuFichier; },
    get horloge() { return etat.horloge; },
    get enPause() { return video.paused; },
    get vitesse() { return video.playbackRate; },
    set vitesse(v) { video.defaultPlaybackRate = v; video.playbackRate = v; },
    get boucle() { return video.loop; },
    set boucle(b) { video.loop = b; },
    allerA,
    lire,
    basculer() { if (video.paused) lire(); else allerA(etat.image); },
    detruire() {
      etat.detruit = true;
      clearTimeout(minuterie);
      video.pause();
      video.removeAttribute('src');
      video.load();
      if (etat.urlLocale) URL.revokeObjectURL(etat.urlLocale);
    },
  };
}
