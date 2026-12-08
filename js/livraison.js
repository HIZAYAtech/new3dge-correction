// Livraison des élèves : quels fichiers pour quel exercice.
//
// LE DOSSIER FAIT FOI. Chaque élève a sa propre façon de nommer : tout fichier image ou
// vidéo rangé dans un dossier d'un exercice (sous-dossiers compris) lui appartient, quel
// que soit son nom. Les noms ne servent qu'à deux choses :
//   1. séparer les captures (Layer Manager, Asset Tracking) des rendus ;
//   2. départager deux exercices qui partagent un dossier (Main / Visage, Layout / Comp).
//
// Fonctions pures (aucune dépendance au navigateur), testées par tests/livraison.test.mjs.

// Arborescence créée pour chaque élève (ordre d'affichage).
export const ARBORESCENCE = [
  'CHARA/ASSET', 'CHARA/GROOM', 'CHARA/MAIN', 'DELIVERY', 'ENVIRO/ASSET', 'ENVIRO/MAIN', 'FX',
];

// Un fichier dont le nom contient l'un de ces mots est une capture (_, - et espaces ignorés).
const MOTS_CAPTURE = ['LAYER', 'LAYEUR', 'ASSETTRACK', 'ASSETTRAK'];

// Dossiers partagés par deux exercices. `categories` : catégorie → mots-clés ; la catégorie
// d'un exercice est dans `exercices.elements`. `sinon` : catégorie des fichiers sans mot-clé ;
// null = « à trier », montré dans tous les exercices du dossier.
// FACE n'est volontairement pas un mot-clé de VISAGE : c'est une vue (HAND_FACE, VESTE_Face).
export const TRIS = {
  'CHARA/MAIN': {
    categories: {
      MAIN: ['HAND', 'MAIN', 'MITTEN', 'PALM', 'PAUME'],
      VISAGE: ['VISAGE', 'LIKENESS', 'HEAD', 'PORTRAIT'],
    },
    sinon: null,
  },
  DELIVERY: {
    categories: { LAYOUT: ['LAYOUT', 'PRVZ', 'PREVIZ', 'PREVIS'] },
    sinon: 'COMP',
  },
};

const EXT_IMAGE = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'tif', 'tiff', 'tga', 'exr', 'hdr', 'heic', 'psd'];
const EXT_VIDEO = ['mp4', 'mov', 'm4v', 'webm', 'avi', 'mkv'];

const extension = (nom) => (nom.includes('.') ? nom.split('.').pop().toLowerCase() : '');

/** Image ou vidéo, d'après l'extension (ou le type déclaré par le Drive si elle manque). */
export function estMedia(f) {
  const ext = extension(f.name);
  return EXT_IMAGE.includes(ext) || EXT_VIDEO.includes(ext) || /^(image|video)\//.test(f.mimeType ?? '');
}

/** Majuscules, sans accents. */
const majuscules = (texte) => texte.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

/** Nom sans le préfixe NOM_Prenom_ de l'élève (facultatif) : il ne doit pas fausser le tri. */
export function sansPrefixe(nom, eleve) {
  const prefixe = `${eleve.nom}_${eleve.prenom}`;
  if (majuscules(nom).startsWith(majuscules(prefixe))) return nom.slice(prefixe.length).replace(/^[_\-. ]+/, '') || nom;
  return nom;
}

/** Capture de Layer Manager ou d'Asset Tracking, d'après le nom du fichier. */
export function estCapture(nom, eleve) {
  const colle = majuscules(sansPrefixe(nom, eleve)).replace(/[^A-Z0-9]/g, '');
  return MOTS_CAPTURE.some((mot) => colle.includes(mot));
}

export const dansDossier = (chemin, dossier) => chemin === dossier || chemin.startsWith(`${dossier}/`);

/** Catégories dont un mot-clé figure dans un nom. Mot par mot : jamais à cheval sur un « _ ». */
function categoriesDuNom(nom, categories) {
  const mots = majuscules(nom).split(/[^A-Z0-9]+/);
  return Object.keys(categories).filter((c) => categories[c].some((cle) => mots.some((m) => m.includes(cle))));
}

/**
 * Catégorie d'un fichier d'un dossier partagé, ou null s'il est « à trier ».
 * On regarde le nom du fichier, puis les sous-dossiers de l'élève du plus proche au plus
 * lointain ; le premier qui contient un mot-clé décide. Le dossier partagé lui-même
 * (CHARA/MAIN) ne compte pas.
 */
export function categorie(f, dossier, eleve) {
  const { categories, sinon } = TRIS[dossier];
  const base = f.name.replace(/\.[^.]+$/, '');
  const sousDossiers = f.chemin.slice(dossier.length).split('/').filter(Boolean).reverse();
  for (const nom of [base, ...sousDossiers]) {
    const trouvees = categoriesDuNom(sansPrefixe(nom, eleve), categories);
    if (trouvees.length === 1) return trouvees[0];
    if (trouvees.length > 1) return null; // deux catégories dans le même nom
  }
  return sinon;
}

/** Tous les fichiers d'un arbre Drive, chacun avec son `chemin` relatif au dossier élève. */
export function tousLesFichiers(arbre) {
  return [...arbre.fichiers, ...arbre.dossiers.flatMap(tousLesFichiers)];
}

/**
 * « Tout le rendu » : les fichiers regroupés par dossier, dans l'ordre de l'arborescence.
 * @returns {{ groupes: { chemin: string, fichiers: object[] }[], vides: string[] }}
 */
export function planche(arbre) {
  const aplatir = (n) => [n, ...n.dossiers.flatMap(aplatir)];
  const rang = (chemin) => {
    const i = ARBORESCENCE.findIndex((d) => dansDossier(chemin, d));
    return i < 0 ? ARBORESCENCE.length : i; // dossiers imprévus à la fin
  };
  const noeuds = aplatir(arbre).sort((a, b) => rang(a.chemin) - rang(b.chemin)
    || a.chemin.localeCompare(b.chemin, 'fr', { numeric: true }));
  return {
    groupes: noeuds.filter((n) => n.fichiers.length).map(({ chemin, fichiers }) => ({ chemin, fichiers })),
    vides: noeuds.filter((n) => n.chemin && !n.fichiers.length && !n.dossiers.length).map((n) => n.chemin),
  };
}

/**
 * Fichiers d'un élève pour un exercice.
 * @param arbre     { fichiers: [{ id, name, chemin, mimeType }], dossiers: [arbre…] }
 * @param exercice  { dossiers: string[], elements?: string[] }
 * @returns {{ rendus: object[], captures: object[], affiches: Set<string> }}
 *   chaque fichier porte `aTrier` ; `affiches` = ids des fichiers montrés pour l'exercice
 */
export function vueExercice(arbre, { dossiers = [], elements = [] }, eleve) {
  const fichiers = [];
  for (const f of tousLesFichiers(arbre)) {
    if (!estMedia(f)) continue;
    const dossier = dossiers.find((d) => dansDossier(f.chemin, d));
    if (!dossier) continue;
    let aTrier = false;
    if (TRIS[dossier] && elements.length) {
      const c = categorie(f, dossier, eleve);
      if (c && !elements.includes(c)) continue; // appartient à l'autre exercice du dossier
      aTrier = !c;
    }
    fichiers.push({ ...f, aTrier });
  }
  return {
    rendus: fichiers.filter((f) => !estCapture(f.name, eleve)),
    captures: fichiers.filter((f) => estCapture(f.name, eleve)),
    affiches: new Set(fichiers.map((f) => f.id)),
  };
}

export const RIEN = 'rien de reconnu pour cet exercice';
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** Statut d'un élève pour un exercice : { texte, vide }. Seuls les rendus comptent comme fichiers. */
export function statut({ rendus, captures }) {
  const suite = captures.length ? ` · ${pluriel(captures.length, 'capture')}` : '';
  return rendus.length
    ? { texte: `${pluriel(rendus.length, 'fichier')}${suite}`, vide: false }
    : { texte: `${RIEN}${suite}`, vide: true };
}
