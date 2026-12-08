/**
 * Copie un texte pas encore prêt. À appeler directement dans le clic : Safari n'autorise la
 * copie que pendant le geste, le texte (une promesse) peut arriver ensuite.
 */
export function copier(texte) {
  if (window.ClipboardItem && navigator.clipboard?.write) {
    const contenu = texte.then((t) => new Blob([t], { type: 'text/plain' }));
    contenu.catch(() => {}); // l'erreur est traitée par l'appelant
    return navigator.clipboard.write([new ClipboardItem({ 'text/plain': contenu })]);
  }
  return texte.then((t) => navigator.clipboard.writeText(t));
}
