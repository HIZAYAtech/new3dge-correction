// Qui voit quoi parmi les commentaires vidéo :
// - un prof ne voit que les siens ; un interrupteur, éteint à chaque ouverture, montre aussi
//   ceux des autres, en lecture seule ;
// - le superviseur voit tout, avec un menu par prof dès qu'ils sont plusieurs.

import { interrupteur, menu } from './charte.js';

const TOUS = 'Tous les profs';

/** @param surChangement ({ recharger }) appelé quand le choix change */
export function creerFiltreAuteurs({ prof, surChangement }) {
  const superviseur = prof.role === 'superviseur';
  let autres = false;
  let choisi = ''; // superviseur : id du prof montré, '' = tous

  const liste = superviseur && menu({
    libelle: TOUS, classe: 'hz-btn hz-btn-plain hz-btn-sm', options: [],
    surChoix: (id) => { choisi = id; surChangement({ recharger: false }); },
  });
  const element = liste ? liste.element : interrupteur({ libelle: 'Autres profs', surChangement: (oui) => { autres = oui; surChangement({ recharger: true }); } }).element;
  element.classList.add('filtre-auteurs');
  if (liste) element.hidden = true; else element.title = 'Voir les commentaires des autres profs';

  return {
    element,

    /** Auteur à charger depuis la base ; null = tous. */
    get auteur() { return superviseur || autres ? null : prof.id; },

    /** Vrai si ce retour doit être montré. */
    garde: (x) => (superviseur ? !choisi || x.profId === choisi : autres || x.profId === prof.id),

    /** Met à jour la liste des profs (superviseur) d'après les retours chargés. */
    maj(retours) {
      if (!superviseur) return;
      const noms = new Map();
      for (const r of retours) noms.set(r.profId, r.profNom);
      if (choisi && !noms.has(choisi)) choisi = '';
      const profs = [...noms].sort((a, b) => a[1].localeCompare(b[1], 'fr'));
      element.hidden = profs.length < 2;
      liste.definir([['', TOUS], ...profs].map(([id, nom]) => ({ id, libelle: nom, choisi: id === choisi })), noms.get(choisi) ?? TOUS);
    },

    /** Superviseur qui vient d'écrire : son retour ne doit pas rester caché par le filtre. */
    montrerLesMiens() { if (superviseur && choisi !== prof.id) choisi = ''; },
  };
}
