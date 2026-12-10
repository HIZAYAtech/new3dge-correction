// Téléphone (portrait, moins de 700 px de large) : on y note ; la gestion reste sur ordinateur.
// Rien de ce module ne s'applique au-delà : sur ordinateur, l'écran ne change pas.
import { h } from './dom.js';
import { boutonIcone } from './charte.js';

export const TELEPHONE = matchMedia('(max-width: 699.98px)');
export const surTelephone = () => TELEPHONE.matches;

/** Sur téléphone, à la place d'un écran de gestion (Profs, Exercices) : une phrase, et rien d'autre. */
export function surOrdinateur(quoi) {
  return h('div', { class: 'sur-ordinateur' },
    h('p', { class: 'sur-ordinateur-titre' }, `${quoi} : disponible sur ordinateur`),
    h('p', { class: 'sur-ordinateur-texte' }, 'Sur téléphone, on note les élèves. La gestion se fait sur ordinateur.'),
    h('a', { class: 'hz-btn', href: 'accueil.html' }, 'Accueil'));
}

// --- Feuille de notation à trois crans ---------------------------------------------------
const CLE_CRAN = 'eleve:feuille';
const CRANS = ['reduite', 'mi', 'pleine'];
const lireCran = () => { try { const c = localStorage.getItem(CLE_CRAN); return CRANS.includes(c) ? c : 'mi'; } catch { return 'mi'; } };
const ecrireCran = (c) => { try { localStorage.setItem(CLE_CRAN, c); } catch { /* navigation privée */ } };

/**
 * La colonne de notation devient une feuille posée en bas : réduite (« Notation · 4 / 8 critères » et
 * élève précédent / suivant), à mi-hauteur (par défaut ; l'image reste visible au-dessus), ou pleine
 * (jusqu'au commentaire général). On la tire par sa poignée ; un tap sur la poignée l'ouvre ou la réduit.
 * Le cran est gardé d'un élève à l'autre.
 * @param travail  l'écran (classes feuille-…)
 * @param cote     la colonne de notation (#panneau-grille)
 * @param grille   la zone de notation, observée pour compter les critères notés
 * @param navigation { precedent, suivant, aller } : élèves voisins
 * @param surRegles  () => void : bouton « i », les règles de notation
 * @returns {{ poser, cran, zoneEtat }}  zoneEtat : sous « Notation · … », l'état des enregistrements
 */
export function installerFeuille(travail, cote, grille, { precedent, suivant, aller }, surRegles) {
  const compte = h('span', { class: 'feuille-compte' }, 'Notation');
  const zoneEtat = h('span', { class: 'feuille-etat' });
  const nav = (nomIcone, libelle, cible) => {
    const b = boutonIcone(nomIcone, cible ? `${libelle} : ${cible.nom} ${cible.prenom}` : libelle, () => aller(cible));
    b.disabled = !cible;
    return b;
  };
  const poignee = h('div', { class: 'feuille-poignee', 'aria-hidden': 'true' });
  const tete = h('div', { class: 'feuille-tete' }, poignee,
    h('button', { type: 'button', class: 'feuille-bascule', 'aria-label': 'Notation : ouvrir ou réduire' }, compte),
    zoneEtat,
    boutonIcone('info', 'Règles de notation', surRegles),
    h('span', { class: 'feuille-nav', role: 'group', 'aria-label': 'Changer d’élève' },
      nav('gauche', 'Élève précédent', precedent), nav('droite', 'Élève suivant', suivant)));
  cote.prepend(tete);

  let cran = lireCran();
  function poser(nouveau, garder = true) {
    cran = nouveau;
    for (const c of CRANS) travail.classList.toggle(`feuille-${c}`, c === cran);
    cote.style.removeProperty('height');
    tete.querySelector('.feuille-bascule').setAttribute('aria-expanded', String(cran !== 'reduite'));
    if (cran === 'reduite') cote.scrollTop = 0;
    if (garder) ecrireCran(cran);
  }
  poser(cran, false);

  // Critères notés : comptés dans la grille affichée (elle change d'exercice ou se recharge).
  const compter = () => {
    const tous = grille.querySelectorAll('.grille-critere');
    compte.textContent = tous.length ? `Notation · ${grille.querySelectorAll('.grille-critere.est-note').length} / ${tous.length} critères` : 'Notation';
  };
  new MutationObserver(compter).observe(grille, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  compter();

  // Tirer la feuille : elle suit le doigt, puis se pose sur le cran le plus proche (ou suit l'élan).
  let geste = null;
  const hauteurs = () => {
    const actuel = cote.getBoundingClientRect().height;
    const mesure = {};
    for (const c of CRANS) {
      travail.classList.add(`feuille-${c}`);
      for (const d of CRANS) if (d !== c) travail.classList.remove(`feuille-${d}`);
      cote.style.removeProperty('height');
      mesure[c] = cote.getBoundingClientRect().height;
    }
    poser(cran, false);
    cote.style.height = `${actuel}px`;
    return mesure;
  };
  tete.addEventListener('pointerdown', (ev) => {
    if (!surTelephone() || ev.target.closest('.feuille-nav, .hz-iconbtn')) return;
    geste = { y: ev.clientY, t: performance.now(), h0: cote.getBoundingClientRect().height, bouge: false, mesures: null, v: 0, dernier: [ev.clientY, performance.now()] };
    try { tete.setPointerCapture(ev.pointerId); } catch { /* doigt déjà levé */ }
  });
  tete.addEventListener('pointermove', (ev) => {
    if (!geste) return;
    const dy = ev.clientY - geste.y;
    if (!geste.bouge && Math.abs(dy) < 6) return;
    if (!geste.bouge) { geste.bouge = true; travail.classList.add('feuille-tiree'); geste.mesures = hauteurs(); } // mesurées sans transition
    const { reduite, pleine } = geste.mesures;
    cote.style.height = `${Math.min(pleine, Math.max(reduite, geste.h0 - dy))}px`;
    const maintenant = performance.now();
    geste.v = (ev.clientY - geste.dernier[0]) / Math.max(1, maintenant - geste.dernier[1]);
    geste.dernier = [ev.clientY, maintenant];
  });
  const finir = (ev) => {
    if (!geste) return;
    const g = geste;
    geste = null;
    travail.classList.remove('feuille-tiree');
    if (!g.bouge) { // tap : ouvre à mi-hauteur, ou réduit
      if (ev.type === 'pointerup') poser(cran === 'reduite' ? 'mi' : 'reduite');
      return;
    }
    const hauteur = cote.getBoundingClientRect().height;
    const m = g.mesures;
    let cible = CRANS.reduce((a, c) => (Math.abs(m[c] - hauteur) < Math.abs(m[a] - hauteur) ? c : a)); // le plus proche
    if (g.v > 0.5) cible = [...CRANS].reverse().find((c) => m[c] <= hauteur + 1) ?? 'reduite'; // élan vers le bas
    if (g.v < -0.5) cible = CRANS.find((c) => m[c] >= hauteur - 1) ?? 'pleine'; // élan vers le haut
    poser(cible);
  };
  tete.addEventListener('pointerup', finir);
  tete.addEventListener('pointercancel', finir);
  tete.querySelector('.feuille-bascule').addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    ev.preventDefault();
    poser(cran === 'reduite' ? 'mi' : cran === 'mi' ? 'pleine' : 'reduite');
  });
  return { poser, cran: () => cran, zoneEtat };
}

// --- Bande de miniatures, compteur ----------------------------------------------------------
/**
 * Sous l'image : les fichiers dans l'ordre, le courant marqué. Un tap en ouvre un.
 * @param fichiers [{ id, name }]  @param courant id  @param image (f) => élément de vignette
 */
export function remplirBande(bande, fichiers, courant, image, ouvrir) {
  bande.replaceChildren(...fichiers.map((f) => h('button', {
    type: 'button', class: `bande-item${f.id === courant ? ' selectionne' : ''}`, 'data-fichier': f.id,
    'aria-label': f.name, 'aria-current': f.id === courant ? 'true' : null, onclick: () => ouvrir(f.id),
  }, image(f))));
  const actif = bande.querySelector('.selectionne');
  if (actif) bande.scrollLeft = actif.offsetLeft - (bande.clientWidth - actif.offsetWidth) / 2;
}

/** « 3 / 12 », en capsule translucide sur l'image. */
export const compteur = (rang, total) => h('span', { class: 'vi-compteur hz-glass is-capsule', 'data-theme': 'dark' }, `${rang} / ${total}`);

/**
 * Glisser à gauche ou à droite sur un fichier qui n'est pas une image (vidéo, fichier illisible) :
 * fichier suivant ou précédent. L'image gère ses propres gestes (pincer, double tap, glisser, tap).
 */
export function installerGlisser(zone, surGlisser) {
  let depart = null;
  zone.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType !== 'touch' || !surTelephone() || ev.target.closest('button, input, textarea, [role=slider], .hz-range, .vv-commandes, .vv-frise, .sur-image')) return;
    depart = { x: ev.clientX, y: ev.clientY, t: performance.now(), dx: 0, dy: 0 };
  });
  // La dernière position connue : au relâchement, certains navigateurs tactiles donnent (0, 0).
  zone.addEventListener('pointermove', (ev) => { if (depart) { depart.dx = ev.clientX - depart.x; depart.dy = ev.clientY - depart.y; } });
  zone.addEventListener('pointerup', () => {
    if (!depart) return;
    const { dx, dy } = depart;
    const vite = performance.now() - depart.t < 700;
    depart = null;
    if (vite && Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) surGlisser(dx < 0 ? 1 : -1);
  });
  zone.addEventListener('pointercancel', () => { depart = null; });
}

