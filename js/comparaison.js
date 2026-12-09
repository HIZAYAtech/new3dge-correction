// Comparaison de deux fichiers d'un élève, côte à côte ou au volet. Images ou vidéos.
// Les deux fichiers se changent depuis le menu « Choisir les fichiers… », posé sur l'image. Les commentaires vont sur le
// fichier « après ». Pas de dessin ici.

import { h, vider, nomFichier, raccourcisInactifs } from './dom.js';
import { boutonIcone, etat, icone, menu, ranger, segmenteSouple } from './charte.js';
import { urlImage, estVideo } from './drive.js';
import { creerLecteurDouble } from './lecteur-double.js';
import { creerPanneauVideo } from './panneau-video.js';
import { sansPrefixe } from './livraison.js';
import { ecarts } from './choix-comparaison.js';

const CLE_MODE = 'comparaison:mode';
const COTE = 'cote-a-cote';
const VOLET = 'volet';
const SEUIL_GLISSER = 5; // px : en deçà, c'est un clic (lecture / pause)
const PAS_VOLET = 0.05; // flèches, poignée sélectionnée au clavier

const lireMode = () => { try { return localStorage.getItem(CLE_MODE) === VOLET ? VOLET : COTE; } catch { return COTE; } };

/**
 * @param groupes   [{ chemin, fichiers }] : les fichiers comparables, par dossier
 * @param changer   (role 'avant' | 'apres', id) => void : rouvre avec un autre fichier
 * @param inverser  () => void : rouvre dans l'autre sens
 * @param quitter   () => void
 */
export function ouvrirComparaison(zone, {
  prof, eleve, exercice, avant, apres, groupes, zoneCommentaires, avis, montrerPanneau, changer, inverser, quitter, titre,
}) {
  let detruit = false;
  let panneau = null;
  let double = null;
  const video = estVideo(apres.name);

  // --- Construction ---------------------------------------------------------
  // Posé sur l'image, en haut : une capsule (Côte à côte / Volet, fichiers, inverser, fermer).
  // Les noms en titre, au-dessus de l'image, jamais dessus : avant à gauche, après au début de la moitié droite.
  const statut = h('span', { class: 'cmp-statut', role: 'status' }); // vidéos : écarts de cadence ou de durée
  const modes = segmenteSouple({
    libelle: 'Comparer', petit: true, valeur: null, surChoix: choisirMode,
    options: [[COTE, 'Côte à côte'], [VOLET, 'Volet']].map(([id, libelle]) => ({ id, libelle, titre: 'M pour basculer' })),
  });
  const fermer = boutonIcone('fermer', 'Quitter la comparaison', quitter);
  fermer.id = 'btn-fermer';
  fermer.title += ' (Échap)';
  const nomComplet = (f) => `${f.chemin ? `${f.chemin}/` : ''}${f.name}`;
  // Par dossier, sous un titre « Avant · DELIVERY » : chaque nom seul sur sa ligne, sans le préfixe de l'élève.
  const listes = () => [['avant', 'Avant', avant], ['apres', 'Après', apres]].flatMap(([role, mot, actuel], i) => [
    ...(i ? [{ separateur: true }] : []),
    ...groupes.flatMap((g) => [
      { titre: `${mot} · ${g.chemin || 'Racine du dossier'}` },
      ...g.fichiers.map((x) => ({ id: `${role}|${x.id}`, libelle: nomFichier(sansPrefixe(x.name, eleve)), choisi: x.id === actuel.id })),
    ]),
  ]);
  const choisirFichier = (id) => {
    if (id === 'inverser') { inverser(); return; }
    const [role, idFichier] = id.split('|');
    if (idFichier !== (role === 'avant' ? avant : apres).id) changer(role, idFichier);
  };
  const choixFichiers = menu({ libelle: 'Choisir les fichiers…', classe: 'hz-btn hz-btn-sm', options: listes(), surChoix: choisirFichier });
  const btnInverser = boutonIcone('inverser', 'Inverser avant et après', inverser);
  const plus = menu({ options: [{ id: 'inverser', libelle: 'Inverser avant et après', icone: 'inverser' }, { separateur: true }, ...listes()], surChoix: choisirFichier });
  plus.element.hidden = true;
  const capsule = h('div', { class: 'sur-actions cmp-actions hz-glass is-capsule', 'data-theme': 'dark' },
    modes.element, choixFichiers.element, btnInverser, plus.element, h('span', { class: 'sur-filet', 'aria-hidden': 'true' }), fermer);
  const bandeau = h('div', { class: 'sur-image' }, h('div', { class: 'sur-gauche' }), capsule);
  const cadre = (role, contenu) => h('div', { class: `cmp-cadre cmp-${role}` }, contenu);
  const etiquette = (f, cote) => h('h2', { class: `nom-fichier cmp-tag is-${cote}`, title: nomComplet(f) }, nomFichier(sansPrefixe(f.name, eleve)));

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
        if (type === 'pret' && !detruit) {
          const liste = ecarts(double.avant.reperes, double.apres.reperes);
          const detail = liste.map(({ mot, valeur }) => `${mot} : ${valeur}`);
          // Deux écarts et peu de place : un seul statut (étape du panneau vidéo), le détail au survol.
          const resume = liste.length > 1 ? h('span', { class: 'hz-status hz-status-warn cmp-resume', title: detail.join('\n') },
            h('span', { class: 'hz-status-dot', 'aria-hidden': 'true' }), 'Cadence et durée différentes') : null;
          vider(statut, ...liste.map(({ mot, valeur }, i) => Object.assign(etat('warn', mot, valeur), { title: detail[i] })), resume);
          panneau?.reranger();
        }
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

  if (video) panneau = creerPanneauVideo({ scene, lecteur: double, prof, eleve, exercice, fichier: apres, zone: zoneCommentaires, avis, montrerPanneau, statut });
  const ecran = h('div', { class: 'cmp-ecran' }, scene, bandeau);
  titre?.classList.add('cmp-titre');
  if (titre) vider(titre, etiquette(avant, 'left'), etiquette(apres, 'right'));
  vider(zone, h('div', { class: 'vv cmp', 'aria-live': 'off' }, ecran, panneau?.bas));
  // La place manque : fichiers et inversion dans « Plus d'options », puis le mode en menu déroulant.
  const rangement = ranger(capsule, [
    (oui) => { choixFichiers.element.hidden = oui; btnInverser.hidden = oui; plus.element.hidden = !oui; },
    (oui) => modes.enMenu(oui),
  ], ecran);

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
      rangement.arreter();
      document.removeEventListener('keydown', surTouche);
      panneau?.detruire();
      double?.detruire();
    },
  };
}
