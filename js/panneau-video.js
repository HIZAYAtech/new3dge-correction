// Commandes, barre de lecture, raccourcis et commentaires d'une vidéo. Sert à la visionneuse
// (une vidéo) comme à la comparaison (deux) : `lecteur` est l'un ou l'autre moteur.

import { h, vider, raccourcisInactifs, saisieEnCours } from './dom.js';
import { timecode } from './temps-video.js';
import { creerFiltreAuteurs } from './filtre-auteurs.js';
import {
  chargerCommentaires, creerCommentaire, modifierCommentaire, supprimerCommentaire, trier,
} from './commentaires-video.js';

const VITESSES = [0.25, 0.5, 1, 2];
const TEXTE_MAX = 2000;
const BROUILLON = 'Ton commentaire n’est pas enregistré. Continuer et le perdre ?';

const dateCourte = (iso) => new Date(iso).toLocaleString('fr-FR', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

/**
 * @param scene    élément qui montre la vidéo (clic = lecture / pause)
 * @param fichier  vidéo commentée
 * @returns {{ bas: Node[], surEvenement, recharger, changerExercice, attendre, peutFermer, detruire }}
 *   `bas` : à placer sous la scène ; `surEvenement` : à brancher sur le moteur
 */
export function creerPanneauVideo({ scene, lecteur, prof, eleve, exercice, fichier }) {
  const etat = {
    exerciceId: exercice?.id ?? null,
    commentaires: [],
    lecture: 0, // dernière lecture des commentaires demandée
    saisie: null, // { image, commentaire? } pendant la rédaction
    detruit: false,
  };
  let file = Promise.resolve(); // enregistrement en cours

  // --- Construction ---------------------------------------------------------
  // Un bouton cliqué à la souris ne prend pas le focus : Espace et les flèches restent à la vidéo.
  const bouton = (props, ...enfants) => h('button', {
    type: 'button', class: 'hz-btn hz-btn-sm', onmousedown: (ev) => ev.preventDefault(), ...props,
  }, ...enfants);

  const avance = h('div', { class: 'vv-avance' });
  const tete = h('div', { class: 'vv-tete' });
  const marques = h('div', { class: 'vv-marques' });
  const barre = h('div', { class: 'vv-barre' }, h('div', { class: 'vv-piste' }, avance), marques, tete);

  const btnLecture = bouton({ title: 'Lecture / pause (Espace)', 'aria-label': 'Lecture', onclick: () => lecteur.basculer() }, '▶');
  const btnsVitesse = VITESSES.map((v) => bouton({ 'data-vitesse': v, title: `Vitesse × ${v}`, onclick: () => { lecteur.vitesse = v; } }, String(v)));
  const btnBoucle = bouton({ title: 'Lire en boucle (L)', 'aria-pressed': 'false', onclick: () => basculerBoucle() }, 'Boucle');
  const btnCommenter = bouton({ class: 'hz-btn hz-btn-sm vv-commenter', title: 'Commenter cette image (C)', onclick: () => rediger() }, 'Commenter (C)');
  const compteur = h('span', { class: 'vv-compteur' }, '—');
  const commandes = h('div', { class: 'vv-commandes' },
    h('div', { class: 'vi-groupe' },
      bouton({ title: 'Image précédente (←)', 'aria-label': 'Image précédente', onclick: () => lecteur.allerA(lecteur.image - 1) }, '◂'),
      btnLecture,
      bouton({ title: 'Image suivante (→)', 'aria-label': 'Image suivante', onclick: () => lecteur.allerA(lecteur.image + 1) }, '▸')),
    compteur,
    h('div', { class: 'vi-groupe', role: 'group', 'aria-label': 'Vitesse de lecture' }, btnsVitesse),
    btnBoucle,
    btnCommenter);

  const etiquetteSaisie = h('label', { class: 'vv-saisie-titre', for: 'vv-texte' });
  const texte = h('textarea', { id: 'vv-texte', class: 'hz-input', rows: '2', maxlength: TEXTE_MAX });
  const btnEnregistrer = bouton({ class: 'hz-btn hz-btn-sm hz-btn-primary', onclick: () => enregistrer() }, 'Enregistrer');
  const formulaire = h('div', { class: 'vv-saisie', hidden: true },
    etiquetteSaisie, h('div', { class: 'hz-input-wrap is-multiline' }, texte),
    h('div', { class: 'vv-saisie-actions' },
      btnEnregistrer,
      bouton({ class: 'hz-btn hz-btn-plain hz-btn-sm', onclick: () => annulerSaisie() }, 'Annuler'),
      h('span', { class: 'discret' }, 'Entrée enregistre · Maj+Entrée : à la ligne · Échap annule')));
  const etatEnregistrement = h('span', { class: 'vi-enregistrement vv-etat', 'aria-live': 'polite' });
  const titreListe = h('h3', null, 'Commentaires');
  const filtre = creerFiltreAuteurs({
    prof,
    libelle: 'Voir les commentaires des autres profs',
    surChangement: ({ recharger }) => (recharger ? chargerLesCommentaires() : afficherCommentaires()),
  });
  const liste = h('ol', { class: 'vv-liste' });
  const commentaires = h('div', { class: 'vv-commentaires' },
    formulaire,
    h('div', { class: 'vv-liste-tete' }, titreListe, filtre.element, etatEnregistrement),
    liste);

  // --- Affichage --------------------------------------------------------------
  const position = (k) => {
    const { derniere } = lecteur.reperes;
    return derniere ? `${(Math.min(k, derniere) / derniere) * 100}%` : '0%';
  };

  function afficherImage() {
    if (!lecteur.reperes) return;
    const { derniere, cadence: c } = lecteur.reperes;
    compteur.replaceChildren(
      h('strong', { class: 'vv-timecode' }, timecode(lecteur.image, c)),
      ' · image ', h('strong', { class: 'vv-image' }, lecteur.image), ` / ${derniere}`,
      h('span', { class: 'discret' }, ` · ${String(c).replace('.', ',')} i/s${lecteur.cadenceDuFichier ? '' : ' (exercice)'}`));
    avance.style.width = position(lecteur.image);
    tete.style.left = position(lecteur.image);
    for (const el of liste.children) el.classList.toggle('actif', Number(el.dataset.image) === lecteur.image);
  }

  function afficherLecture() {
    btnLecture.textContent = lecteur.enPause ? '▶' : '❚❚';
    btnLecture.setAttribute('aria-label', lecteur.enPause ? 'Lecture' : 'Pause');
  }

  function afficherVitesse() {
    for (const b of btnsVitesse) b.setAttribute('aria-pressed', String(Number(b.dataset.vitesse) === lecteur.vitesse));
  }

  function afficherEnregistrement(t, erreur = false) {
    etatEnregistrement.textContent = t;
    etatEnregistrement.classList.toggle('erreur', erreur);
  }

  function basculerBoucle() {
    lecteur.boucle = !lecteur.boucle;
    btnBoucle.setAttribute('aria-pressed', String(lecteur.boucle));
  }

  /** Événements du moteur de lecture. */
  function surEvenement(type) {
    if (etat.detruit) return;
    if (type === 'pret') { afficherCommentaires(); afficherImage(); afficherVitesse(); }
    if (type === 'image') afficherImage();
    if (type === 'image' || type === 'lecture') afficherLecture();
    if (type === 'vitesse') afficherVitesse();
    if (type === 'echec') { commandes.hidden = true; barre.hidden = true; }
  }

  // Barre de lecture : clic ou glisser.
  const allerSousPointeur = (ev) => {
    if (!lecteur.reperes) return;
    const r = barre.getBoundingClientRect();
    lecteur.allerA(Math.round(Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)) * lecteur.reperes.derniere));
  };
  barre.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 || ev.target.closest('.vv-marque')) return;
    ev.preventDefault();
    barre.setPointerCapture(ev.pointerId);
    allerSousPointeur(ev);
  });
  barre.addEventListener('pointermove', (ev) => { if (barre.hasPointerCapture(ev.pointerId)) allerSousPointeur(ev); });
  scene.addEventListener('click', () => lecteur.basculer());

  // --- Commentaires -------------------------------------------------------------
  function afficherCommentaires() {
    filtre.maj(etat.commentaires);
    const visibles = etat.commentaires.filter(filtre.garde);
    titreListe.textContent = `Commentaires (${visibles.length})`;
    if (!lecteur.reperes) return; // les numéros d'image se placent une fois la vidéo prête
    const tc = (k) => timecode(k, lecteur.reperes.cadence);
    vider(liste, visibles.map((c) => h('li', { class: 'vv-commentaire', 'data-image': c.image },
      bouton({ class: 'vv-aller', title: `Aller à l’image ${c.image}`, onclick: () => lecteur.allerA(c.image) },
        h('span', { class: 'vv-repere' }, `${tc(c.image)} · image ${c.image}`),
        h('span', { class: 'discret' }, `${c.profNom} · ${dateCourte(c.creeLe)}${c.modifie ? ' · modifié' : ''}`),
        h('span', { class: 'vv-texte' }, c.texte)),
      c.profId === prof.id ? h('div', { class: 'vv-actions' },
        bouton({ class: 'hz-btn hz-btn-plain hz-btn-sm', title: 'Modifier ce commentaire', onclick: () => rediger(c) }, 'Modifier'),
        bouton({ class: 'hz-btn hz-btn-plain hz-btn-sm', title: 'Supprimer ce commentaire', onclick: () => supprimer(c) }, 'Supprimer')) : null)));
    const parImage = new Map();
    for (const c of visibles) parImage.set(c.image, [...(parImage.get(c.image) ?? []), c]);
    vider(marques, [...parImage].map(([k, l]) => bouton({
      class: 'vv-marque',
      style: `left:${position(k)}`,
      title: `Image ${k}\n${l.map((c) => `${c.profNom} : ${c.texte}`).join('\n')}`,
      'aria-label': `Aller à l’image ${k}`,
      onclick: () => lecteur.allerA(k),
    })));
    afficherImage();
  }

  const brouillon = () => Boolean(etat.saisie) && texte.value.trim() !== (etat.saisie.commentaire?.texte ?? '');

  function rediger(commentaire = null) {
    if (!lecteur.reperes || !etat.exerciceId) return;
    if (etat.saisie && !commentaire) { texte.focus(); return; } // déjà en cours de rédaction
    if (brouillon() && !window.confirm(BROUILLON)) return;
    lecteur.allerA(commentaire ? commentaire.image : lecteur.image); // pause, sur l'image commentée
    etat.saisie = { image: lecteur.image, commentaire };
    etiquetteSaisie.textContent = `${commentaire ? 'Modifier le commentaire' : 'Commentaire'} — image ${lecteur.image} (${timecode(lecteur.image, lecteur.reperes.cadence)})`;
    texte.value = commentaire?.texte ?? '';
    formulaire.hidden = false;
    afficherEnregistrement('');
    texte.focus();
  }

  function fermerSaisie() {
    etat.saisie = null;
    texte.value = '';
    formulaire.hidden = true;
    scene.focus({ preventScroll: true });
  }

  function annulerSaisie() {
    if (brouillon() && !window.confirm('Abandonner ce commentaire ?')) { texte.focus(); return; }
    fermerSaisie();
  }

  function enregistrer() {
    const contenu = texte.value.trim();
    if (!etat.saisie || btnEnregistrer.disabled) return;
    if (!contenu) { texte.focus(); return; }
    const { image, commentaire } = etat.saisie;
    btnEnregistrer.disabled = true;
    texte.readOnly = true;
    afficherEnregistrement('Enregistrement…');
    file = (async () => {
      try {
        const c = commentaire
          ? await modifierCommentaire(commentaire.id, contenu)
          : await creerCommentaire({ driveFileId: fichier.id, eleveId: eleve.id, exerciceId: etat.exerciceId, image, texte: contenu });
        etat.commentaires = trier([...etat.commentaires.filter((x) => x.id !== c.id), c]);
        filtre.montrerLesMiens();
        fermerSaisie();
        afficherCommentaires();
        afficherEnregistrement('Enregistré ✓');
      } catch (err) {
        afficherEnregistrement(`Commentaire non enregistré : ${err.message}`, true); // le texte reste à l'écran
      } finally {
        btnEnregistrer.disabled = false;
        texte.readOnly = false;
      }
    })();
  }

  function supprimer(c) {
    if (!window.confirm(`Supprimer ce commentaire ?\n\n${c.texte}`)) return;
    afficherEnregistrement('Suppression…');
    file = (async () => {
      try {
        await supprimerCommentaire(c.id);
        etat.commentaires = etat.commentaires.filter((x) => x.id !== c.id);
        if (etat.saisie?.commentaire?.id === c.id) fermerSaisie();
        afficherCommentaires();
        afficherEnregistrement('Supprimé ✓');
      } catch (err) {
        afficherEnregistrement(`Commentaire non supprimé : ${err.message}`, true);
      }
    })();
  }

  texte.addEventListener('keydown', (ev) => {
    ev.stopPropagation(); // pendant la saisie, aucune touche ne remonte jusqu'aux raccourcis
    if (ev.isComposing) return;
    if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); enregistrer(); }
    if (ev.key === 'Escape') { ev.preventDefault(); annulerSaisie(); }
  });

  async function chargerLesCommentaires() {
    etat.lecture += 1;
    const { lecture } = etat;
    try {
      const recus = etat.exerciceId
        ? await chargerCommentaires({ driveFileId: fichier.id, exerciceId: etat.exerciceId, auteur: filtre.auteur })
        : [];
      if (etat.detruit || lecture !== etat.lecture) return; // exercice ou filtre changé entre-temps
      etat.commentaires = recus;
      afficherCommentaires();
    } catch (err) {
      afficherEnregistrement(`Commentaires non chargés : ${err.message}`, true);
    }
  }

  // --- Clavier ------------------------------------------------------------------
  function surTouche(ev) {
    if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey || raccourcisInactifs(ev)) return;
    if (ev.code === 'Space' || ev.key === ' ') {
      if (ev.target.closest?.('button, a, summary, input')) return; // atteint au clavier : Espace l'active
      ev.preventDefault();
      if (!ev.repeat) lecteur.basculer();
      return;
    }
    const sens = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
    if (sens && lecteur.reperes) {
      ev.preventDefault();
      lecteur.allerA(lecteur.image + sens * (ev.shiftKey ? Math.round(lecteur.reperes.cadence) : 1));
      return;
    }
    if (ev.repeat) return;
    const touche = ev.key.toLowerCase();
    if (touche === 'c') { ev.preventDefault(); rediger(); } // sans preventDefault, le « c » s'écrirait dans le champ
    if (touche === 'l') basculerBoucle();
  }

  // Après un clic (note de la grille, vignette…), les flèches reviennent à la vidéo : sinon
  // elles changeraient la note qu'on vient de poser. Au clavier (Tab), le curseur les garde.
  const rendreFocus = (ev) => {
    if (ev.type === 'click' && ev.detail === 0) return; // clic déclenché au clavier
    setTimeout(() => {
      if (etat.detruit || document.querySelector('dialog[open], .hz-menu-pop')) return;
      if (ev.type === 'click' && saisieEnCours(ev)) return;
      scene.focus({ preventScroll: true });
    });
  };
  const apresChoix = (ev) => { if (ev.target.matches?.('select')) rendreFocus(ev); };
  document.addEventListener('keydown', surTouche);
  document.addEventListener('click', rendreFocus);
  document.addEventListener('change', apresChoix);
  const avantDepart = (ev) => { if (brouillon() || btnEnregistrer.disabled) { ev.preventDefault(); ev.returnValue = ''; } };
  window.addEventListener('beforeunload', avantDepart);

  return {
    bas: [barre, commandes, commentaires],
    surEvenement,
    /** À appeler une fois l'ensemble affiché. */
    demarrer() {
      scene.focus({ preventScroll: true });
      chargerLesCommentaires();
      if (lecteur.reperes) surEvenement('pret');
    },
    recharger: () => chargerLesCommentaires(),
    /** Montre les commentaires d'un autre exercice. */
    changerExercice(nouveau) {
      if (etat.saisie) fermerSaisie();
      etat.exerciceId = nouveau.id;
      etat.commentaires = [];
      afficherEnregistrement('');
      afficherCommentaires();
      return chargerLesCommentaires();
    },
    /** Promesse résolue quand l'enregistrement en cours est terminé. */
    attendre: () => file,
    /** Faux si un commentaire non enregistré doit être gardé (le prof a refusé de le perdre). */
    peutFermer() {
      if (!brouillon()) return true;
      if (!window.confirm(BROUILLON)) return false;
      fermerSaisie(); // pas de seconde question en quittant la page
      return true;
    },
    detruire() {
      etat.detruit = true;
      document.removeEventListener('keydown', surTouche);
      document.removeEventListener('click', rendreFocus);
      document.removeEventListener('change', apresChoix);
      window.removeEventListener('beforeunload', avantDepart);
    },
  };
}
