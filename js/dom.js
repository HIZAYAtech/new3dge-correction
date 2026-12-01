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

export function vider(el, ...enfants) {
  el.replaceChildren(...enfants.flat().filter((e) => e != null && e !== false));
}
