// Comparaison de deux fichiers d'un élève, côte à côte ou au volet. Images ou vidéos.
// Chaque fichier se change depuis son nom, posé sur l'image. Les commentaires vont sur le
// fichier « après ». Pas de dessin ici.

import { h, vider, raccourcisInactifs } from './dom.js';
import { boutonIcone, icone, menu, segmente } from './charte.js';
import { urlImage, estVideo } from './drive.js';
import { creerLecteurDouble } from './lecteur-double.js';
import { creerPanneauVideo } from './panneau-video.js';
import { sansPrefixe } from './livraison.js';
import { avertissement } from './choix-comparaison.js';

const CLE_MODE = 'comparaison:mode';
const COTE = 'cote-a-cote';
const VOLET = 'volet';
const SEUIL_GLISSER = 5; // px : en deçà, c'est un clic (lecture / pause)
const PAS_VOLET = 0.05; // flèches, poignée sélectionnée au clavier

const lireMode = () => { try { return localStorage.getItem(CLE_MODE) === VOLET ? VOLET : COTE; } catch { return COTE; } };

/**
 * @param tete      élément au-dessus de l'image : mode, fichiers, inversion, fermeture
 * @param groupes   [{ chemin, fichiers }] : les fichiers comparables, par dossier
 * @param changer   (role 'avant' | 'apres', id) => void : rouvre avec un autre fichier
 * @param inverser  () => void : rouvre dans l'autre sens
 * @param quitter   () => void
 */
export function ouvrirComparaison(zone, {
  prof, eleve, exercice, avant, apres, groupes, tete, zoneCommentaires, avis, montrerPanneau, changer, inverser, quitter,
}) {
  let detruit = false;
  let panneau = null;
  let double = null;
  const video = estVideo(apres.name);

  // --- Construction ---------------------------------------------------------
  const note = h('span', { class: 'cmp-note', role: 'status' });
  const modes = segmente({
    libelle: 'Comparer', petit: true, valeur: null, surChoix: choisirMode,
    options: [[COTE, 'Côte à côte'], [VOLET, 'Volet']].map(([id, libelle]) => ({ id, libelle, titre: 'M pour basculer' })),
  });
  const fermer = boutonIcone('fermer', 'Quitter la comparaison', quitter);
  fermer.id = 'btn-fermer';
  fermer.title += ' (Échap)';
  const cadre = (role, contenu) => h('div', { class: `cmp-cadre cmp-${role}` }, contenu);
  const etiquette = (role, mot, f) => {
    const choix = menu({
      libelle: `${mot} · ${sansPrefixe(f.name, eleve)}`, classe: 'hz-btn hz-btn-sm', aGauche: true,
      surChoix: (id) => { if (id !== f.id) changer(role, id); },
      options: groupes.flatMap((g) => [{ titre: g.chemin || 'Racine du dossier' }, ...g.fichiers.map((x) => ({ id: x.id, libelle: sansPrefixe(x.name, eleve), choisi: x.id === f.id }))]),
    });
    return h('div', { class: `cmp-etiquette cmp-etiquette-${role}`, title: `${f.chemin ? `${f.chemin}/` : ''}${f.name}` }, choix.element);
  };
  // Dans la barre, au-dessus de l'image : rien ne la cache. Avant ⇆ Après.
  vider(tete, modes.element,
    h('div', { class: 'cmp-fichiers' }, etiquette('avant', 'Avant', avant), boutonIcone('inverser', 'Inverser avant et après', inverser), etiquette('apres', 'Après', apres)),
    note, fermer);
  // Sur une ligne si tout y tient ; sinon les fichiers passent dessous, la fermeture reste en haut à droite.
  const ranger = () => {
    tete.classList.remove('cmp-deux-lignes');
    if (tete.scrollWidth > tete.clientWidth + 1) tete.classList.add('cmp-deux-lignes');
  };
  const surveillance = new ResizeObserver(ranger);
  surveillance.observe(tete);
  document.fonts?.ready.then(() => { if (!detruit) ranger(); });

  const poignee = h('div', {
    class: 'hz-compare-handle', role: 'slider', tabindex: '0', 'aria-label': 'Position du volet', 'aria-valuemin': '0', 'aria-valuemax': '100',
  }, h('span', { class: 'hz-compare-knob' }, icone('gauche', 14), icone('droite', 14)));

  let contenus;
  if (video) {
    double = creerLecteurDouble({
      fichierAvant: avant,
      fichierApres: apres,
      cadence: exercice?.cadence,
      surEvenement: (type) => {
        panneau?.surEvenement(type);
        if (type === 'pret' && !detruit) note.textContent = avertissement(double.avant.reperes, double.apres.reperes);
      },
    });
    contenus = [double.avant.element, double.apres.element];
  } else {
    contenus = [avant, apres].map((f) => {
      const message = h('div', { class: 'vi-message vv-message' }, 'Chargement de l’image…');
      const image = h('img', { class: 'vv-video', alt: f.name, draggable: 'false' });
      urlImage(f.id).then(async (url) => {
        image.src = url;
        await image.decode();
        message.hidden = true;
      }).catch((err) => {
        message.textContent = err?.name === 'EncodingError'
          ? 'Image illisible : ce fichier n’est pas une image JPG ou PNG valide.'
          : `Impossible de charger l’image : ${err.message}`;
        message.classList.add('erreur');
      });
      return h('div', { class: 'vv-ecran' }, image, message);
    });
  }
  const scene = h('div', { class: `vv-scene cmp-scene ${video ? '' : 'cmp-images'}`, tabindex: '-1', 'aria-label': `Comparaison de ${avant.name} et ${apres.name}` },
    cadre('avant', contenus[0]), cadre('apres', contenus[1]), poignee);

  // --- Volet : toute l'image se tire ; sur une vidéo, un simple clic reste lecture / pause ----
  // Avant creerPanneauVideo, dont le clic ne doit pas suivre un geste.
  let part = 0.5;
  function placerVolet(ratio) {
    part = Math.min(1, Math.max(0, ratio));
    scene.style.setProperty('--volet', `${part * 100}%`);
    poignee.setAttribute('aria-valuenow', String(Math.round(part * 100)));
  }
  placerVolet(0.5);
  let geste = null; // { x, pointeur, tire }
  let vientDeTirer = false;
  const suivre = (ev) => {
    const r = scene.getBoundingClientRect();
    placerVolet((ev.clientX - r.left) / r.width);
  };
  scene.addEventListener('pointerdown', (ev) => {
    vientDeTirer = false;
    if (scene.dataset.mode !== VOLET || ev.button !== 0) return;
    geste = { x: ev.clientX, pointeur: ev.pointerId, tire: !video || Boolean(ev.target.closest('.hz-compare-handle')) };
    scene.setPointerCapture(ev.pointerId);
    if (!geste.tire) return;
    ev.preventDefault();
    suivre(ev);
  });
  scene.addEventListener('pointermove', (ev) => {
    if (!geste || ev.pointerId !== geste.pointeur) return;
    geste.tire ||= Math.abs(ev.clientX - geste.x) >= SEUIL_GLISSER;
    if (geste.tire) suivre(ev);
  });
  for (const fin of ['pointerup', 'pointercancel']) {
    scene.addEventListener(fin, () => {
      vientDeTirer = Boolean(geste?.tire);
      geste = null;
    });
  }
  scene.addEventListener('click', (ev) => {
    if (!vientDeTirer) return;
    vientDeTirer = false;
    ev.stopImmediatePropagation();
    scene.focus({ preventScroll: true });
  }, true);
  poignee.addEventListener('keydown', (ev) => {
    const sens = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
    if (!sens || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    ev.preventDefault(); // les flèches ne vont pas à la vidéo
    placerVolet(part + sens * PAS_VOLET);
  });

  function choisirMode(mode) {
    scene.dataset.mode = mode;
    modes.definir(mode);
    try { localStorage.setItem(CLE_MODE, mode); } catch { /* sans importance */ }
  }
  choisirMode(lireMode());

  if (video) panneau = creerPanneauVideo({ scene, lecteur: double, prof, eleve, exercice, fichier: apres, zone: zoneCommentaires, avis, montrerPanneau });
  vider(zone, h('div', { class: 'vv cmp', 'aria-live': 'off' },
    h('div', { class: 'cmp-ecran' }, scene),
    panneau?.bas));

  // --- Clavier ------------------------------------------------------------------
  function surTouche(ev) {
    if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey || ev.repeat || raccourcisInactifs(ev)) return;
    if (ev.key === 'm' || ev.key === 'M') choisirMode(scene.dataset.mode === VOLET ? COTE : VOLET);
    if (ev.key === 'Escape') { ev.preventDefault(); quitter(); }
  }
  document.addEventListener('keydown', surTouche);

  if (panneau) panneau.demarrer();
  else scene.focus({ preventScroll: true });

  return {
    idFichier: null, // ce n'est pas un fichier ouvert : « Actualiser » ne doit pas le remplacer
    comparaison: true,
    recharger: async () => panneau?.recharger(),
    changerExercice: async (x) => panneau?.changerExercice(x),
    attendre: async () => panneau?.attendre(),
    brouillon: () => panneau?.brouillon() ?? false,
    peutFermer: async () => panneau?.peutFermer() ?? true,
    detruire() {
      if (detruit) return;
      detruit = true;
      surveillance.disconnect();
      tete.classList.remove('cmp-deux-lignes');
      document.removeEventListener('keydown', surTouche);
      panneau?.detruire();
      double?.detruire();
    },
  };
}
