// Visionneuse d'une vidéo : un lecteur et son panneau (frise, commandes, commentaires).

import { h, vider } from './dom.js';
import { creerLecteur } from './lecteur-video.js';
import { creerPanneauVideo } from './panneau-video.js';

/**
 * Ouvre la visionneuse dans `zone` ; `zoneCommentaires` reçoit le panneau des commentaires.
 * @returns {{ idFichier, recharger, changerExercice, attendre, brouillon, peutFermer, detruire }}
 */
export function ouvrirVisionneuseVideo(zone, { prof, eleve, fichier, exercice, zoneCommentaires, avis, montrerPanneau }) {
  let panneau = null;
  const lecteur = creerLecteur({ fichier, cadence: exercice?.cadence, surEvenement: (type) => panneau?.surEvenement(type) });
  const scene = h('div', { class: 'vv-scene', tabindex: '-1', 'aria-label': `Vidéo ${fichier.name}` }, lecteur.element);
  panneau = creerPanneauVideo({ scene, lecteur, prof, eleve, exercice, fichier, zone: zoneCommentaires, avis, montrerPanneau });
  vider(zone, h('div', { class: 'vv', 'aria-live': 'off' }, scene, panneau.bas));
  panneau.demarrer();

  const { recharger, changerExercice, attendre, brouillon, peutFermer, optionsTelephone, choisirTelephone } = panneau;
  return {
    idFichier: fichier.id, recharger, changerExercice, attendre, brouillon, peutFermer, optionsTelephone, choisirTelephone,
    detruire() { panneau.detruire(); lecteur.detruire(); },
  };
}
