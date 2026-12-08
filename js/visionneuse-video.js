// Visionneuse d'une vidéo : un lecteur et son panneau (commandes, commentaires).

import { h, vider } from './dom.js';
import { creerLecteur } from './lecteur-video.js';
import { creerPanneauVideo } from './panneau-video.js';

/**
 * Ouvre la visionneuse dans `zone`.
 * @returns {{ idFichier, recharger, changerExercice, attendre, peutFermer, detruire }}
 */
export function ouvrirVisionneuseVideo(zone, { prof, eleve, fichier, exercice }) {
  let panneau = null;
  const lecteur = creerLecteur({ fichier, cadence: exercice?.cadence, surEvenement: (type) => panneau?.surEvenement(type) });
  const scene = h('div', { class: 'vv-scene', tabindex: '-1', 'aria-label': `Vidéo ${fichier.name}` }, lecteur.element);
  panneau = creerPanneauVideo({ scene, lecteur, prof, eleve, exercice, fichier });
  vider(zone, h('div', { class: 'vv', 'aria-live': 'off' }, scene, panneau.bas));
  panneau.demarrer();

  return {
    idFichier: fichier.id,
    recharger: panneau.recharger,
    changerExercice: panneau.changerExercice,
    attendre: panneau.attendre,
    peutFermer: panneau.peutFermer,
    detruire() { panneau.detruire(); lecteur.detruire(); },
  };
}
