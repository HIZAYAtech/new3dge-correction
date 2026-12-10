// Règles de notation : l'écran « Avant de corriger » (une fois par jour au plus et par exercice, au début
// d'une correction), rouvert à tout moment par le bouton « i » de la notation ; et la définition de chaque
// critère, qu'un clic sur son nom affiche sur place. Textes de Patrice, repris tels quels.
import { h } from './dom.js';
import { boutonIcone, caseACocher, icone } from './charte.js';
import { nomCritere } from './grille.js';

/** Les niveaux, du meilleur au plus faible, puis les deux à part. */
export const NIVEAUX = [
  ['excellent', 'Excellent', 'Rendus réellement exceptionnels, qui dépassent les attentes, donc très rare.'],
  ['tres-bien', 'Très Bien', 'Très bon sous tous les aspects ou presque, sans atteindre un seuil exceptionnel.'],
  ['bien', 'Bien', 'Travail sérieux et maîtrisé, avec toutefois des points à parfaire.'],
  ['satisfaisant', 'Satisfaisant', 'Malgré de nombreuses améliorations possibles, travail correct, c’est la moyenne.'],
  ['insuffisant', 'Insuffisant', 'Des lacunes, cela n’est pas encore assez maîtrisé.'],
  ['trop-insuffisant', 'Trop Insuffisant', 'Extrêmement faible, que ce soit en quantité, maîtrise de compétence ou respect de la commande.'],
  ['non-rendu', 'Non Rendu', 'Aucun rendu d’exercice.'],
  ['triche', 'Triche', 'Décalquage, utilisation proscrite d’asset préfait, etc.'],
].map(([code, nom, phrase]) => ({ code, nom, phrase }));

/** Définition de chaque critère, en paragraphes. */
export const DEFINITIONS = {
  global: ['appréciation d’ensemble de l’exercice.'],
  'rigueur-brief': ['la maîtrise des contraintes d’un projet, la capacité à livrer l’intégralité des éléments requis tout en respectant les délais impartis, ainsi que la faculté d’apporter des propositions pertinentes, d’avoir une présentation de qualité et ce tout en utilisant les méthodes et stratégies les plus efficaces professionnellement. Elle reflète l’aptitude à mener à bien des projets de manière efficace. Compétence de rigueur professionnelle, fondamentale et indispensable.'],
  'rigueur-fichier': ['la capacité à structurer et organiser les scènes et fichiers de travail en fonction des exigences et des impératifs du projet. Elle permet de standardiser le flux de travail, essentiel pour le travail en équipe et la cohérence des fichiers, et assure une fluidité optimale de la production. Compétence de rigueur professionnelle, fondamentale et indispensable.'],
  observation: ['la maîtrise de la composition en général, la capacité d’observation, la connaissance de l’anatomie, la capacité à simplifier et à designer, ainsi que la disposition logique et esthétique des éléments dans une scène (layout / assembly). On peut aussi la décrire comme le fait d’avoir un œil et un sens du goût esthétique. Compétence fondamentale et indispensable.'],
  modeling: ['la capacité à créer des objets, des personnages, des environnements ou des formes en trois dimensions à l’aide de logiciels de modélisation et de sculpture (3ds Max / ZBrush).'],
  lookdev: ['le look development ou surfacing (texturation) : la capacité à créer des matériaux (shaders) et des textures. C’est l’étape où les surfaces des objets 3D (personnages, décors, objets) sont « habillées » pour obtenir l’apparence visuelle souhaitée.'],
  cfx: ['Character Effects ou Creature Effects : la capacité à créer des cheveux et de la pilosité, des simulations complexes pour les cheveux, les vêtements ou les fluides, et des transformations pour créer des métamorphoses anatomiques.'],
  'rig-animation': [
    'deux étapes complémentaires.',
    'Rig : créer une structure numérique articulée (bones) pour un personnage ou un objet 3D, qui définit et contrôle ses mouvements et déformations, comme un squelette numérique manipulé par l’animateur.',
    'Animation : créer des mouvements et des actions avec les contrôles du rig (déplacer, tourner, plier, déformer) pour simuler un mouvement fluide et cohérent.',
  ],
  fx: ['les effets spéciaux : la capacité à créer des éléments, des scènes ou des actions impossibles à réaliser dans la réalité au travers d’animations 3D : flammes, explosions, destruction, transformations, simulations de phénomènes naturels et météorologiques (fluides, vents, forces), etc.'],
  lighting: [
    'Lighting : manipuler les sources lumineuses, les ombres et les reflets pour obtenir l’ambiance visuelle souhaitée et assurer la cohérence esthétique de la scène.',
    'Rendering : convertir les modèles et scènes virtuelles en images finales (lumière, ombres, textures, matériaux, couleurs) de la manière la plus efficace possible. Le rendu peut être très coûteux en temps de calcul, surtout pour des scènes complexes : il faut donc l’optimiser et le gérer correctement.',
  ],
  compositing: [
    'Compositing : fusionner plusieurs éléments visuels (images, animations, effets spéciaux) en ajustant couleurs, opacités et positions pour créer une image finale cohérente.',
    'Grading : ajuster les couleurs et les tons d’une image (contrastes, saturation, luminosité…) pour lui donner un aspect spécifique et cohérent, créer une atmosphère, renforcer l’émotion de la scène et harmoniser l’apparence globale du projet.',
  ],
};

/** Rappel prêt, désactivé : Patrice confirmera. Passer à vrai pour l'afficher dans « Avant de corriger ». */
export const RAPPEL_COMMENTAIRE_VIDEO = false;
const TEXTE_RAPPEL = 'Un commentaire vidéo individuel est aussi attendu pour chaque élève.';

const GESTES = [
  ['Glisser l’image', 'fichier suivant ou précédent'],
  ['Pincer', 'zoomer ; toucher deux fois : ajuster'],
  ['Toucher l’image', 'plein écran ; encore une fois : retour'],
  ['Glisser le curseur d’un critère', 'choisir le niveau ; Non Rendu et Triche sont à part'],
  ['Toucher le nom d’un critère', 'sa définition'],
  ['Tirer la feuille de notation', 'la réduire ou l’agrandir'],
];
const RACCOURCIS = [
  ['J / K', 'élève suivant / précédent'],
  ['← → ou ↑ ↓', 'fichier précédent / suivant ; image par image sur une vidéo'],
  ['Espace', 'lecture / pause d’une vidéo'],
  ['C', 'commenter l’image de la vidéo'],
  ['T', 'Exercice / Tout le rendu'],
  ['G · P', 'masquer la notation · les médias'],
  ['M', 'côte à côte / volet, en comparaison'],
  ['V B A R X E', 'outils de dessin'],
];

// --- Une fois par jour au plus, par exercice ; « Ne plus afficher » vaut pour ce navigateur ------------
const CLE_VUES = 'regles:vues';
const CLE_JAMAIS = 'regles:jamais';
const aujourdhui = () => new Date().toLocaleDateString('fr-CA'); // AAAA-MM-JJ, heure locale
const lire = (cle, defaut) => { try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch { return defaut; } };
const ecrire = (cle, valeur) => { try { localStorage.setItem(cle, JSON.stringify(valeur)); } catch { /* navigation privée */ } };

/** Vrai si « Avant de corriger » doit s'ouvrir pour cet exercice. */
export const reglesAMontrer = (exerciceId) => !lire(CLE_JAMAIS, false) && lire(CLE_VUES, {})[exerciceId] !== aujourdhui();
const marquerVues = (exerciceId) => ecrire(CLE_VUES, { ...lire(CLE_VUES, {}), [exerciceId]: aujourdhui() });

/** Définition d'un critère, en paragraphes (vide si inconnue). */
export const definition = (critere) => (DEFINITIONS[critere.code] ?? []).map((p) => h('p', null, p));

/**
 * « Avant de corriger » : les niveaux, les critères actifs de l'exercice (définitions repliées), comment ça
 * marche. Une seule action. Échap ou ✕ ferment aussi.
 * @param actifs     critères actifs de l'exercice, dans l'ordre de la grille
 * @param telephone  gestes (téléphone) ou raccourcis (ordinateur)
 * @param debut      vrai à l'ouverture automatique : « Commencer la correction » ; sinon « Fermer »
 * @returns {Promise<void>} à la fermeture
 */
export function ouvrirRegles({ exercice, actifs, telephone, debut = false }) {
  if (exercice) marquerVues(exercice.id);
  return new Promise((fini) => {
    const jamais = caseACocher({ libelle: 'Ne plus afficher', valeur: 'jamais', cochee: lire(CLE_JAMAIS, false), surChangement: (ev) => ecrire(CLE_JAMAIS, ev.target.checked) });
    jamais.classList.add('regles-jamais');
    jamais.querySelector('input').id = 'regles-jamais';
    const fermer = () => fenetre.close();
    const action = h('button', { type: 'button', class: 'hz-btn hz-btn-primary', id: 'regles-commencer', onclick: fermer }, debut ? 'Commencer la correction' : 'Fermer');
    const ligne = (terme, texte) => h('div', { class: 'regles-ligne' }, h('dt', null, terme), h('dd', null, texte));
    const critere = (c) => h('details', { class: 'regles-critere', 'data-critere': c.code },
      h('summary', null, h('span', null, nomCritere(c)), icone('bas', 16)),
      h('div', { class: 'regles-definition' }, definition(c)));
    const comment = telephone ? GESTES : RACCOURCIS;
    const fenetre = h('dialog', { class: 'regles', 'aria-labelledby': 'regles-titre' },
      h('div', { class: 'regles-feuille' },
        h('header', { class: 'regles-tete' },
          h('div', null, h('h2', { id: 'regles-titre' }, 'Avant de corriger'), exercice ? h('p', { class: 'regles-sous' }, exercice.nom) : null),
          boutonIcone('fermer', 'Fermer', fermer)),
        h('div', { class: 'regles-corps' },
          RAPPEL_COMMENTAIRE_VIDEO ? h('p', { class: 'regles-rappel' }, TEXTE_RAPPEL) : null,
          h('section', { 'aria-labelledby': 'regles-niveaux' },
            h('h3', { id: 'regles-niveaux' }, 'Niveaux'),
            h('dl', { class: 'regles-niveaux' }, NIVEAUX.map((n) => ligne(n.nom, n.phrase)))),
          actifs?.length ? h('section', { 'aria-labelledby': 'regles-criteres' },
            h('h3', { id: 'regles-criteres' }, 'Critères'),
            h('div', { class: 'regles-criteres' }, actifs.map(critere))) : null,
          h('section', { 'aria-labelledby': 'regles-comment' },
            h('h3', { id: 'regles-comment' }, 'Comment ça marche'),
            h('dl', { class: `regles-comment${telephone ? '' : ' est-clavier'}` }, comment.map(([t, x]) => ligne(t, x))))),
        h('footer', { class: 'regles-pied' },
          jamais,
          action)));
    fenetre.addEventListener('click', (ev) => { if (ev.target === fenetre) fermer(); });
    fenetre.addEventListener('close', () => { fenetre.remove(); fini(); });
    document.body.append(fenetre);
    fenetre.showModal();
    action.focus({ preventScroll: true, focusVisible: false }); // prêt pour Entrée, sans anneau de focus au premier affichage
    fenetre.querySelector('.regles-corps').scrollTop = 0;
  });
}
