// Formes d'annotation : géométrie et validation. Fonctions pures, testées sous Node.
//
// Coordonnées RELATIVES à l'image : x et y entre 0 et 1 (fraction de la largeur
// et de la hauteur). L'épaisseur et la taille du texte sont des fractions du PLUS
// GRAND CÔTÉ de l'image (même présence visuelle en paysage et en portrait). Le rendu
// est donc identique quels que soient le zoom, l'écran ou la résolution.

export const VERSION = 1;
export const TYPES = ['trait', 'fleche', 'rect', 'texte'];
export const EPAISSEUR = 0.004;
export const TAILLE_TEXTE = 0.025;
export const TEXTE_MAX = 500;

export const COULEURS = [
  { touche: '1', nom: 'Rouge', hex: '#ff3b30' },
  { touche: '2', nom: 'Orange', hex: '#ff9500' },
  { touche: '3', nom: 'Jaune', hex: '#ffcc00' },
  { touche: '4', nom: 'Vert', hex: '#34c759' },
  { touche: '5', nom: 'Bleu', hex: '#0a84ff' },
  { touche: '6', nom: 'Blanc', hex: '#ffffff' },
];

const arrondi = (v) => Math.round(v * 1e5) / 1e5;

/** Longueur de référence (pixels) pour l'épaisseur et la taille du texte : le plus grand côté. */
export const reference = (l, h) => Math.max(l, h);
const borner = (v) => Math.min(1, Math.max(0, v));

/** Position écran → coordonnées relatives à l'image (bornées à l'image). */
export function versRelatif(clientX, clientY, rectImage) {
  return [
    arrondi(borner((clientX - rectImage.left) / rectImage.width)),
    arrondi(borner((clientY - rectImage.top) / rectImage.height)),
  ];
}

/** Coordonnées relatives → pixels de l'image (largeur l, hauteur h). */
export const versPixels = ([x, y], l, h) => [x * l, y * h];

// Distance d'un point à un segment, dans un repère isotrope (y multiplié par le ratio h/l).
function distanceSegment(p, a, b, ratio) {
  const [px, py, ax, ay, bx, by] = [p[0], p[1] * ratio, a[0], a[1] * ratio, b[0], b[1] * ratio];
  const dx = bx - ax;
  const dy = by - ay;
  const long2 = dx * dx + dy * dy;
  const t = long2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / long2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Allège un tracé de pinceau (Ramer-Douglas-Peucker) sans changer sa forme visible.
 * @param ratio  hauteur / largeur de l'image (pour mesurer les distances sans déformation)
 */
export function simplifier(points, ratio = 1, tolerance = 0.0008) {
  if (points.length <= 2) return points.map(([x, y]) => [arrondi(x), arrondi(y)]);
  let indexMax = 0;
  let distMax = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const d = distanceSegment(points[i], points[0], points[points.length - 1], ratio);
    if (d > distMax) { distMax = d; indexMax = i; }
  }
  if (distMax <= tolerance) return [points[0], points[points.length - 1]].map(([x, y]) => [arrondi(x), arrondi(y)]);
  const gauche = simplifier(points.slice(0, indexMax + 1), ratio, tolerance);
  const droite = simplifier(points.slice(indexMax), ratio, tolerance);
  return [...gauche.slice(0, -1), ...droite];
}

/** Rectangle normalisé (x, y en haut à gauche) à partir de deux coins. */
export function rectangle(p1, p2) {
  return {
    x: arrondi(Math.min(p1[0], p2[0])),
    y: arrondi(Math.min(p1[1], p2[1])),
    l: arrondi(Math.abs(p2[0] - p1[0])),
    h: arrondi(Math.abs(p2[1] - p1[1])),
  };
}

/**
 * Pointe de flèche, en pixels de l'image : [pointe, côté gauche, côté droit].
 * Longueur proportionnelle à l'épaisseur, plafonnée à 40 % de la flèche.
 */
export function pointeFleche(de, a, l, h, epaisseur = EPAISSEUR) {
  const [x1, y1] = versPixels(de, l, h);
  const [x2, y2] = versPixels(a, l, h);
  const longueur = Math.hypot(x2 - x1, y2 - y1);
  const taille = Math.min(epaisseur * reference(l, h) * 5, longueur * 0.4);
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const ouverture = Math.PI / 7;
  return [
    [x2, y2],
    [x2 - taille * Math.cos(angle - ouverture), y2 - taille * Math.sin(angle - ouverture)],
    [x2 - taille * Math.cos(angle + ouverture), y2 - taille * Math.sin(angle + ouverture)],
  ];
}

/** Taille à l'écran (en fraction de largeur) sous laquelle un tracé est un simple clic. */
export function tropPetit(p1, p2, ratio = 1, seuil = 0.004) {
  return Math.hypot(p2[0] - p1[0], (p2[1] - p1[1]) * ratio) < seuil;
}

// --- Construction et validation du contenu enregistré ----------------------

export function contenuTrait(points, couleur) {
  return { v: VERSION, type: 'trait', couleur, epaisseur: EPAISSEUR, points };
}
export function contenuFleche(de, a, couleur) {
  return { v: VERSION, type: 'fleche', couleur, epaisseur: EPAISSEUR, de, a };
}
export function contenuRect(p1, p2, couleur) {
  return { v: VERSION, type: 'rect', couleur, epaisseur: EPAISSEUR, ...rectangle(p1, p2) };
}
export function contenuTexte(position, texte, couleur) {
  return { v: VERSION, type: 'texte', couleur, taille: TAILLE_TEXTE, x: position[0], y: position[1], texte: texte.trim() };
}

const estRelatif = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
const estPoint = (p) => Array.isArray(p) && p.length === 2 && p.every(estRelatif);
const estCouleur = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const estFraction = (v) => typeof v === 'number' && v > 0 && v < 0.2;

/** Vrai si un contenu lu ou à écrire est exploitable. Les contenus invalides sont ignorés à l'affichage. */
export function valider(c) {
  if (!c || typeof c !== 'object' || c.v !== VERSION || !TYPES.includes(c.type) || !estCouleur(c.couleur)) return false;
  switch (c.type) {
    case 'trait': return estFraction(c.epaisseur) && Array.isArray(c.points) && c.points.length >= 2 && c.points.length <= 5000 && c.points.every(estPoint);
    case 'fleche': return estFraction(c.epaisseur) && estPoint(c.de) && estPoint(c.a);
    case 'rect': return estFraction(c.epaisseur) && [c.x, c.y, c.l, c.h].every(estRelatif) && c.x + c.l <= 1.00001 && c.y + c.h <= 1.00001;
    case 'texte': return estFraction(c.taille) && estRelatif(c.x) && estRelatif(c.y)
      && typeof c.texte === 'string' && c.texte.trim().length > 0 && c.texte.length <= TEXTE_MAX;
    default: return false;
  }
}

/** Chemin SVG d'un tracé, en pixels de l'image. */
export function cheminTrait(points, l, h) {
  return points.map((p, i) => {
    const [x, y] = versPixels(p, l, h);
    return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');
}
