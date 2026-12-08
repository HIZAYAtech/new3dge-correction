// Visionneuse vidéo : lecture, image par image, commentaires posés sur une image précise.
//
// Le numéro d'image fait foi (etat.image) ; la vidéo est toujours amenée au MILIEU de
// cette image, pour qu'un commentaire renvoie exactement au même endroit partout.

import { h, vider, raccourcisInactifs, saisieEnCours } from './dom.js';
import { octetsVideo } from './octets-video.js';
import { fluxDisponible, urlFlux, urlComplete } from './flux-video.js';
import { lireImages, PasUnMp4 } from './mp4.js';
import { reperesExacts, reperesFixes, timecode } from './temps-video.js';
import {
  chargerCommentaires, creerCommentaire, modifierCommentaire, supprimerCommentaire, trier,
} from './commentaires-video.js';

const VITESSES = [0.25, 0.5, 1, 2];
const TEXTE_MAX = 2000;
const ILLISIBLE = 'Vidéo illisible : ce fichier n’est pas un MP4 (H.264) valide. Ouvre-le dans le Drive pour vérifier, ou demande un nouveau MP4.';
const BROUILLON = 'Ton commentaire n’est pas enregistré. Continuer et le perdre ?';

const dateCourte = (iso) => new Date(iso).toLocaleString('fr-FR', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

/**
 * Ouvre la visionneuse dans `zone`. `cadence` : celle de l'exercice, en secours.
 * @returns {{ idFichier, recharger, attendre, peutFermer, detruire }}
 */
export function ouvrirVisionneuseVideo(zone, { prof, eleve, fichier, cadence }) {
  const etat = {
    image: 0,
    reperes: null, // correspondance temps ↔ images, connue une fois la vidéo prête
    cadenceDuFichier: false,
    sautEnAttente: false,
    enLecture: false,
    saut: null, // image visée par le saut en cours
    affichee: null, // image réellement à l'écran, quand le navigateur sait le dire
    essais: 0,
    commentaires: [],
    saisie: null, // { image, commentaire? } pendant la rédaction
    urlLocale: null,
    detruit: false,
  };
  let file = Promise.resolve(); // enregistrement en cours

  // --- Construction ---------------------------------------------------------
  // Un bouton cliqué à la souris ne prend pas le focus : Espace et les flèches restent à la vidéo.
  const bouton = (props, ...enfants) => h('button', {
    type: 'button', class: 'secondaire', onmousedown: (ev) => ev.preventDefault(), ...props,
  }, ...enfants);

  const video = h('video', { class: 'vv-video', playsinline: true, preload: 'auto' });
  const message = h('div', { class: 'vi-message vv-message' }, 'Chargement de la vidéo…');
  const scene = h('div', { class: 'vv-scene', tabindex: '-1', 'aria-label': `Vidéo ${fichier.name}`, onclick: () => basculer() }, video, message);

  const avance = h('div', { class: 'vv-avance' });
  const tete = h('div', { class: 'vv-tete' });
  const marques = h('div', { class: 'vv-marques' });
  const barre = h('div', { class: 'vv-barre' }, h('div', { class: 'vv-piste' }, avance), marques, tete);

  const btnLecture = bouton({ title: 'Lecture / pause (Espace)', 'aria-label': 'Lecture', onclick: () => basculer() }, '▶');
  const btnsVitesse = VITESSES.map((v) => bouton({ 'data-vitesse': v, title: `Vitesse × ${v}`, onclick: () => choisirVitesse(v) }, String(v)));
  const btnBoucle = bouton({ title: 'Lire en boucle (L)', 'aria-pressed': 'false', onclick: () => basculerBoucle() }, 'Boucle');
  const btnCommenter = bouton({ class: 'vv-commenter', title: 'Commenter cette image (C)', onclick: () => rediger() }, 'Commenter (C)');
  const compteur = h('span', { class: 'vv-compteur' }, '—');
  const commandes = h('div', { class: 'vv-commandes' },
    h('div', { class: 'vi-groupe' },
      bouton({ title: 'Image précédente (←)', 'aria-label': 'Image précédente', onclick: () => allerA(etat.image - 1) }, '◂'),
      btnLecture,
      bouton({ title: 'Image suivante (→)', 'aria-label': 'Image suivante', onclick: () => allerA(etat.image + 1) }, '▸')),
    compteur,
    h('div', { class: 'vi-groupe', role: 'group', 'aria-label': 'Vitesse de lecture' }, btnsVitesse),
    btnBoucle,
    btnCommenter);

  const etiquetteSaisie = h('label', { class: 'vv-saisie-titre', for: 'vv-texte' });
  const texte = h('textarea', { id: 'vv-texte', class: 'grille-commentaire', rows: '2', maxlength: TEXTE_MAX });
  const btnEnregistrer = bouton({ class: '', onclick: () => enregistrer() }, 'Enregistrer');
  const formulaire = h('div', { class: 'vv-saisie', hidden: true },
    etiquetteSaisie, texte,
    h('div', { class: 'vv-saisie-actions' },
      btnEnregistrer,
      bouton({ onclick: () => annulerSaisie() }, 'Annuler'),
      h('span', { class: 'discret' }, 'Entrée enregistre · Maj+Entrée : à la ligne · Échap annule')));
  const etatEnregistrement = h('span', { class: 'vi-enregistrement', 'aria-live': 'polite' });
  const titreListe = h('h3', null, 'Commentaires');
  const liste = h('ol', { class: 'vv-liste' });

  vider(zone, h('div', { class: 'vv', 'aria-live': 'off' }, scene, barre, commandes,
    h('div', { class: 'vv-commentaires' },
      formulaire,
      h('div', { class: 'vv-liste-tete' }, titreListe, etatEnregistrement),
      liste)));

  // --- Affichage --------------------------------------------------------------
  const position = (k) => (etat.reperes.derniere ? `${(Math.min(k, etat.reperes.derniere) / etat.reperes.derniere) * 100}%` : '0%');

  function afficherImage() {
    if (!etat.reperes) return;
    const { derniere, cadence: c } = etat.reperes;
    compteur.replaceChildren(
      h('strong', { class: 'vv-timecode' }, timecode(etat.image, c)),
      ' · image ', h('strong', { class: 'vv-image' }, etat.image), ` / ${derniere}`,
      h('span', { class: 'discret' }, ` · ${String(c).replace('.', ',')} i/s${etat.cadenceDuFichier ? '' : ' (exercice)'}`));
    avance.style.width = position(etat.image);
    tete.style.left = position(etat.image);
    for (const el of liste.children) el.classList.toggle('actif', Number(el.dataset.image) === etat.image);
  }

  function afficherLecture() {
    btnLecture.textContent = video.paused ? '▶' : '❚❚';
    btnLecture.setAttribute('aria-label', video.paused ? 'Lecture' : 'Pause');
  }

  function afficherVitesse() {
    for (const b of btnsVitesse) b.setAttribute('aria-pressed', String(Number(b.dataset.vitesse) === video.playbackRate));
  }

  function afficherEnregistrement(t, erreur = false) {
    etatEnregistrement.textContent = t;
    etatEnregistrement.classList.toggle('erreur', erreur);
  }

  // --- Déplacement ------------------------------------------------------------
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
    afficherImage();
    viser();
  }

  function basculer() {
    if (!etat.reperes) return;
    if (!video.paused) { allerA(etat.image); return; }
    const aLaFin = etat.image >= etat.reperes.derniere;
    if (aLaFin) etat.image = 0;
    if (aLaFin || etat.saut !== null) sauter(etat.image); // partir de l'image annoncée
    etat.enLecture = true;
    video.play().catch((err) => { if (err.name !== 'AbortError') console.warn(err); });
  }

  function choisirVitesse(v) {
    video.playbackRate = v;
    video.defaultPlaybackRate = v;
    afficherVitesse();
  }

  function basculerBoucle() {
    video.loop = !video.loop;
    btnBoucle.setAttribute('aria-pressed', String(video.loop));
  }

  // Pendant la lecture : le numéro de l'image réellement affichée.
  function suivre(t) {
    if (video.paused || video.seeking || !etat.reperes) return;
    etat.image = etat.reperes.imageA(t);
    afficherImage();
  }
  if (video.requestVideoFrameCallback) {
    const surImage = (_, { mediaTime }) => {
      if (etat.detruit) return;
      if (etat.reperes) etat.affichee = etat.reperes.imageA(mediaTime);
      suivre(mediaTime);
      imagePeinte();
      video.requestVideoFrameCallback(surImage);
    };
    video.requestVideoFrameCallback(surImage);
  } else {
    video.addEventListener('timeupdate', () => suivre(video.currentTime));
  }
  for (const ev of ['play', 'pause', 'ended']) video.addEventListener(ev, afficherLecture);
  video.addEventListener('ended', () => {
    if (!etat.reperes || !etat.enLecture) return; // viser la dernière image le déclenche aussi
    etat.enLecture = false;
    etat.image = etat.reperes.derniere;
    afficherImage();
  });
  video.addEventListener('ratechange', afficherVitesse);
  const attendreImage = (attend) => { message.textContent = 'Chargement…'; message.hidden = !attend; };
  video.addEventListener('waiting', () => { if (etat.reperes) attendreImage(true); });
  for (const ev of ['canplay', 'playing', 'seeked']) video.addEventListener(ev, () => { if (etat.reperes) attendreImage(false); });

  // Barre de lecture : clic ou glisser.
  const allerSousPointeur = (ev) => {
    if (!etat.reperes) return;
    const r = barre.getBoundingClientRect();
    allerA(Math.round(Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)) * etat.reperes.derniere));
  };
  barre.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 || ev.target.closest('.vv-marque')) return;
    ev.preventDefault();
    barre.setPointerCapture(ev.pointerId);
    allerSousPointeur(ev);
  });
  barre.addEventListener('pointermove', (ev) => { if (barre.hasPointerCapture(ev.pointerId)) allerSousPointeur(ev); });

  // --- Commentaires -------------------------------------------------------------
  function afficherCommentaires() {
    titreListe.textContent = `Commentaires (${etat.commentaires.length})`;
    if (!etat.reperes) return; // les numéros d'image se placent une fois la vidéo prête
    const tc = (k) => timecode(k, etat.reperes.cadence);
    vider(liste, etat.commentaires.map((c) => h('li', { class: 'vv-commentaire', 'data-image': c.image },
      bouton({ class: 'vv-aller', title: `Aller à l’image ${c.image}`, onclick: () => allerA(c.image) },
        h('span', { class: 'vv-repere' }, `${tc(c.image)} · image ${c.image}`),
        h('span', { class: 'discret' }, `${c.profNom} · ${dateCourte(c.creeLe)}${c.modifie ? ' · modifié' : ''}`),
        h('span', { class: 'vv-texte' }, c.texte)),
      c.profId === prof.id ? h('div', { class: 'vv-actions' },
        bouton({ title: 'Modifier ce commentaire', onclick: () => rediger(c) }, 'Modifier'),
        bouton({ title: 'Supprimer ce commentaire', onclick: () => supprimer(c) }, 'Supprimer')) : null)));
    const parImage = new Map();
    for (const c of etat.commentaires) parImage.set(c.image, [...(parImage.get(c.image) ?? []), c]);
    vider(marques, [...parImage].map(([k, l]) => bouton({
      class: 'vv-marque',
      style: `left:${position(k)}`,
      title: `Image ${k}\n${l.map((c) => `${c.profNom} : ${c.texte}`).join('\n')}`,
      'aria-label': `Aller à l’image ${k}`,
      onclick: () => allerA(k),
    })));
    afficherImage();
  }

  const brouillon = () => Boolean(etat.saisie) && texte.value.trim() !== (etat.saisie.commentaire?.texte ?? '');

  function rediger(commentaire = null) {
    if (!etat.reperes) return;
    if (etat.saisie && !commentaire) { texte.focus(); return; } // déjà en cours de rédaction
    if (brouillon() && !window.confirm(BROUILLON)) return;
    allerA(commentaire ? commentaire.image : etat.image); // pause, sur l'image commentée
    etat.saisie = { image: etat.image, commentaire };
    etiquetteSaisie.textContent = `${commentaire ? 'Modifier le commentaire' : 'Commentaire'} — image ${etat.image} (${timecode(etat.image, etat.reperes.cadence)})`;
    texte.value = commentaire?.texte ?? '';
    formulaire.hidden = false;
    afficherEnregistrement('');
    texte.focus();
  }

  function fermerSaisie() {
    etat.saisie = null;
    texte.value = '';
    formulaire.hidden = true;
    scene.focus({ preventScroll: true });
  }

  function annulerSaisie() {
    if (brouillon() && !window.confirm('Abandonner ce commentaire ?')) { texte.focus(); return; }
    fermerSaisie();
  }

  function enregistrer() {
    const contenu = texte.value.trim();
    if (!etat.saisie || btnEnregistrer.disabled) return;
    if (!contenu) { texte.focus(); return; }
    const { image, commentaire } = etat.saisie;
    btnEnregistrer.disabled = true;
    texte.readOnly = true;
    afficherEnregistrement('Enregistrement…');
    file = (async () => {
      try {
        const c = commentaire
          ? await modifierCommentaire(commentaire.id, contenu)
          : await creerCommentaire({ driveFileId: fichier.id, eleveId: eleve.id, image, texte: contenu });
        etat.commentaires = trier([...etat.commentaires.filter((x) => x.id !== c.id), c]);
        fermerSaisie();
        afficherCommentaires();
        afficherEnregistrement('Enregistré ✓');
      } catch (err) {
        afficherEnregistrement(`Commentaire non enregistré : ${err.message}`, true); // le texte reste à l'écran
      } finally {
        btnEnregistrer.disabled = false;
        texte.readOnly = false;
      }
    })();
  }

  function supprimer(c) {
    if (!window.confirm(`Supprimer ce commentaire ?\n\n${c.texte}`)) return;
    afficherEnregistrement('Suppression…');
    file = (async () => {
      try {
        await supprimerCommentaire(c.id);
        etat.commentaires = etat.commentaires.filter((x) => x.id !== c.id);
        if (etat.saisie?.commentaire?.id === c.id) fermerSaisie();
        afficherCommentaires();
        afficherEnregistrement('Supprimé ✓');
      } catch (err) {
        afficherEnregistrement(`Commentaire non supprimé : ${err.message}`, true);
      }
    })();
  }

  texte.addEventListener('keydown', (ev) => {
    ev.stopPropagation(); // pendant la saisie, aucune touche ne remonte jusqu'aux raccourcis
    if (ev.isComposing) return;
    if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); enregistrer(); }
    if (ev.key === 'Escape') { ev.preventDefault(); annulerSaisie(); }
  });

  async function chargerLesCommentaires() {
    try {
      const recus = await chargerCommentaires(fichier.id);
      if (etat.detruit) return;
      etat.commentaires = recus;
      afficherCommentaires();
    } catch (err) {
      afficherEnregistrement(`Commentaires non chargés : ${err.message}`, true);
    }
  }

  // --- Clavier ------------------------------------------------------------------
  function surTouche(ev) {
    if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey || raccourcisInactifs(ev)) return;
    if (ev.code === 'Space' || ev.key === ' ') {
      if (ev.target.closest?.('button, a, summary')) return; // atteint au clavier : Espace l'active
      ev.preventDefault();
      if (!ev.repeat) basculer();
      return;
    }
    const sens = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
    if (sens && etat.reperes) {
      ev.preventDefault();
      allerA(etat.image + sens * (ev.shiftKey ? Math.round(etat.reperes.cadence) : 1));
      return;
    }
    if (ev.repeat) return;
    const touche = ev.key.toLowerCase();
    if (touche === 'c') { ev.preventDefault(); rediger(); } // sans preventDefault, le « c » s'écrirait dans le champ
    if (touche === 'l') basculerBoucle();
  }

  // Après un clic (note de la grille, vignette…), les flèches reviennent à la vidéo : sinon
  // elles changeraient la note qu'on vient de poser. Au clavier (Tab), le curseur les garde.
  const rendreFocus = (ev) => {
    if (ev.type === 'click' && ev.detail === 0) return; // clic déclenché au clavier
    setTimeout(() => {
      if (etat.detruit || document.querySelector('dialog[open]')) return;
      if (ev.type === 'click' && saisieEnCours(ev)) return;
      scene.focus({ preventScroll: true });
    });
  };
  const apresChoix = (ev) => { if (ev.target.matches?.('select')) rendreFocus(ev); };
  document.addEventListener('keydown', surTouche);
  document.addEventListener('click', rendreFocus);
  document.addEventListener('change', apresChoix);
  const avantDepart = (ev) => { if (brouillon() || btnEnregistrer.disabled) { ev.preventDefault(); ev.returnValue = ''; } };
  window.addEventListener('beforeunload', avantDepart);

  // --- Chargement ---------------------------------------------------------------
  const octets = octetsVideo(fichier);

  function echouer(t) {
    if (etat.detruit) return;
    etat.reperes = null;
    message.hidden = false;
    message.textContent = t;
    message.classList.add('erreur');
    commandes.hidden = true;
    barre.hidden = true;
  }

  const metadonneesLues = (url) => new Promise((ok, ko) => {
    video.addEventListener('loadedmetadata', ok, { once: true });
    video.addEventListener('error', ko, { once: true });
    video.src = url;
  });

  async function charger() {
    afficherVitesse();
    scene.focus({ preventScroll: true });
    chargerLesCommentaires();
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
    etat.cadenceDuFichier = Boolean(infos);
    etat.reperes = infos ? reperesExacts(infos.temps, infos.cadence) : reperesFixes(video.duration, cadence || 24);
    message.hidden = true;
    let imageVue = video.readyState >= 2;
    video.addEventListener('loadeddata', () => { imageVue = true; }, { once: true });
    const surErreur = () => {
      if (octets.erreur) echouer(`Lecture interrompue : ${octets.erreur.message}. Rouvre la vidéo pour réessayer.`);
      else echouer(imageVue ? 'Lecture interrompue. Rouvre la vidéo pour réessayer.' : ILLISIBLE);
    };
    if (video.error) { surErreur(); return; }
    video.addEventListener('error', surErreur, { once: true });
    viser();
    afficherCommentaires();
    afficherImage();
  }

  charger();

  return {
    idFichier: fichier.id,
    recharger: () => chargerLesCommentaires(),
    /** Promesse résolue quand l'enregistrement en cours est terminé. */
    attendre: () => file,
    /** Faux si un commentaire non enregistré doit être gardé (le prof a refusé de le perdre). */
    peutFermer() {
      if (!brouillon()) return true;
      if (!window.confirm(BROUILLON)) return false;
      fermerSaisie(); // pas de seconde question en quittant la page
      return true;
    },
    detruire() {
      etat.detruit = true;
      document.removeEventListener('keydown', surTouche);
      document.removeEventListener('click', rendreFocus);
      document.removeEventListener('change', apresChoix);
      window.removeEventListener('beforeunload', avantDepart);
      video.pause();
      video.removeAttribute('src');
      video.load();
      if (etat.urlLocale) URL.revokeObjectURL(etat.urlLocale);
    },
  };
}
