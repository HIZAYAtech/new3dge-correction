// Vignettes rangées par listes (exercice, captures, dossiers…), complétées sans saut :
// une vignette déjà affichée ne change ni de place ni de rang, les nouvelles vont au bout.

/**
 * Complète `zone` : ajoute les listes et les vignettes qui manquent.
 * @param listes  [{ cle, fichiers }], dans l'ordre d'affichage
 * @param outils  { creerListe(liste) → élément contenant .vignettes, creerCarte(fichier, liste),
 *                  majCarte(carte, fichier) : fichier déjà affiché, retirerCarte(carte) : fichier disparu }
 * @returns {Element[]} éléments ajoutés
 */
export function completer(zone, listes, { creerListe, creerCarte, majCarte, retirerCarte }) {
  const ajouts = [];
  const parCle = new Map([...zone.children].filter((el) => el.dataset.liste !== undefined).map((el) => [el.dataset.liste, el]));
  let precedente = null;
  for (const liste of listes) {
    let bloc = parCle.get(liste.cle);
    if (!bloc) {
      bloc = creerListe(liste);
      bloc.dataset.liste = liste.cle;
      if (precedente) precedente.after(bloc); else zone.prepend(bloc);
      ajouts.push(bloc);
    }
    precedente = bloc;
    parCle.delete(liste.cle);
    const grille = bloc.matches('.vignettes') ? bloc : bloc.querySelector('.vignettes');
    const cartes = new Map([...grille.children].map((c) => [c.dataset.fichier, c]));
    for (const f of liste.fichiers) {
      const carte = cartes.get(f.id);
      cartes.delete(f.id);
      if (carte) {
        majCarte(carte, f);
      } else {
        const nouvelle = creerCarte(f, liste);
        grille.append(nouvelle);
        ajouts.push(nouvelle);
      }
    }
    for (const carte of cartes.values()) retirerCarte(carte);
  }
  for (const bloc of parCle.values()) for (const carte of bloc.querySelectorAll('[data-fichier]')) retirerCarte(carte);
  return ajouts;
}

/**
 * Exécute `ajouter` sans que rien ne bouge sous la souris ; souris ailleurs, la première
 * vignette visible reste en place. Au besoin on défile d'autant ; si cela ne suffit pas, les
 * ajouts sont retirés (avant tout affichage) et l'on renvoie faux : réessayer plus tard.
 */
export function sansSaut(defileur, ajouter) {
  const survol = [...defileur.querySelectorAll(':hover')].at(-1) ?? null;
  const haut = defileur.getBoundingClientRect().top;
  const repere = survol ?? [...defileur.querySelectorAll('[data-fichier]')].find((c) => c.getBoundingClientRect().bottom > haut && c.offsetParent);
  const avant = repere?.getBoundingClientRect();
  const defilement = defileur.scrollTop;
  const ajouts = ajouter();
  if (!repere || !ajouts.length) return true;
  defileur.scrollTop += repere.getBoundingClientRect().top - avant.top;
  const apres = repere.getBoundingClientRect();
  const bouge = Math.abs(apres.top - avant.top) > 0.5 || Math.abs(apres.left - avant.left) > 0.5;
  if (!survol || !bouge) return true;
  for (const el of ajouts) el.remove();
  defileur.scrollTop = defilement;
  return false;
}
