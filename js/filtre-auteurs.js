// Qui voit quoi parmi les commentaires vidéo :
// - un prof ne voit que les siens ; une case, décochée à chaque ouverture, montre aussi
//   ceux des autres, en lecture seule ;
// - le superviseur voit tout, avec un filtre par prof.

import { h, vider } from './dom.js';

/**
 * @param libelle       texte de la case, ex. « Voir les commentaires des autres profs »
 * @param surChangement ({ recharger }) appelé quand le choix change
 */
export function creerFiltreAuteurs({ prof, libelle, surChangement }) {
  const superviseur = prof.role === 'superviseur';
  let autres = false;
  let choisi = ''; // superviseur : id du prof montré, '' = tous

  const liste = h('select', {
    'aria-label': 'Filtrer par prof',
    onchange: (ev) => { choisi = ev.target.value; ev.target.blur(); surChangement({ recharger: false }); },
  });
  const coche = h('input', {
    type: 'checkbox',
    onchange: (ev) => { autres = ev.target.checked; surChangement({ recharger: true }); },
  });

  return {
    element: h('label', { class: 'filtre-auteurs' }, superviseur ? ['Profs : ', liste] : [coche, ` ${libelle}`]),

    /** Auteur à charger depuis la base ; null = tous. */
    get auteur() { return superviseur || autres ? null : prof.id; },

    /** Vrai si ce retour doit être montré. */
    garde: (x) => (superviseur ? !choisi || x.profId === choisi : autres || x.profId === prof.id),

    /** Met à jour la liste des profs (superviseur) d'après les retours chargés. */
    maj(retours) {
      if (!superviseur) return;
      const profs = new Map();
      for (const r of retours) profs.set(r.profId, { nom: r.profNom, n: (profs.get(r.profId)?.n ?? 0) + 1 });
      if (choisi && !profs.has(choisi)) choisi = '';
      vider(liste,
        h('option', { value: '', selected: !choisi }, `Tous (${retours.length})`),
        [...profs].sort((a, b) => a[1].nom.localeCompare(b[1].nom, 'fr')).map(([id, p]) => h('option', { value: id, selected: id === choisi }, `${p.nom} (${p.n})`)));
    },

    /** Superviseur qui vient d'écrire : son retour ne doit pas rester caché par le filtre. */
    montrerLesMiens() { if (superviseur && choisi !== prof.id) choisi = ''; },
  };
}
