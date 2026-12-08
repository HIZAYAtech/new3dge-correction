// Quels fichiers comparer par défaut, et ce qui les distingue. Fonctions pures, testées par tests/comparaison.test.mjs.

import { categorie, dansDossier, estCapture, sansPrefixe } from './livraison.js';

const RENDU_BRUT = /brut/i;
const COMP = /comp/i;
const PAS_ENCORE_COMP = /(pre|before|avant)[_\- ]?comp/i; // PreComp, BeforeComp : le rendu d'avant la comp
const VIDEO = /\.(mp4|m4v|webm)$/i;

/**
 * Proposition « avant / après », quand elle est évidente :
 *   1. Brut ↔ Comp, s'il y en a exactement un de chaque dans DELIVERY ;
 *   2. sinon Layout ↔ rendu, s'il y a exactement un layout et une autre vidéo ;
 *   3. sinon, le fichier ouvert va dans « après » et le prof choisit l'autre.
 * Un fichier déjà ouvert qui n'est pas dans la paire l'emporte sur elle.
 * @returns {{ avant: string|null, apres: string|null }} identifiants
 */
export function propositionComparaison(fichiers, eleve, ouvert = null) {
  const videos = fichiers.filter((f) => dansDossier(f.chemin, 'DELIVERY') && VIDEO.test(f.name) && !estCapture(f.name, eleve));
  const layouts = videos.filter((f) => categorie(f, 'DELIVERY', eleve) === 'LAYOUT');
  const rendus = videos.filter((f) => !layouts.includes(f));
  const nom = (f) => sansPrefixe(f.name, eleve);
  const comps = rendus.filter((f) => COMP.test(nom(f)) && !PAS_ENCORE_COMP.test(nom(f)) && !RENDU_BRUT.test(nom(f)));
  const bruts = rendus.filter((f) => RENDU_BRUT.test(nom(f)));

  let paire = null;
  if (bruts.length === 1 && comps.length === 1) paire = [bruts[0].id, comps[0].id];
  else if (layouts.length === 1 && rendus.length === 1) paire = [layouts[0].id, rendus[0].id];

  if (paire && (!ouvert || paire.includes(ouvert))) return { avant: paire[0], apres: paire[1] };
  return { avant: null, apres: ouvert };
}

const secondes = (s) => `${s.toFixed(1).replace('.', ',')} s`;
const nombre = (n) => String(n).replace('.', ',');

/** Avertissement si deux vidéos ne sont pas directement comparables, sinon ''. */
export function avertissement(a, b) {
  const duree = (r) => r.images / r.cadence;
  const morceaux = [];
  if (a.cadence !== b.cadence) morceaux.push(`cadences différentes : ${nombre(a.cadence)} et ${nombre(b.cadence)} i/s`);
  if (Math.abs(duree(a) - duree(b)) > 1 / Math.min(a.cadence, b.cadence)) morceaux.push(`durées différentes : ${secondes(duree(a))} et ${secondes(duree(b))}`);
  return morceaux.join(' · ');
}
