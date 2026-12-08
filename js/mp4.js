// Cadence et instants exacts des images d'un MP4, lus dans ses en-têtes : le navigateur ne
// les donne pas, et les élèves livrent en 24, 25 ou 30 i/s. Fonction pure, testée par tests/video.test.mjs.

const TYPES = ['ftyp', 'moov', 'mdat', 'free', 'skip', 'wide', 'uuid', 'styp', 'pnot', 'sidx', 'moof'];
const MOOV_MAX = 32 * 1024 * 1024;

export class PasUnMp4 extends Error {}

const vue = (o) => new DataView(o.buffer, o.byteOffset, o.byteLength);
const type4 = (v, p) => String.fromCharCode(v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2), v.getUint8(p + 3));
const u64 = (v, p) => v.getUint32(p) * 2 ** 32 + v.getUint32(p + 4);

/** Boîtes contenues entre deux positions : { type, de, a } (contenu seul). */
function boites(v, de, a) {
  const liste = [];
  for (let p = de; p + 8 <= a;) {
    let n = v.getUint32(p);
    let tete = 8;
    if (n === 1) { n = u64(v, p + 8); tete = 16; }
    if (n === 0) n = a - p;
    if (n < tete || p + n > a) break;
    liste.push({ type: type4(v, p + 4), de: p + tete, a: p + n });
    p += n;
  }
  return liste;
}

function trouver(v, parent, ...chemin) {
  let b = parent;
  for (const type of chemin) {
    b = b && boites(v, b.de, b.a).find((x) => x.type === type);
  }
  return b ?? null;
}

/** Échelle de temps d'une boîte mvhd ou mdhd. */
const echelle = (v, b) => v.getUint32(b.de + (v.getUint8(b.de) === 1 ? 20 : 12));

/** Table « nombre × valeur » (stts, ctts) développée, une valeur par image. */
function developper(v, b, signe) {
  const valeurs = [];
  const n = v.getUint32(b.de + 4);
  for (let i = 0; i < n; i += 1) {
    const p = b.de + 8 + i * 8;
    const valeur = signe ? v.getInt32(p + 4) : v.getUint32(p + 4);
    for (let k = v.getUint32(p); k > 0; k -= 1) valeurs.push(valeur);
  }
  return valeurs;
}

/** Décalage (s) et durée utile (s) imposés par la liste de montage du fichier. */
function montage(v, piste, echelleFilm, echellePiste) {
  const b = trouver(v, piste, 'edts', 'elst');
  let decalage = 0;
  if (!b) return { decalage, fin: Infinity };
  const longue = v.getUint8(b.de) === 1;
  const n = v.getUint32(b.de + 4);
  let vide = 0;
  for (let i = 0; i < n; i += 1) {
    const p = b.de + 8 + i * (longue ? 20 : 12);
    const duree = (longue ? u64(v, p) : v.getUint32(p)) / echelleFilm;
    const debut = longue ? Number(v.getBigInt64(p + 8)) : v.getInt32(p + 4);
    if (debut < 0) { vide += duree; continue; }
    decalage = vide - debut / echellePiste;
    return { decalage, fin: n === i + 1 && duree > 0 ? vide + duree : Infinity };
  }
  return { decalage, fin: Infinity };
}

/** Cadence : celle de la durée d'image la plus fréquente, arrondie si elle est presque entière. */
function cadenceDe(durees, ech) {
  const compte = new Map();
  for (const d of durees) compte.set(d, (compte.get(d) ?? 0) + 1);
  const [duree, n] = [...compte].sort((x, y) => y[1] - x[1])[0];
  const total = durees.reduce((s, d) => s + d, 0);
  const c = duree > 0 && n >= durees.length * 0.9 ? ech / duree : (durees.length * ech) / total;
  return Math.abs(c - Math.round(c)) < 0.01 ? Math.round(c) : Math.round(c * 1000) / 1000;
}

/**
 * @param lire   (debut, fin) => Promise<Uint8Array>, bornes comprises
 * @param taille taille du fichier en octets
 * @returns {Promise<{ cadence: number, temps: number[] } | null>}  temps = instant de chaque image (s) ;
 *   null si c'est bien un MP4 mais que ses en-têtes ne disent rien d'exploitable
 * @throws {PasUnMp4} si le fichier n'est pas un MP4
 */
export async function lireImages(lire, taille) {
  let v = null;
  for (let p = 0, rang = 0; p + 8 <= taille || rang === 0; rang += 1) {
    const tete = vue(await lire(p, p + 15));
    if (tete.byteLength < 16 && rang === 0) throw new PasUnMp4();
    const type = tete.byteLength >= 8 ? type4(tete, 4) : '';
    if (!TYPES.includes(type)) { if (rang === 0) throw new PasUnMp4(); break; }
    let n = tete.getUint32(0);
    if (n === 1 && tete.byteLength >= 16) n = u64(tete, 8);
    if (n === 0) n = taille - p;
    if (n < 8) break;
    if (type === 'moov') {
      if (n > MOOV_MAX) return null;
      v = vue(await lire(p, p + n - 1));
      break;
    }
    p += n;
  }
  if (!v) return null;

  try {
    const moov = boites(v, 0, v.byteLength)[0];
    const piste = boites(v, moov.de, moov.a).filter((b) => b.type === 'trak').find((t) => {
      const hdlr = trouver(v, t, 'mdia', 'hdlr');
      return hdlr && type4(v, hdlr.de + 8) === 'vide';
    });
    const stbl = piste && trouver(v, piste, 'mdia', 'minf', 'stbl');
    const stts = stbl && trouver(v, stbl, 'stts');
    if (!stts) return null;
    const ech = echelle(v, trouver(v, piste, 'mdia', 'mdhd'));
    const durees = developper(v, stts, false);
    if (!durees.length || !ech) return null;
    const ctts = trouver(v, stbl, 'ctts');
    const retards = ctts ? developper(v, ctts, true) : null;
    const { decalage, fin } = montage(v, piste, echelle(v, trouver(v, moov, 'mvhd')), ech);

    let dts = 0;
    const temps = durees.map((d, i) => {
      const t = (dts + (retards?.[i] ?? 0)) / ech + decalage;
      dts += d;
      return t;
    }).filter((t) => t > -0.0005 && t < fin - 0.0005).map((t) => Math.max(0, t)).sort((x, y) => x - y);
    return temps.length ? { cadence: cadenceDe(durees, ech), temps } : null;
  } catch {
    return null; // en-têtes abîmés ou inhabituels : la cadence de l'exercice prend le relais
  }
}
