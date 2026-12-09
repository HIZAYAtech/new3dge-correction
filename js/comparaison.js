// Comparaison de deux fichiers d'un élève, côte à côte ou au volet. Images ou vidéos.
// Les commentaires vont sur le fichier « après ». Pas de dessin ici.

import { h, vider, raccourcisInactifs } from './dom.js';
import { urlImage, estVideo } from './drive.js';
import { creerLecteurDouble } from './lecteur-double.js';
import { creerPanneauVideo } from './panneau-video.js';
import { sansPrefixe } from './livraison.js';
import { avertissement } from './choix-comparaison.js';

const CLE_MODE = 'comparaison:mode';
const COTE = 'cote-a-cote';
const VOLET = 'volet';

const lireMode = () => { try { return localStorage.getItem(CLE_MODE) === VOLET ? VOLET : COTE; } catch { return COTE; } };

/**
 * @param quitter   () => void
 * @param inverser  () => void : rouvre la comparaison dans l'autre sens
 */
export function ouvrirComparaison(zone, { prof, eleve, exercice, avant, apres, quitter, inverser }) {
  let detruit = false;
  let panneau = null;
  let double = null;
  const video = estVideo(apres.name);

  // --- Construction ---------------------------------------------------------
  const bouton = (props, ...enfants) => h('button', {
    type: 'button', class: 'hz-btn hz-btn-sm', onmousedown: (ev) => ev.preventDefault(), ...props,
  }, ...enfants);
  const note = h('span', { class: 'cmp-note', role: 'status' });
  const btnsMode = [[COTE, 'Côte à côte'], [VOLET, 'Volet']].map(([mode, nom]) => bouton({ 'data-mode': mode, title: `${nom} (M pour basculer)`, onclick: () => choisirMode(mode) }, nom));
  const nomFichier = (role, f) => h('span', { class: 'cmp-nom', title: `${f.chemin}/${f.name}` }, h('strong', null, role), ' ', sansPrefixe(f.name, eleve));
  const cadre = (role, contenu) => h('div', { class: `cmp-cadre cmp-${role}` }, contenu);
  const poignee = h('div', { class: 'cmp-poignee', title: 'Glisser pour comparer' });

  let contenus;
  if (video) {
    double = creerLecteurDouble({
      fichierAvant: avant,
      fichierApres: apres,
      cadence: exercice?.cadence,
      surEvenement: (type) => {
        panneau?.surEvenement(type);
        if (type === 'pret') note.textContent = avertissement(double.avant.reperes, double.apres.reperes);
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

  if (video) panneau = creerPanneauVideo({ scene, lecteur: double, prof, eleve, exercice, fichier: apres });
  vider(zone, h('div', { class: 'vv cmp', 'aria-live': 'off' },
    h('div', { class: 'cmp-tete' },
      h('div', { class: 'cmp-noms' }, nomFichier('Avant', avant), bouton({ title: 'Inverser avant et après', 'aria-label': 'Inverser avant et après', onclick: inverser }, '⇄'), nomFichier('Après', apres)),
      note,
      h('div', { class: 'vi-groupe' }, btnsMode, bouton({ class: 'hz-btn hz-btn-sm cmp-quitter', title: 'Quitter la comparaison (Échap)', onclick: quitter }, 'Quitter'))),
    scene,
    panneau?.bas));

  // --- Modes --------------------------------------------------------------------
  function choisirMode(mode) {
    scene.dataset.mode = mode;
    for (const b of btnsMode) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    try { localStorage.setItem(CLE_MODE, mode); } catch { /* sans importance */ }
  }
  choisirMode(lireMode());

  const placerVolet = (ratio) => scene.style.setProperty('--volet', `${Math.min(1, Math.max(0, ratio)) * 100}%`);
  placerVolet(0.5);
  poignee.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    poignee.setPointerCapture(ev.pointerId);
  });
  poignee.addEventListener('pointermove', (ev) => {
    if (!poignee.hasPointerCapture(ev.pointerId)) return;
    const r = scene.getBoundingClientRect();
    placerVolet((ev.clientX - r.left) / r.width);
  });
  poignee.addEventListener('click', (ev) => ev.stopPropagation()); // glisser le volet ne lance pas la lecture

  // --- Clavier ------------------------------------------------------------------
  function surTouche(ev) {
    if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey || ev.repeat || raccourcisInactifs(ev)) return;
    if (ev.key === 'm' || ev.key === 'M') choisirMode(scene.dataset.mode === VOLET ? COTE : VOLET);
    if (ev.key === 'Escape') quitter();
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
    peutFermer: () => panneau?.peutFermer() ?? true,
    detruire() {
      if (detruit) return;
      detruit = true;
      document.removeEventListener('keydown', surTouche);
      panneau?.detruire();
      double?.detruire();
    },
  };
}
