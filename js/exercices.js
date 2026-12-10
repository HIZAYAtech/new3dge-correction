// Écran Exercices (superviseur) : réglages de chaque exercice, appliqués tout de suite.
// Les exercices à gauche, les réglages de celui choisi au milieu. Rien ne se supprime ici.
// Les droits sont dans la base : un prof qui arriverait ici ne pourrait rien enregistrer.

import { exigerProf } from './auth.js';
import { afficherCadre } from './entete.js';
import { listerExercices, exerciceCourant, majCriteresActifs, majDossiers, libelleDepartements } from './evaluations.js';
import { ARBORESCENCE } from './livraison.js';
import { nomCritere } from './grille.js';
import { estSuperviseur } from './droits.js';
import { h, vider, messageChargement } from './dom.js';
import { interrupteur, menu } from './charte.js';

const CLE_CHOISI = 'exercices:choisi'; // pour la session
const RESEAU = /fetch|load failed|network/i; // Chrome, Safari, Firefox
const $ = (id) => document.getElementById(id);
const enCriteres = (n) => `${n} critère${n > 1 ? 's' : ''} noté${n > 1 ? 's' : ''}`;

const moi = await exigerProf();
if (moi && !estSuperviseur(moi)) window.location.replace('accueil.html');
else if (moi) await demarrer();

async function demarrer() {
  afficherCadre(moi, 'exercices');
  $('page').hidden = false;

  let exercices;
  try {
    exercices = await listerExercices();
  } catch (err) {
    vider($('contenu'), h('p', { class: 'erreur' }, messageChargement('la liste des exercices', err)));
    return;
  }
  if (!exercices.length) {
    vider($('contenu'), h('p', { class: 'faible' }, 'Aucun exercice dans la base.'));
    return;
  }

  let choisi = exercices.find((e) => e.id === sessionStorage.getItem(CLE_CHOISI)) ?? exerciceCourant(exercices, moi);
  const lignes = new Map(); // exercice → { bouton, meta }

  // --- Exercices, à gauche (et en menu sur un écran étroit) -------------------------
  vider($('exercices'), h('ul', { class: 'hz-list' }, exercices.map((e) => {
    const meta = h('span', { class: 'hz-list-meta' });
    const bouton = h('button', { type: 'button', class: 'hz-list-row', 'data-exercice': e.id, onclick: () => choisir(e) },
      h('span', { class: 'hz-list-main' }, h('span', { class: 'hz-list-title' }, e.nom), meta));
    lignes.set(e.id, { bouton, meta });
    return h('li', null, bouton);
  })));
  // Le nombre de critères notés : au survol de la ligne seulement (épuré), il est dans le détail.
  const resumer = (e) => { lignes.get(e.id).bouton.title = enCriteres(e.criteres_actifs.length); };
  exercices.forEach(resumer);

  let menuEtroit = null;
  function afficherMenu() {
    const nouveau = menu({
      libelle: 'Changer d’exercice', classe: 'hz-btn hz-btn-sm',
      options: exercices.map((e) => ({ id: e.id, libelle: e.nom, choisi: e.id === choisi.id })),
      surChoix: (id) => choisir(exercices.find((e) => e.id === id)),
    }).element;
    (menuEtroit ?? $('choix-exercice')).replaceWith(nouveau);
    menuEtroit = nouveau;
  }

  function choisir(e) {
    choisi = e;
    sessionStorage.setItem(CLE_CHOISI, e.id);
    afficher();
    document.querySelector('.liste').scrollTop = 0;
    $('titre').focus({ preventScroll: true });
  }

  // --- Réglages de l'exercice choisi ------------------------------------------------
  /**
   * Une section de réglages : une ligne par choix, interrupteur à droite.
   * Chaque changement s'enregistre aussitôt, l'un après l'autre ; refusé, l'interrupteur revient.
   */
  function section({ titre, aide = [], options, actifs, enregistrer }) {
    const etat = h('span', { class: 'enregistre', role: 'status' });
    const choix = new Set(actifs);
    let file = Promise.resolve();
    let enCours = 0;
    const lignesSection = options.map((o) => {
      const inter = interrupteur({
        libelle: o.libelle, allume: choix.has(o.id),
        surChangement: (oui) => {
          if (oui) choix.add(o.id); else choix.delete(o.id);
          const voulu = options.map((x) => x.id).filter((id) => choix.has(id)); // dans l'ordre affiché
          enCours += 1;
          etat.className = 'enregistre';
          etat.textContent = 'Enregistrement…';
          file = file.then(async () => {
            try {
              await enregistrer(voulu);
              if (enCours === 1 && !etat.classList.contains('erreur')) etat.textContent = 'Enregistré';
            } catch (err) {
              if (oui) choix.delete(o.id); else choix.add(o.id);
              inter.definir(!oui);
              etat.className = 'enregistre erreur';
              etat.textContent = RESEAU.test(err.message) ? 'Pas enregistré : réseau indisponible, réessayez.' : err.message;
            } finally {
              enCours -= 1;
            }
          });
        },
      });
      return inter.element;
    });
    return h('section', { class: 'hz-section', 'aria-label': titre },
      h('div', { class: 'hz-section-head' }, h('h2', { class: 'hz-section-title' }, titre), etat),
      // Aide permanente repliée : elle apparaît au survol de la section ; les avertissements restent.
      aide.filter(Boolean).map((a) => (typeof a === 'string' ? h('p', { class: 'aide' }, a) : h('p', { class: 'aide aide-survol' }, a.survol))),
      h('div', { class: 'lignes' }, lignesSection));
  }

  function afficher() {
    const e = choisi;
    for (const [id, { bouton }] of lignes) bouton.setAttribute('aria-current', String(id === e.id));
    afficherMenu();
    $('titre').textContent = e.nom;
    $('sous-titre').textContent = [
      `Pour les ${libelleDepartements(e)}`,
      e.onglet_sheet ? `onglet « ${e.onglet_sheet} » du Sheet` : null,
    ].filter(Boolean).join(' · ');
    document.title = `${e.nom} — Exercices — Correction New3dge`;

    vider($('contenu'),
      section({
        titre: 'Critères notés',
        aide: [{ survol: 'Ceux que les profs notent, et qui partent dans le Sheet.' }],
        options: e.grille.criteres.map((c) => ({ id: c.code, libelle: nomCritere(c) })),
        actifs: e.criteres_actifs,
        async enregistrer(codes) {
          e.criteres_actifs = await majCriteresActifs(e.id, codes);
          resumer(e);
        },
      }),
      section({
        titre: 'Dossiers du rendu',
        aide: [
          { survol: 'Où l’outil cherche le rendu de chaque élève. Aucun dossier : rendu hors Drive.' },
          e.elements?.length ? `Dossier partagé avec un autre exercice : seuls comptent les fichiers ${e.elements.join(', ')}, et ceux à trier.` : null,
        ],
        options: ARBORESCENCE.map((d) => ({ id: d, libelle: d })),
        actifs: e.dossiers,
        async enregistrer(dossiers) { e.dossiers = await majDossiers(e.id, dossiers); },
      }));
  }

  afficher();
}
