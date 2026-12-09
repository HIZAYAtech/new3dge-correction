// Petit utilitaire de construction du DOM. Tout texte passe par des nœuds texte :
// les noms de fichiers viennent des élèves et ne sont jamais interprétés comme du HTML.

export function h(balise, props, ...enfants) {
  const el = document.createElement(balise);
  for (const [cle, valeur] of Object.entries(props ?? {})) {
    if (valeur == null || valeur === false) continue;
    if (cle === 'class') el.className = valeur;
    else if (cle.startsWith('on')) el.addEventListener(cle.slice(2), valeur);
    else el.setAttribute(cle, valeur === true ? '' : valeur);
  }
  for (const enfant of enfants.flat()) {
    if (enfant == null || enfant === false) continue;
    el.append(enfant instanceof Node ? enfant : String(enfant));
  }
  return el;
}

/**
 * Nom de fichier à l'écran (préfixe de l'élève déjà retiré) : il ne passe à la ligne qu'aux séparateurs
 * (après « _ », « - » ou une espace, avant un « . »), jamais au milieu d'un mot, et n'est jamais coupé
 * par « … ». L'extension, plus discrète, est à part.
 */
export function nomFichier(nom) {
  const point = nom.lastIndexOf('.');
  const base = point > 0 ? nom.slice(0, point) : nom;
  const extension = point > 0 ? nom.slice(point) : '';
  const bouts = base.split(/(?<=[_\- ])|(?=\.)/).flatMap((bout, i) => (i ? [h('wbr'), bout] : [bout]));
  return h('span', { class: 'nom' }, bouts, extension ? [h('wbr'), h('span', { class: 'nom-ext' }, extension)] : null);
}

export function vider(el, ...enfants) {
  el.replaceChildren(...enfants.flat().filter((e) => e != null && e !== false));
}

/**
 * Vrai si l'utilisateur est en train de saisir du texte : aucun raccourci clavier
 * ne doit alors se déclencher (outils, couleurs, J/K, F/H…).
 */
export function saisieEnCours(ev) {
  const cible = ev?.target instanceof Element ? ev.target : null;
  const actif = document.activeElement;
  // Champs où l'on tape du texte (pas les cases à cocher ni les boutons).
  const SAISIE = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=range]):not([type=color]),'
    + ' textarea, select, [contenteditable=""], [contenteditable="true"]';
  const estChamp = (el) => el instanceof Element && el.closest(SAISIE) !== null;
  return estChamp(cible) || estChamp(actif) || ev?.isComposing === true;
}

/**
 * Vrai si les raccourcis clavier de la page doivent rester muets : saisie de texte
 * en cours, ou fenêtre modale ouverte (« Comparer »…).
 */
export function raccourcisInactifs(ev) {
  return saisieEnCours(ev) || document.querySelector('dialog[open]') !== null;
}

/**
 * Message d'erreur de chargement lisible : la cause, et quoi faire. Juste après une
 * mise à jour du site, le navigateur peut garder l'ancienne version en cache (jusqu'à
 * 10 minutes sur GitHub Pages) : un rechargement forcé suffit alors.
 */
export function messageChargement(quoi, err) {
  const cause = err?.message ? ` (${err.message})` : '';
  return `Impossible de charger ${quoi}${cause}. Rechargez la page sans le cache : ${raccourciRechargement()}. Si l’erreur persiste, signalez ce message.`;
}

/** Raccourci de rechargement sans cache, selon le navigateur. */
export function raccourciRechargement(ua = navigator.userAgent) {
  const mac = /Mac|iPhone|iPad/.test(ua);
  const safari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR/.test(ua);
  if (safari) return 'Option+Cmd+R (Safari)';
  return mac ? 'Cmd+Maj+R' : 'Ctrl+Maj+R';
}
