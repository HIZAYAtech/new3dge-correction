// Vue Tableau de l'écran Élève : tout le rendu d'un élève sur une grande surface, rangé par dossier
// dans l'ordre de l'arborescence. Rien n'est déplaçable ni enregistré : le Drive fait foi.
//
// Se déplacer : glisser, deux doigts sur le trackpad, flèches (Maj : plus loin).
// Zoomer : pincer, Ctrl + molette, + et −. F : tout voir. Double-clic ou Entrée : ouvrir le fichier.
import { h, vider, nomFichier, raccourcisInactifs } from './dom.js';
import { boutonIcone, icone, spinner } from './charte.js';

const L = 320; // carte, en pixels du plan
const H = 180;
const ECART_CARTES = 16;
const ECART_GROUPES = 96;
const MARGE = 64;
const HAUT = 64; // px à l'écran, gardés libres en haut : la capsule (12 + 40 + 12) ne cache aucun titre de dossier
const ZOOM_MIN = 0.05;
const ZOOM_MAX = 4;
const PAS = 80; // px à l'écran, par appui sur une flèche
const SEUIL_GLISSER = 4; // px avant qu'un appui devienne un déplacement

const TETE = 64; // titre d'un dossier, au-dessus de ses cartes

/** Colonnes d'un dossier : à peu près carré, plutôt large. */
const colonnesDe = (n) => Math.min(n, Math.max(1, Math.ceil(Math.sqrt(n * 1.8))));

/** Taille d'un dossier sur le plan. */
function tailleDe(n) {
  const c = colonnesDe(n);
  const rangs = Math.ceil(n / c);
  return { c, l: c * L + (c - 1) * ECART_CARTES, h: TETE + rangs * H + (rangs - 1) * ECART_CARTES };
}

/**
 * Les dossiers se suivent en lignes, dans l'ordre de l'arborescence. On essaie chaque largeur de ligne
 * possible et on garde celle qui montre tout le rendu le plus grand dans l'écran (lE × hE).
 */
function meilleureLargeur(tailles, lE, hE) {
  const essais = new Set();
  for (let i = 0; i < tailles.length; i++) {
    let s = -ECART_GROUPES;
    for (let j = i; j < tailles.length; j++) essais.add((s += tailles[j].l + ECART_GROUPES));
  }
  const min = Math.max(...tailles.map((t) => t.l));
  let meilleur = { zoom: -1, l: min };
  for (const largeur of essais) {
    if (largeur < min) continue;
    let x = -ECART_GROUPES;
    let rang = 0;
    let haut = -ECART_GROUPES;
    let large = 0;
    for (const t of tailles) {
      if (x + ECART_GROUPES + t.l > largeur) { haut += rang + ECART_GROUPES; x = -ECART_GROUPES; rang = 0; }
      x += ECART_GROUPES + t.l;
      rang = Math.max(rang, t.h);
      large = Math.max(large, x);
    }
    haut += rang + ECART_GROUPES;
    const zoom = Math.min(lE / (large + 2 * MARGE), hE / (haut + 2 * MARGE));
    if (zoom > meilleur.zoom + 1e-9) meilleur = { zoom, l: large };
  }
  return meilleur.l;
}

/**
 * @param zone     élément où dessiner (la place de la visionneuse)
 * @param groupes  () => [{ chemin, fichiers }] : relu à chaque recharger() ; null tant que le Drive n'est pas lu
 * @param etatDe   (fichier) => texte qui change quand le fichier change (nom, contenu, miniature)
 * @param classe   (fichier) => '' | 'de-exercice' | 'attenue'
 * @param image    (fichier, taille) => Node
 * @param nom      (fichier) => texte affiché au survol
 * @param video    (fichier) => booléen
 * @param ouvrir   (fichier) => ouvre le fichier en vue Image ou Séquence
 * @param fermer   () => ferme le tableau
 * @param depart   { tx, ty, zoom } : vue à reprendre (retour d'un fichier), sinon tout voir
 */
export function ouvrirTableau(zone, { titre, groupes, etatDe, classe, image, nom, video, ouvrir, fermer, depart = null }) {
  const etat = { tx: 0, ty: 0, zoom: 1, ajuste: true, choisi: null, geste: null };
  const plan = h('div', { class: 'tb-plan' });
  const scene = h('div', { class: 'tb-scene', tabindex: '0', role: 'application', 'aria-roledescription': 'tableau', 'aria-label': 'Tout le rendu : glisser pour se déplacer, pincer pour zoomer, double-clic pour ouvrir' }, plan);
  const bulle = h('div', { class: 'vignette-bulle', 'aria-hidden': 'true', hidden: true });
  const attente = h('p', { class: 'attente tb-attente', hidden: true });

  // --- Le nombre de fichiers en titre, au-dessus ; posés sur la surface, le zoom et la fermeture dans une capsule ---
  const lecture = h('span', { class: 'tb-zoom', 'aria-live': 'polite' });
  const compte = h('h2', { class: 'tb-titre', hidden: true });
  vider(titre, compte);
  const capsule = h('div', { class: 'sur-actions tb-outils hz-glass is-capsule', 'data-theme': 'dark' },
    boutonIcone('moins', 'Dézoomer (−)', () => zoomerCentre(1 / 1.25)),
    lecture,
    boutonIcone('plus', 'Zoomer (+)', () => zoomerCentre(1.25)),
    boutonIcone('ajuster', 'Tout voir (F)', () => ajuster()),
    h('span', { class: 'sur-filet', 'aria-hidden': 'true' }),
    Object.assign(boutonIcone('fermer', 'Fermer le tableau', fermer), { id: 'btn-fermer' }));
  vider(zone, h('div', { class: 'tb' }, scene, attente, h('div', { class: 'sur-image' }, h('div', { class: 'sur-gauche' }), capsule)), bulle);

  // --- Contenu -------------------------------------------------------------------------
  let dessine = null; // ce qui est à l'écran : rien n'est redessiné si rien n'a changé
  function dessiner() {
    const liste = groupes();
    const signature = liste && liste.map((g) => `${g.chemin}\n${g.fichiers.map((f) => `${f.id}|${etatDe(f)}|${classe(f)}`).join('\n')}`).join('\n\n');
    if (signature !== null && signature === dessine) return false;
    dessine = signature;
    if (!liste) {
      compte.textContent = '';
      compte.hidden = true;
      vider(plan);
      if (attente.hidden) { vider(attente, spinner(), 'Lecture du Drive…'); attente.hidden = false; }
      return true;
    }
    attente.hidden = true;
    const n = liste.reduce((s, g) => s + g.fichiers.length, 0);
    compte.textContent = `${n} fichier${n > 1 ? 's' : ''}`;
    compte.hidden = false;
    const r = scene.getBoundingClientRect();
    const tailles = liste.map((g) => tailleDe(g.fichiers.length));
    const largeur = tailles.length ? meilleureLargeur(tailles, r.width || 1600, (r.height || 1000) - HAUT) : L;
    plan.style.width = `${largeur + 2 * MARGE}px`;
    vider(plan, liste.map((g, i) => h('section', { class: 'tb-groupe', style: `width: ${tailles[i].l}px` },
      h('h3', null, g.chemin || 'Racine du dossier', ' ', h('span', null, g.fichiers.length)),
      h('div', { class: 'tb-cartes', style: `grid-template-columns: repeat(${tailles[i].c}, ${L}px)` },
        g.fichiers.map((f) => h('button', {
          type: 'button', class: `tb-carte ${classe(f)}${f.id === etat.choisi ? ' selectionne' : ''}`, 'data-fichier': f.id, 'aria-label': nom(f),
        }, h('span', { class: 'vignette-image' }, image(f, 640), video(f) ? h('span', { class: 'vignette-video hz-glass', 'data-theme': 'dark' }, icone('lecture', 32)) : null)))))));
    if (!n) plan.append(h('p', { class: 'discret' }, 'Aucun fichier livré.'));
    return true;
  }
  const fichierDe = (carte) => groupes().flatMap((g) => g.fichiers).find((f) => f.id === carte.dataset.fichier);

  // --- Vue ----------------------------------------------------------------------------
  function appliquer() {
    plan.style.transform = `translate(${etat.tx}px, ${etat.ty}px) scale(${etat.zoom})`;
    lecture.textContent = `${Math.round(etat.zoom * 100)} %`;
    bulle.hidden = true;
  }
  function ajuster() {
    const r = scene.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const l = plan.offsetWidth;
    const ht = plan.offsetHeight;
    etat.ajuste = true;
    if (!plan.childElementCount) return; // rien encore : on ajustera au dessin
    const hauteur = Math.max(1, r.height - HAUT);
    etat.zoom = Math.min(1, r.width / l, hauteur / ht);
    etat.tx = (r.width - l * etat.zoom) / 2;
    etat.ty = HAUT + Math.max(0, (hauteur - ht * etat.zoom) / 2);
    appliquer();
  }
  function zoomer(facteur, cx, cy) {
    const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, etat.zoom * facteur));
    const k = zoom / etat.zoom;
    etat.tx = cx - (cx - etat.tx) * k;
    etat.ty = cy - (cy - etat.ty) * k;
    etat.zoom = zoom;
    etat.ajuste = false;
    appliquer();
  }
  function zoomerCentre(facteur) {
    const r = scene.getBoundingClientRect();
    zoomer(facteur, r.width / 2, r.height / 2);
  }
  function deplacer(dx, dy) {
    etat.tx += dx;
    etat.ty += dy;
    etat.ajuste = false;
    appliquer();
  }
  /** Carte atteinte au clavier : amenée dans la vue si elle n'y est pas. */
  function montrer(carte) {
    const r = scene.getBoundingClientRect();
    const c = carte.getBoundingClientRect();
    const dx = c.left < r.left ? r.left - c.left + 24 : c.right > r.right ? r.right - c.right - 24 : 0;
    const dy = c.top < r.top ? r.top - c.top + 24 : c.bottom > r.bottom ? r.bottom - c.bottom - 24 : 0;
    if (dx || dy) deplacer(dx, dy);
  }
  function choisir(carte) {
    etat.choisi = carte?.dataset.fichier ?? null;
    for (const c of plan.querySelectorAll('.tb-carte')) c.classList.toggle('selectionne', c === carte);
  }

  // --- Souris et trackpad ----------------------------------------------------------------
  scene.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 && ev.button !== 1) return;
    etat.geste = { x: ev.clientX, y: ev.clientY, tx: etat.tx, ty: etat.ty, glisse: false, carte: ev.target.closest('.tb-carte') };
    if (ev.button === 1) ev.preventDefault();
  });
  scene.addEventListener('pointermove', (ev) => {
    const g = etat.geste;
    if (!g) { survoler(ev.target.closest('.tb-carte')); return; }
    const dx = ev.clientX - g.x;
    const dy = ev.clientY - g.y;
    if (!g.glisse && Math.hypot(dx, dy) < SEUIL_GLISSER) return;
    if (!g.glisse) { // capturé seulement maintenant : un simple clic, un double-clic gardent leur carte
      g.glisse = true;
      scene.setPointerCapture(ev.pointerId);
      scene.classList.add('tb-saisi');
      bulle.hidden = true;
    }
    etat.tx = g.tx + dx;
    etat.ty = g.ty + dy;
    etat.ajuste = false;
    appliquer();
  });
  const finGeste = () => {
    const g = etat.geste;
    etat.geste = null;
    scene.classList.remove('tb-saisi');
    if (g && !g.glisse) choisir(g.carte);
  };
  scene.addEventListener('pointerup', finGeste);
  scene.addEventListener('dragstart', (ev) => ev.preventDefault());
  scene.addEventListener('pointercancel', () => { etat.geste = null; scene.classList.remove('tb-saisi'); });
  scene.addEventListener('pointerleave', () => { if (!etat.geste) bulle.hidden = true; });
  // Un clic choisit (pointerup) ; le double-clic, Entrée ou Espace ouvrent.
  scene.addEventListener('dblclick', (ev) => {
    const carte = ev.target.closest('.tb-carte');
    if (carte) ouvrir(fichierDe(carte));
  });
  let pince = false; // Safari : pincement en cours, ses molettes éventuelles sont ignorées
  scene.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const echelle = ev.deltaMode === 1 ? 16 : 1;
    if (ev.ctrlKey || ev.metaKey) { // pincement du trackpad, ou Ctrl + molette
      if (pince) return;
      const r = scene.getBoundingClientRect();
      zoomer(Math.exp(-ev.deltaY * echelle * 0.01), ev.clientX - r.left, ev.clientY - r.top);
    } else {
      deplacer(-ev.deltaX * echelle, -ev.deltaY * echelle);
    }
  }, { passive: false });
  // Safari : le pincement arrive en « gesture », pas en molette.
  let zoomGeste = 1;
  scene.addEventListener('gesturestart', (ev) => { ev.preventDefault(); pince = true; zoomGeste = etat.zoom; });
  scene.addEventListener('gesturechange', (ev) => {
    ev.preventDefault();
    const r = scene.getBoundingClientRect();
    zoomer((zoomGeste * ev.scale) / etat.zoom, ev.clientX - r.left, ev.clientY - r.top);
  });
  scene.addEventListener('gestureend', (ev) => { ev.preventDefault(); pince = false; });

  /** Le nom du fichier, aussitôt, au-dessus de la carte survolée. */
  function survoler(carte) {
    if (!carte) { bulle.hidden = true; return; }
    vider(bulle, nomFichier(carte.getAttribute('aria-label')));
    bulle.hidden = false;
    const c = carte.getBoundingClientRect();
    const r = scene.getBoundingClientRect();
    bulle.style.left = `${Math.max(r.left, c.left)}px`;
    bulle.style.top = `${Math.max(r.top + 4, c.top - bulle.offsetHeight - 6)}px`;
  }

  // --- Clavier -------------------------------------------------------------------------
  function surTouche(ev) {
    if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey || raccourcisInactifs(ev)) return;
    if (ev.target.closest?.('.cote, .hz-menu-pop')) return; // grille, calques : leurs propres touches
    const carte = ev.target.closest?.('.tb-carte');
    if (carte && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); ouvrir(fichierDe(carte)); return; }
    const pas = ev.shiftKey ? PAS * 4 : PAS;
    const fleche = { ArrowLeft: [pas, 0], ArrowRight: [-pas, 0], ArrowUp: [0, pas], ArrowDown: [0, -pas] }[ev.key];
    if (fleche) { ev.preventDefault(); deplacer(...fleche); return; }
    if (ev.key === '+' || ev.key === '=') { ev.preventDefault(); zoomerCentre(1.25); return; }
    if (ev.key === '-' || ev.key === '−') { ev.preventDefault(); zoomerCentre(1 / 1.25); return; }
    if (!ev.repeat && ev.key.toLowerCase() === 'f') ajuster();
  }
  document.addEventListener('keydown', surTouche);
  scene.addEventListener('focusin', (ev) => {
    const carte = ev.target.closest('.tb-carte');
    if (carte && ev.target.matches(':focus-visible')) { montrer(carte); choisir(carte); survoler(carte); }
  });

  const observateur = new ResizeObserver(() => { if (etat.ajuste) ajuster(); });

  /** Le Drive a changé, ou l'exercice : on redessine sans bouger la vue. */
  function recharger() {
    if (!dessiner()) return;
    if (etat.ajuste) ajuster();
    const c = etat.choisi && plan.querySelector(`[data-fichier="${CSS.escape(etat.choisi)}"]`);
    choisir(c || null);
  }

  dessiner();
  if (depart) Object.assign(etat, depart);
  if (etat.ajuste) ajuster();
  else appliquer();
  observateur.observe(scene);
  // Retour d'un fichier : le dernier regardé est marqué, et ramené dans la vue s'il en était sorti.
  const choisi = depart?.choisi && plan.querySelector(`[data-fichier="${CSS.escape(depart.choisi)}"]`);
  if (choisi) { choisir(choisi); montrer(choisi); }
  scene.focus({ preventScroll: true });

  return {
    tableau: true,
    /** Ce qu'il faut pour revenir au même endroit. */
    vue: () => ({ tx: etat.tx, ty: etat.ty, zoom: etat.zoom, ajuste: etat.ajuste, choisi: etat.choisi }),
    recharger,
    /** Lecture du Drive en cours : ce qui se passe, au milieu. */
    patienter(texte) {
      if (groupes()) return;
      vider(attente, spinner(), texte);
      attente.hidden = false;
    },
    attendre: () => Promise.resolve(), // rien à enregistrer
    changerExercice: recharger, // ses fichiers ressortent, les autres s'estompent
    detruire() {
      document.removeEventListener('keydown', surTouche);
      observateur.disconnect();
      bulle.remove();
    },
  };
}
