// Fenêtre « Comparer » : choix du fichier « avant » et du fichier « après ».

import { h, vider } from './dom.js';
import { urlVignette, estImage, estVideo } from './drive.js';
import { sansPrefixe } from './livraison.js';

/** Ce qui empêche de comparer ces deux fichiers, ou ''. */
function obstacle(avant, apres) {
  if (!avant || !apres) return 'Choisis les deux fichiers.';
  if (avant.id === apres.id) return 'Choisis deux fichiers différents.';
  if (estVideo(avant.name) !== estVideo(apres.name)) return 'Une image ne se compare pas à une vidéo.';
  return '';
}

/**
 * @param dialogue     élément <dialog>
 * @param groupes      [{ chemin, fichiers }] : les fichiers de la livraison, par dossier
 * @param proposition  { avant, apres } : identifiants préremplis, ou null
 * @param surChoix     (avant, apres) => void
 */
export function choisirComparaison(dialogue, { groupes, eleve, proposition, surChoix }) {
  const lisibles = groupes
    .map((g) => ({ ...g, fichiers: g.fichiers.filter((f) => estImage(f.name) || estVideo(f.name)) }))
    .filter((g) => g.fichiers.length);
  const fichier = (id) => lisibles.flatMap((g) => g.fichiers).find((f) => f.id === id) ?? null;

  const avis = h('p', { class: 'discret cmp-avis', role: 'status' });
  const lancer = h('button', { type: 'submit' }, 'Comparer');

  const choix = (titre, role, id) => {
    const apercu = h('span', { class: 'vignette-image' });
    const liste = h('select', { 'data-role': role, onchange: () => maj() },
      h('option', { value: '' }, '— choisir —'),
      lisibles.map((g) => h('optgroup', { label: g.chemin || 'racine du dossier' },
        g.fichiers.map((f) => h('option', { value: f.id }, sansPrefixe(f.name, eleve))))));
    liste.value = fichier(id)?.id ?? '';
    return { liste, apercu, element: h('label', { class: 'cmp-choix' }, h('strong', null, titre), liste, apercu) };
  };
  const avant = choix('Avant', 'avant', proposition.avant);
  const apres = choix('Après', 'apres', proposition.apres);

  function maj() {
    for (const c of [avant, apres]) {
      const f = fichier(c.liste.value);
      const url = f && urlVignette(f, 480);
      const nom = f ? h('span', null, sansPrefixe(f.name, eleve)) : '';
      vider(c.apercu, url
        ? h('img', { alt: '', referrerpolicy: 'no-referrer', onerror: (ev) => ev.target.replaceWith(nom), src: url }) // `src` en dernier : voir eleve.js
        : nom);
    }
    const probleme = obstacle(fichier(avant.liste.value), fichier(apres.liste.value));
    avis.textContent = probleme;
    lancer.disabled = Boolean(probleme);
  }

  const fermer = () => dialogue.close();
  const echanger = () => {
    [avant.liste.value, apres.liste.value] = [apres.liste.value, avant.liste.value];
    maj();
  };
  vider(dialogue, h('form', {
    class: 'cmp-formulaire',
    onsubmit: (ev) => {
      ev.preventDefault();
      fermer();
      surChoix(fichier(avant.liste.value), fichier(apres.liste.value));
    },
  },
  h('div', { class: 'dialogue-tete' },
    h('h2', { id: 'titre-comparer' }, 'Comparer deux fichiers'),
    h('button', { type: 'button', class: 'secondaire', onclick: fermer }, 'Annuler')),
  h('div', { class: 'cmp-paire' },
    avant.element,
    h('button', { type: 'button', class: 'secondaire', title: 'Inverser avant et après', 'aria-label': 'Inverser avant et après', onclick: echanger }, '⇄'),
    apres.element),
  h('div', { class: 'cmp-valider' }, avis, lancer)));
  maj();
  dialogue.onclick = (ev) => { if (ev.target === dialogue) fermer(); }; // clic à côté
  dialogue.showModal();
  (lancer.disabled ? (avant.liste.value ? apres.liste : avant.liste) : lancer).focus();
}
