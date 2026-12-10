// Visionneuse d'image et annotation.
//
// L'image (téléchargée depuis le Drive, jamais modifiée) et un calque SVG sont posés
// dans un même « plan » à la taille réelle de l'image ; zoom et déplacement sont une
// transformation CSS de ce plan. Les formes sont dessinées dans le repère de l'image
// et enregistrées en coordonnées relatives (voir formes.js).

import { h, vider, raccourcisInactifs } from './dom.js';
import { boutonIcone, confirmer, icone } from './charte.js';
import { urlImage } from './drive.js';
import { surTelephone } from './telephone.js';
import {
  chargerCalques, creerCalque, modifierCalque, supprimerCalque, creerAnnotation, supprimerAnnotation,
} from './annotations.js';
import { creerPanneauCalques } from './panneau-calques.js';
import { nomSuivant, empilement } from './ordre-calques.js';
import {
  COULEURS, TAILLE_TEXTE, TEXTE_MAX, reference, versRelatif, simplifier, pointeFleche, tropPetit, valider,
  contenuTrait, contenuFleche, contenuRect, contenuTexte, cheminTrait,
} from './formes.js';

export const OUTILS = [
  { cle: 'deplacer', touche: 'v', libelle: 'Déplacer', icone: 'deplacer' },
  { cle: 'pinceau', touche: 'b', libelle: 'Pinceau', icone: 'pinceau' },
  { cle: 'fleche', touche: 'a', libelle: 'Flèche', icone: 'fleche' },
  { cle: 'rect', touche: 'r', libelle: 'Rectangle', icone: 'rectangle' },
  { cle: 'texte', touche: 'x', libelle: 'Texte', icone: 'texte' },
  { cle: 'gomme', touche: 'e', libelle: 'Gomme (ses annotations)', icone: 'gomme' },
];

const ZOOM_MIN = 0.02;
const ZOOM_MAX = 32;
const PLACE_OUTILS = 72; // px sous l'image, pour que les outils ne la couvrent pas
const PLACE_COMPTEUR = 56; // sur téléphone, pas d'outils : seulement le compteur « 3 / 12 »
const DUREE_ENREGISTRE = 2000;
const CLE_PREFS = 'visionneuse:prefs';
const NS_SVG = 'http://www.w3.org/2000/svg';

function svg(balise, attributs = {}) {
  const el = document.createElementNS(NS_SVG, balise);
  for (const [cle, valeur] of Object.entries(attributs)) if (valeur != null) el.setAttribute(cle, valeur);
  return el;
}

function lirePrefs() {
  try { return JSON.parse(localStorage.getItem(CLE_PREFS)) || {}; } catch { return {}; }
}
function ecrirePrefs(prefs) {
  try { localStorage.setItem(CLE_PREFS, JSON.stringify(prefs)); } catch { /* sans importance */ }
}

const dateCourte = (iso) => new Date(iso).toLocaleString('fr-FR', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

/** Couleur choisie au clavier : position de la touche (1 à 6), pour les claviers AZERTY. */
function couleurDeTouche(ev) {
  const m = /^(?:Digit|Numpad)([1-6])$/.exec(ev.code || '');
  return m ? COULEURS.find((c) => c.touche === m[1]) : null;
}

/**
 * Ouvre la visionneuse dans `zone` ; `zoneCalques` reçoit le panneau des calques.
 * @returns {{ idFichier: string, recharger: () => Promise<void>, changerExercice, attendre, detruire: () => void }}
 */
export function ouvrirVisionneuseImage(zone, { prof, eleve, fichier, exercice, zoneCalques }) {
  const prefs = lirePrefs();
  const etat = {
    outil: OUTILS.some((o) => o.cle === prefs.outil) ? prefs.outil : 'deplacer',
    couleur: COULEURS.some((c) => c.hex === prefs.couleur) ? prefs.couleur : COULEURS[0].hex,
    annotations: [],
    exerciceId: exercice?.id ?? null, // les calques appartiennent à un exercice
    lecture: 0, // dernière lecture des calques demandée
    charge: false, // calques lus : on peut dessiner
    calques: [],
    actif: null, // calque qui reçoit les dessins
    vus: new Map(), // calques des autres profs : affichés ou non, pour cette ouverture
    toutMasque: false,
    l: 0, // taille réelle de l'image
    h: 0,
    zoom: 1,
    tx: 0,
    ty: 0,
    ajuste: true, // l'image suit la taille de la zone tant que l'utilisateur n'a pas zoomé
    espace: false,
    geste: null,
    positionTexte: null,
    historique: [],
    enCours: 0,
    detruit: false,
  };
  let file = Promise.resolve(); // les écritures partent dans l'ordre

  // --- Construction ---------------------------------------------------------
  const boutonsOutils = OUTILS.map((o) => {
    const b = boutonIcone(o.icone, o.libelle, () => choisirOutil(o.cle));
    b.title = `${o.libelle} (${o.touche.toUpperCase()})`;
    b.dataset.outil = o.cle;
    return b;
  });
  let couleursOuvertes = false; // repliées derrière celle en cours
  const boutonsCouleurs = COULEURS.map((c) => h('button', {
    type: 'button', class: 'hz-iconbtn vi-couleur', 'data-couleur': c.hex,
    title: `${c.nom} (${c.touche})`, 'aria-label': c.nom, style: `--c:${c.hex}`,
    onclick: () => {
      const choix = couleursOuvertes;
      montrerCouleurs(!couleursOuvertes);
      if (choix) choisirCouleur(c.hex);
    },
  }));
  const avecTouche = (bouton, touche) => { bouton.title += ` (${touche})`; return bouton; };
  const btnMasquer = h('button', { type: 'button', class: 'hz-iconbtn', onclick: () => basculerMasque() });
  const filet = () => h('span', { class: 'vi-filet', 'aria-hidden': 'true' });
  // Ce qui flotte sur l'image : translucide et sombre, quel que soit le thème.
  const outils = h('div', { class: 'vi-outils hz-glass is-capsule', 'data-theme': 'dark', hidden: true },
    h('div', { class: 'vi-groupe', role: 'toolbar', 'aria-label': 'Outils' }, boutonsOutils),
    filet(),
    h('div', { class: 'vi-groupe', role: 'toolbar', 'aria-label': 'Couleurs' }, boutonsCouleurs),
    filet(),
    h('div', { class: 'vi-groupe' },
      avecTouche(boutonIcone('annuler', 'Annuler', () => annuler()), 'Cmd+Z'),
      btnMasquer,
      avecTouche(boutonIcone('ajuster', 'Ajuster à la fenêtre', () => ajuster()), 'F')));
  const etatEnregistrement = h('span', { class: 'vi-enregistrement hz-glass is-capsule', 'data-theme': 'dark', 'aria-live': 'polite' });
  const image = h('img', { class: 'vi-image', alt: fichier.name, draggable: 'false' });
  const calque = svg('svg', { class: 'vi-calque' });
  const gFormes = svg('g');
  const gApercu = svg('g', { class: 'vi-apercu' });
  calque.append(gFormes, gApercu);
  const plan = h('div', { class: 'vi-plan', hidden: true }, image, calque);
  const saisie = h('input', {
    type: 'text', class: 'vi-saisie', maxlength: TEXTE_MAX, hidden: true,
    'aria-label': "Texte de l'annotation (Entrée pour valider, Échap pour annuler)",
  });
  const bulle = h('div', { class: 'vi-bulle', role: 'tooltip', hidden: true });
  const message = h('div', { class: 'vi-message' }, "Chargement de l'image…");
  const scene = h('div', { class: 'vi-scene', tabindex: '0', 'aria-label': `Image ${fichier.name}` },
    plan, saisie, bulle, message);

  vider(zone, h('div', { class: 'vi' }, scene, etatEnregistrement, outils));

  // --- Affichage --------------------------------------------------------------
  function majBarre() {
    for (const b of boutonsOutils) b.setAttribute('aria-pressed', String(b.dataset.outil === etat.outil));
    for (const b of boutonsCouleurs) {
      const enCours = b.dataset.couleur === etat.couleur;
      b.hidden = !couleursOuvertes && !enCours;
      b.setAttribute('aria-pressed', String(couleursOuvertes && enCours));
      if (enCours) b.setAttribute('aria-expanded', String(couleursOuvertes)); else b.removeAttribute('aria-expanded');
    }
    scene.dataset.outil = etat.espace ? 'deplacer' : etat.outil;
    const masque = `${etat.toutMasque ? 'Afficher' : 'Masquer'} les annotations`;
    vider(btnMasquer, icone(etat.toutMasque ? 'oeilBarre' : 'oeil'));
    btnMasquer.title = `${masque} (H)`;
    btnMasquer.setAttribute('aria-label', masque);
  }

  function montrerCouleurs(ouvertes) {
    couleursOuvertes = ouvertes;
    majBarre();
  }

  let minuterieEtat = null;
  function afficherEnregistrement(texte, erreur = false, duree = null) {
    clearTimeout(minuterieEtat);
    etatEnregistrement.textContent = texte;
    etatEnregistrement.classList.toggle('erreur', erreur);
    if (duree) minuterieEtat = setTimeout(() => afficherEnregistrement(''), duree);
  }

  function appliquerTransformation() {
    plan.style.transform = `translate(${etat.tx}px, ${etat.ty}px) scale(${etat.zoom})`;
    positionnerSaisie();
  }

  function ajuster() {
    if (!etat.l) return;
    const r = scene.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const haut = Math.max(r.height - (surTelephone() ? PLACE_COMPTEUR : PLACE_OUTILS), r.height / 2);
    etat.zoom = Math.min(r.width / etat.l, haut / etat.h);
    etat.tx = (r.width - etat.l * etat.zoom) / 2;
    etat.ty = Math.min((r.height - etat.h * etat.zoom) / 2, haut - etat.h * etat.zoom); // au milieu, sans passer sous les outils
    etat.ajuste = true;
    appliquerTransformation();
  }

  function zoomer(facteur, cx, cy) {
    const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, etat.zoom * facteur));
    const k = zoom / etat.zoom;
    etat.tx = cx - (cx - etat.tx) * k;
    etat.ty = cy - (cy - etat.ty) * k;
    etat.zoom = zoom;
    etat.ajuste = false;
    appliquerTransformation();
  }

  /** Élément SVG d'une forme, dans le repère de l'image (pixels réels). */
  function elementForme(a, apercu = false) {
    const c = a.contenu;
    const { l, h: haut } = etat;
    const ref = reference(l, haut);
    const ep = (c.epaisseur ?? 0) * ref;
    const g = svg('g', {
      class: `vi-forme${a.profId === prof.id ? ' vi-mienne' : ''}`,
      'data-annotation': apercu ? null : a.id,
      'aria-label': apercu ? null : `Annotation de ${a.profNom}`,
    });
    const trace = { fill: 'none', stroke: c.couleur, 'stroke-width': ep, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'vi-trace' };
    // Zone de clic plus large que le trait (survol, gomme).
    const zoneClic = { fill: 'none', stroke: 'transparent', 'stroke-width': Math.max(ep * 5, 1), class: 'vi-zone' };

    if (c.type === 'trait') {
      const d = cheminTrait(c.points, l, haut);
      g.append(svg('path', { d, ...trace }), svg('path', { d, ...zoneClic }));
    } else if (c.type === 'fleche') {
      const [x1, y1] = [c.de[0] * l, c.de[1] * haut];
      const pointe = pointeFleche(c.de, c.a, l, haut, c.epaisseur);
      const base = [(pointe[1][0] + pointe[2][0]) / 2, (pointe[1][1] + pointe[2][1]) / 2];
      g.append(
        svg('line', { x1, y1, x2: base[0], y2: base[1], ...trace }),
        svg('polygon', {
          points: pointe.map((p) => p.join(',')).join(' '),
          fill: c.couleur, stroke: c.couleur, 'stroke-width': ep * 0.5, 'stroke-linejoin': 'round', class: 'vi-trace',
        }),
        svg('line', { x1, y1, x2: pointe[0][0], y2: pointe[0][1], ...zoneClic }),
      );
    } else if (c.type === 'rect') {
      const box = { x: c.x * l, y: c.y * haut, width: c.l * l, height: c.h * haut };
      g.append(svg('rect', { ...box, ...trace }), svg('rect', { ...box, ...zoneClic }));
    } else if (c.type === 'texte') {
      const taille = c.taille * ref;
      const texte = svg('text', {
        x: c.x * l, y: c.y * haut, fill: c.couleur,
        'font-size': taille, style: 'font-family: var(--font-sans)', 'font-weight': 500,
        'dominant-baseline': 'hanging',
        // Contour sombre fin : un texte blanc reste lisible sur un rendu clair.
        stroke: '#000', 'stroke-opacity': 0.85, 'stroke-width': taille * 0.14, 'stroke-linejoin': 'round',
        'paint-order': 'stroke', class: 'vi-texte',
      });
      texte.textContent = c.texte;
      g.append(texte);
    }
    return g;
  }

  function dessiner() {
    const parCalque = new Map();
    for (const a of etat.annotations) parCalque.set(a.calqueId, [...(parCalque.get(a.calqueId) ?? []), a]);
    const visibles = etat.toutMasque ? [] : empilement(etat.calques, prof.id).filter(estVisible);
    gFormes.replaceChildren(...visibles.map((c) => {
      const g = svg('g', { 'data-dessin-calque': c.id, opacity: c.opacite / 100 });
      g.append(...(parCalque.get(c.id) ?? []).map((a) => elementForme(a)));
      return g;
    }));
    panneau.afficher();
  }

  function dessinerApercu() {
    gApercu.replaceChildren();
    const g = etat.geste;
    if (!g) return;
    let contenu = null;
    if (g.type === 'pinceau' && g.points.length) contenu = contenuTrait(g.points.length > 1 ? g.points : [g.points[0], g.points[0]], etat.couleur);
    if (g.type === 'fleche') contenu = contenuFleche(g.de, g.a, etat.couleur);
    if (g.type === 'rect') contenu = contenuRect(g.de, g.a, etat.couleur);
    if (contenu) gApercu.append(elementForme({ contenu, profId: prof.id }, true));
  }

  // --- Calques ------------------------------------------------------------------
  const superviseur = prof.role === 'superviseur';
  const estMien = (c) => c.profId === prof.id;
  const mesCalques = () => etat.calques.filter(estMien).sort((a, b) => b.ordre - a.ordre); // du dessus au dessous
  const calqueActif = () => mesCalques().find((c) => c.id === etat.actif) ?? null;
  /** Les miens : leur œil est enregistré. Ceux des autres : masqués au départ, sauf pour le superviseur. */
  const estVisible = (c) => (estMien(c) ? c.visible : etat.vus.get(c.id) ?? (superviseur && c.visible));

  function groupesDesAutres() {
    const groupes = new Map();
    for (const c of etat.calques.filter((x) => !estMien(x)).sort((a, b) => b.ordre - a.ordre)) {
      if (!groupes.has(c.profId)) groupes.set(c.profId, { id: c.profId, nom: c.profNom, calques: [] });
      groupes.get(c.profId).calques.push(c);
    }
    return [...groupes.values()].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  }

  /** Crée un calque au-dessus des miens, et l'active. */
  function nouveauCalque() {
    if (!etat.charge || !etat.exerciceId) return null;
    const miens = mesCalques();
    const { exerciceId } = etat;
    const c = {
      id: crypto.randomUUID(), profId: prof.id, profNom: prof.nom, visible: true, opacite: 100,
      nom: nomSuivant(miens.map((x) => x.nom)), ordre: (miens[0]?.ordre ?? -1) + 1,
    };
    etat.calques.push(c);
    etat.actif = c.id;
    dessiner();
    enregistrer(
      () => creerCalque({ id: c.id, driveFileId: fichier.id, eleveId: eleve.id, exerciceId, nom: c.nom, ordre: c.ordre }),
      () => oublierCalque(c.id),
    );
    return c;
  }

  function oublierCalque(id) {
    etat.calques = etat.calques.filter((c) => c.id !== id);
    etat.annotations = etat.annotations.filter((a) => a.calqueId !== id);
    etat.historique = etat.historique.filter((e) => e.annotation.calqueId !== id);
    if (etat.actif === id) etat.actif = mesCalques()[0]?.id ?? null;
    dessiner();
  }

  /** Change un de mes calques à l'écran, puis en base ; en cas d'échec, l'ancien état revient. */
  function changerCalque(c, champs) {
    const ancien = Object.fromEntries(Object.keys(champs).map((k) => [k, c[k]]));
    Object.assign(c, champs);
    dessiner();
    enregistrer(() => modifierCalque(c.id, champs), () => { Object.assign(c, ancien); dessiner(); });
  }

  const groupeSvg = (c) => gFormes.querySelector(`[data-dessin-calque="${c.id}"]`);
  const panneau = creerPanneauCalques(zoneCalques, {
    etat: () => ({
      charge: etat.charge,
      miens: mesCalques(),
      groupes: groupesDesAutres(),
      actif: etat.actif,
      estVisible,
      nombre: (c) => etat.annotations.filter((a) => a.calqueId === c.id).length,
    }),
    gestes: {
      creer: () => nouveauCalque(),
      activer(id) { etat.actif = id; panneau.afficher(); },
      renommer: (c, nom) => changerCalque(c, { nom }),
      montrer(c, visible) {
        if (estMien(c)) { changerCalque(c, { visible }); return; }
        etat.vus.set(c.id, visible);
        dessiner();
      },
      montrerGroupe(g, visible) {
        for (const c of g.calques) etat.vus.set(c.id, visible);
        dessiner();
      },
      apercuOpacite: (c, opacite) => groupeSvg(c)?.setAttribute('opacity', opacite / 100),
      opacite: (c, opacite) => changerCalque(c, { opacite }),
      ordonner(liste) { // du dessus au dessous
        liste.forEach((c, i) => {
          const ordre = liste.length - 1 - i;
          if (c.ordre !== ordre) changerCalque(c, { ordre });
        });
        dessiner();
      },
      async supprimer(c) {
        const n = etat.annotations.filter((a) => a.calqueId === c.id).length;
        if (n && !(await confirmer({
          titre: `Supprimer le calque « ${c.nom} » ?`,
          corps: `${n > 1 ? `Ses ${n} dessins seront perdus` : 'Son dessin sera perdu'} définitivement.`,
          libelle: 'Supprimer le calque',
        }))) return;
        if (etat.detruit || !etat.calques.includes(c)) return; // image ou exercice changé entre-temps
        oublierCalque(c.id);
        enregistrer(() => supprimerCalque(c.id), () => chargerLesAnnotations());
      },
    },
  });

  panneau.afficher();

  // --- Outils -----------------------------------------------------------------
  function choisirOutil(cle) {
    abandonnerGeste();
    etat.outil = cle;
    ecrirePrefs({ outil: etat.outil, couleur: etat.couleur });
    majBarre();
  }

  function choisirCouleur(hex) {
    etat.couleur = hex;
    ecrirePrefs({ outil: etat.outil, couleur: etat.couleur });
    saisie.style.color = hex;
    majBarre();
  }

  function basculerMasque() {
    etat.toutMasque = !etat.toutMasque;
    majBarre();
    dessiner();
  }

  // --- Enregistrement -----------------------------------------------------------
  function enregistrer(operation, siEchec) {
    etat.enCours += 1;
    afficherEnregistrement('Enregistrement…');
    file = file
      .then(operation)
      .then(() => {
        etat.enCours -= 1;
        if (!etat.enCours) afficherEnregistrement('Enregistré', false, DUREE_ENREGISTRE);
      })
      .catch((err) => {
        etat.enCours -= 1;
        siEchec?.();
        afficherEnregistrement(`Non enregistré : ${err.message}`, true);
      });
    return file;
  }

  const retirer = (id) => {
    etat.annotations = etat.annotations.filter((a) => a.id !== id);
    dessiner();
  };
  const remettre = (a) => {
    if (!etat.annotations.some((x) => x.id === a.id)) {
      etat.annotations.push(a);
      etat.annotations.sort((x, y) => x.creeLe.localeCompare(y.creeLe));
    }
    dessiner();
  };
  const oublier = (id) => { etat.historique = etat.historique.filter((e) => e.annotation.id !== id); };

  function ajouterForme(contenu) {
    if (!valider(contenu)) return;
    if (!etat.charge) {
      afficherEnregistrement('Dessin non gardé : calques pas encore chargés. Réessayez, ou cliquez sur « Actualiser ».', true);
      return;
    }
    const calque = calqueActif() ?? nouveauCalque(); // premier trait : « Calque 1 »
    if (!calque) return;
    if (!calque.visible) changerCalque(calque, { visible: true }); // on voit toujours ce qu'on dessine
    const a = { id: crypto.randomUUID(), calqueId: calque.id, profId: prof.id, profNom: prof.nom, contenu, creeLe: new Date().toISOString() };
    etat.annotations.push(a);
    etat.historique.push({ type: 'creation', annotation: a });
    dessiner();
    // En cas d'échec la forme disparaît : on ne laisse jamais croire qu'elle est enregistrée.
    enregistrer(
      () => creerAnnotation({ id: a.id, driveFileId: fichier.id, eleveId: eleve.id, calqueId: calque.id, contenu }),
      () => { retirer(a.id); oublier(a.id); },
    );
  }

  function effacer(a) {
    retirer(a.id);
    etat.historique.push({ type: 'effacement', annotation: a });
    enregistrer(() => supprimerAnnotation(a.id), () => { remettre(a); oublier(a.id); });
  }

  /** Ctrl+Z : défait ma dernière création ou mon dernier effacement sur cette image. */
  function annuler() {
    abandonnerGeste();
    const entree = etat.historique.pop();
    if (!entree) {
      afficherEnregistrement('Rien à annuler', false, DUREE_ENREGISTRE);
      return;
    }
    const a = entree.annotation;
    if (entree.type === 'creation') {
      retirer(a.id);
      enregistrer(() => supprimerAnnotation(a.id), () => remettre(a));
    } else {
      remettre(a);
      enregistrer(
        () => creerAnnotation({ id: a.id, driveFileId: fichier.id, eleveId: eleve.id, calqueId: a.calqueId, contenu: a.contenu }),
        () => retirer(a.id),
      );
    }
  }

  // --- Souris / stylet ----------------------------------------------------------
  const relatif = (ev) => versRelatif(ev.clientX, ev.clientY, image.getBoundingClientRect());

  function formeSous(ev) {
    const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('[data-annotation]');
    return el ? etat.annotations.find((a) => a.id === el.dataset.annotation) ?? null : null;
  }

  function gommer(ev) {
    const a = formeSous(ev);
    if (!a) return;
    if (a.profId !== prof.id) {
      if (etat.geste?.refus !== a.id) {
        afficherEnregistrement(`Annotation de ${a.profNom} : seul son auteur peut l'effacer.`, false, 2 * DUREE_ENREGISTRE);
        if (etat.geste) etat.geste.refus = a.id;
      }
      return;
    }
    effacer(a);
  }

  function survoler(ev) {
    const a = formeSous(ev);
    scene.classList.toggle('vi-refus', Boolean(a && etat.outil === 'gomme' && a.profId !== prof.id));
    if (!a) {
      bulle.hidden = true;
      return;
    }
    const r = scene.getBoundingClientRect();
    bulle.textContent = `${a.profNom} — ${dateCourte(a.creeLe)}`;
    bulle.style.left = `${ev.clientX - r.left + 14}px`;
    bulle.style.top = `${ev.clientY - r.top + 14}px`;
    bulle.hidden = false;
  }

  // --- Téléphone : au doigt, pas de dessin (disponible sur ordinateur). Pincer = zoom, double tap = ajuster,
  // glisser à plat (image ajustée) = fichier voisin, tap = plein écran. Écouté avant les gestes de la souris.
  const doigts = new Map();
  let toucher = null; // { x, y, tx, ty, bouge } : un doigt ; { d0, z0, m0, tx, ty } : deux
  let dernierTap = 0;
  let minuterieTap = null;
  const signaler = (nom, detail) => zone.dispatchEvent(new CustomEvent(nom, { bubbles: true, detail }));
  const milieu = () => { const [a, b] = [...doigts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
  const auDoigt = (ev) => ev.pointerType === 'touch' && surTelephone();
  scene.addEventListener('pointerdown', (ev) => {
    if (!auDoigt(ev)) return;
    ev.stopImmediatePropagation();
    ev.preventDefault();
    if (!etat.l) return;
    const r = scene.getBoundingClientRect();
    doigts.set(ev.pointerId, { x: ev.clientX - r.left, y: ev.clientY - r.top });
    try { scene.setPointerCapture(ev.pointerId); } catch { /* doigt déjà levé */ }
    if (doigts.size === 2) {
      const m = milieu();
      toucher = { pince: true, d0: m.d, z0: etat.zoom, m0: m, tx: etat.tx, ty: etat.ty };
    } else if (doigts.size === 1) {
      toucher = { x: ev.clientX, y: ev.clientY, tx: etat.tx, ty: etat.ty, ajuste: etat.ajuste, bouge: false };
    }
  }, { capture: true });
  scene.addEventListener('pointermove', (ev) => {
    if (!auDoigt(ev)) return;
    ev.stopImmediatePropagation();
    if (!doigts.has(ev.pointerId) || !toucher) return;
    const r = scene.getBoundingClientRect();
    doigts.set(ev.pointerId, { x: ev.clientX - r.left, y: ev.clientY - r.top });
    if (toucher.pince && doigts.size >= 2) {
      const m = milieu();
      const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, toucher.z0 * m.d / toucher.d0));
      const k = zoom / toucher.z0;
      etat.zoom = zoom;
      etat.tx = m.x - (toucher.m0.x - toucher.tx) * k;
      etat.ty = m.y - (toucher.m0.y - toucher.ty) * k;
      etat.ajuste = false;
      appliquerTransformation();
      return;
    }
    if (toucher.pince) return;
    const dx = ev.clientX - toucher.x, dy = ev.clientY - toucher.y;
    toucher.dx = dx; // retenus : au relâchement, certains navigateurs tactiles donnent (0, 0)
    toucher.dy = dy;
    if (!toucher.bouge && Math.hypot(dx, dy) < 8) return;
    toucher.bouge = true;
    // Ajustée : l'image suit le doigt à l'horizontale (on tourne la page) ; zoomée : on la déplace.
    etat.tx = toucher.tx + dx;
    if (!toucher.ajuste) { etat.ty = toucher.ty + dy; etat.ajuste = false; }
    appliquerTransformation();
  }, { capture: true });
  const leverDoigt = (ev) => {
    if (!auDoigt(ev)) return;
    ev.stopImmediatePropagation();
    if (!doigts.delete(ev.pointerId) || !toucher) return;
    const t = toucher;
    if (t.pince) {
      if (doigts.size) return; // le second doigt se lève ensuite
      toucher = null;
      const r = scene.getBoundingClientRect();
      if (etat.l * etat.zoom < r.width && etat.h * etat.zoom < r.height) ajuster(); // plus petit que l'écran : ajustée
      return;
    }
    toucher = null;
    if (ev.type === 'pointercancel') { if (t.ajuste) ajuster(); return; }
    const dx = t.dx ?? 0, dy = t.dy ?? 0;
    if (t.bouge) {
      if (t.ajuste) {
        if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) signaler('glisser-fichier', dx < 0 ? 1 : -1);
        ajuster(); // revient en place (ou s'en va, si un autre fichier s'ouvre)
      }
      return;
    }
    // Tap : simple = plein écran (après un court délai), double = ajuster.
    const maintenant = performance.now();
    if (maintenant - dernierTap < 300) {
      clearTimeout(minuterieTap);
      dernierTap = 0;
      ajuster();
      return;
    }
    dernierTap = maintenant;
    minuterieTap = setTimeout(() => signaler('tap-image'), 300);
  };
  scene.addEventListener('pointerup', leverDoigt, { capture: true });
  scene.addEventListener('pointercancel', leverDoigt, { capture: true });

  scene.addEventListener('pointerdown', (ev) => {
    if (!etat.l || ev.target === saisie) return;
    if (ev.button !== 0 && ev.button !== 1) return;
    if (!saisie.hidden) validerTexte();
    ev.preventDefault();
    scene.focus({ preventScroll: true });
    if (couleursOuvertes) montrerCouleurs(false);
    bulle.hidden = true;
    const outil = etat.espace || ev.button === 1 ? 'deplacer' : etat.outil;
    const p = relatif(ev);

    if (outil === 'texte') {
      ouvrirSaisie(p);
      return;
    }
    if (outil === 'deplacer') etat.geste = { type: 'deplacer', x: ev.clientX, y: ev.clientY, tx: etat.tx, ty: etat.ty };
    else if (outil === 'pinceau') etat.geste = { type: 'pinceau', points: [p] };
    else if (outil === 'fleche' || outil === 'rect') etat.geste = { type: outil, de: p, a: p };
    else if (outil === 'gomme') {
      etat.geste = { type: 'gomme' };
      gommer(ev);
    }
    scene.setPointerCapture(ev.pointerId);
    if (outil === 'deplacer') scene.classList.add('vi-saisi');
    dessinerApercu();
  });

  scene.addEventListener('pointermove', (ev) => {
    const g = etat.geste;
    if (!g) {
      survoler(ev);
      return;
    }
    if (g.type === 'deplacer') {
      etat.tx = g.tx + ev.clientX - g.x;
      etat.ty = g.ty + ev.clientY - g.y;
      etat.ajuste = false;
      appliquerTransformation();
      return;
    }
    if (g.type === 'gomme') {
      gommer(ev);
      return;
    }
    if (g.type === 'pinceau') {
      for (const e of ev.getCoalescedEvents?.() ?? [ev]) g.points.push(relatif(e));
    } else {
      g.a = relatif(ev);
    }
    dessinerApercu();
  });

  function terminerGeste() {
    const g = etat.geste;
    etat.geste = null;
    gApercu.replaceChildren();
    scene.classList.remove('vi-saisi');
    if (!g) return;
    const ratio = etat.h / etat.l;
    if (g.type === 'pinceau') {
      const points = simplifier(g.points, ratio);
      ajouterForme(contenuTrait(points.length > 1 ? points : [points[0], points[0]], etat.couleur));
    } else if (g.type === 'fleche' && !tropPetit(g.de, g.a, ratio)) {
      ajouterForme(contenuFleche(g.de, g.a, etat.couleur));
    } else if (g.type === 'rect' && !tropPetit(g.de, g.a, ratio)) {
      ajouterForme(contenuRect(g.de, g.a, etat.couleur));
    }
  }
  scene.addEventListener('pointerup', terminerGeste);
  scene.addEventListener('pointercancel', () => abandonnerGeste());
  scene.addEventListener('pointerleave', () => { if (!etat.geste) bulle.hidden = true; });

  function abandonnerGeste() {
    etat.geste = null;
    gApercu.replaceChildren();
    scene.classList.remove('vi-saisi');
    if (!saisie.hidden) fermerSaisie();
  }

  scene.addEventListener('wheel', (ev) => {
    if (!etat.l) return;
    ev.preventDefault();
    const r = scene.getBoundingClientRect();
    const delta = ev.deltaMode === 1 ? ev.deltaY * 16 : ev.deltaY;
    const intensite = ev.ctrlKey ? 0.01 : 0.0015; // pincement trackpad = ctrl + molette
    zoomer(Math.exp(-delta * intensite), ev.clientX - r.left, ev.clientY - r.top);
  }, { passive: false });

  // --- Texte --------------------------------------------------------------------
  function positionnerSaisie() {
    if (saisie.hidden || !etat.positionTexte) return;
    const [x, y] = etat.positionTexte;
    saisie.style.left = `${etat.tx + x * etat.l * etat.zoom}px`;
    saisie.style.top = `${etat.ty + y * etat.h * etat.zoom}px`;
    saisie.style.fontSize = `${Math.max(12, TAILLE_TEXTE * reference(etat.l, etat.h) * etat.zoom)}px`;
  }

  function ouvrirSaisie(position) {
    etat.positionTexte = position;
    saisie.value = '';
    saisie.style.color = etat.couleur;
    saisie.hidden = false;
    positionnerSaisie();
    // Focus immédiat : la première lettre tapée ne doit jamais partir aux raccourcis.
    // (pointerdown a appelé preventDefault : le clic ne reprend pas le focus ensuite.)
    saisie.focus({ preventScroll: true });
  }

  function fermerSaisie() {
    saisie.hidden = true;
    saisie.value = '';
    etat.positionTexte = null;
    scene.focus({ preventScroll: true });
  }

  function validerTexte() {
    const texte = saisie.value.trim();
    const position = etat.positionTexte;
    fermerSaisie();
    if (texte && position) ajouterForme(contenuTexte(position, texte, etat.couleur));
  }

  saisie.addEventListener('keydown', (ev) => {
    // Pendant la saisie, aucune touche ne remonte jusqu'aux raccourcis.
    ev.stopPropagation();
    if (ev.key === 'Enter') { ev.preventDefault(); validerTexte(); }
    if (ev.key === 'Escape') { ev.preventDefault(); fermerSaisie(); }
  });
  saisie.addEventListener('blur', () => { if (!saisie.hidden) validerTexte(); });

  // --- Clavier ------------------------------------------------------------------
  function surTouche(ev) {
    if (raccourcisInactifs(ev)) return;
    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && ev.key.toLowerCase() === 'z' && !ev.shiftKey) {
      ev.preventDefault();
      annuler();
      return;
    }
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.code === 'Space' || ev.key === ' ') {
      ev.preventDefault();
      if (!etat.espace) { etat.espace = true; majBarre(); }
      return;
    }
    if (ev.key === 'Escape') { // ce qu'Échap interrompt ici ne remonte pas (retour au Tableau)
      if (etat.geste || couleursOuvertes || !saisie.hidden) ev.preventDefault();
      abandonnerGeste();
      if (couleursOuvertes) montrerCouleurs(false);
      return;
    }
    const couleur = couleurDeTouche(ev);
    if (couleur) { choisirCouleur(couleur.hex); return; }
    const touche = ev.key.toLowerCase();
    const outil = OUTILS.find((o) => o.touche === touche);
    if (outil) { choisirOutil(outil.cle); return; }
    if (touche === 'f') ajuster();
    if (touche === 'h') basculerMasque();
  }
  function surRelache(ev) {
    if (ev.code === 'Space' || ev.key === ' ') { etat.espace = false; majBarre(); }
  }
  function surPerteFocus() { etat.espace = false; majBarre(); }
  document.addEventListener('keydown', surTouche);
  document.addEventListener('keyup', surRelache);
  window.addEventListener('blur', surPerteFocus);

  const observateur = new ResizeObserver(() => { if (etat.ajuste) ajuster(); });
  observateur.observe(scene);

  // --- Chargement ---------------------------------------------------------------
  async function chargerLesAnnotations() {
    etat.lecture += 1;
    const { lecture } = etat;
    try {
      await file.catch(() => {}); // ce qui vient d'être dessiné doit être en base avant de relire
      const { calques, annotations } = etat.exerciceId
        ? await chargerCalques({ driveFileId: fichier.id, exerciceId: etat.exerciceId })
        : { calques: [], annotations: [] };
      if (etat.detruit || lecture !== etat.lecture || etat.enCours) return; // dépassée entre-temps
      etat.calques = calques;
      etat.annotations = annotations;
      etat.charge = true;
      if (!calqueActif()) etat.actif = mesCalques()[0]?.id ?? null;
      dessiner();
    } catch (err) {
      afficherEnregistrement(`Annotations non chargées : ${err.message}`, true);
    }
  }

  async function charger() {
    majBarre();
    try {
      image.src = await urlImage(fichier.id);
      await image.decode();
    } catch (err) {
      if (etat.detruit) return;
      message.textContent = err?.name === 'EncodingError'
        ? "Image illisible : ce fichier n'est pas une image JPG ou PNG valide. Ouvrez-le dans le Drive pour vérifier."
        : `Impossible de charger l'image : ${err.message}`;
      message.classList.add('erreur');
      zoneCalques.hidden = true;
      return; // rien à annoter : ni outils ni calques
    }
    if (etat.detruit) return;
    etat.l = image.naturalWidth;
    etat.h = image.naturalHeight;
    plan.style.width = `${etat.l}px`;
    plan.style.height = `${etat.h}px`;
    calque.setAttribute('viewBox', `0 0 ${etat.l} ${etat.h}`);
    message.hidden = true;
    plan.hidden = false;
    outils.hidden = false;
    ajuster();
    await chargerLesAnnotations();
  }

  panneau.afficher();
  zoneCalques.hidden = false;
  charger();

  const avantDepart = (ev) => { if (etat.enCours) { ev.preventDefault(); ev.returnValue = ''; } };
  window.addEventListener('beforeunload', avantDepart);

  return {
    idFichier: fichier.id,
    recharger: () => chargerLesAnnotations(),
    /** Montre les calques d'un autre exercice. */
    changerExercice(nouveau) {
      abandonnerGeste();
      etat.exerciceId = nouveau.id;
      etat.charge = false;
      etat.calques = [];
      etat.annotations = [];
      etat.historique = [];
      etat.actif = null;
      etat.vus.clear();
      afficherEnregistrement('');
      dessiner();
      return chargerLesAnnotations();
    },
    /** Promesse résolue quand les annotations en cours d'enregistrement sont écrites. */
    attendre: () => file,
    detruire() {
      etat.detruit = true;
      clearTimeout(minuterieEtat);
      clearTimeout(minuterieTap);
      document.removeEventListener('keydown', surTouche);
      document.removeEventListener('keyup', surRelache);
      window.removeEventListener('blur', surPerteFocus);
      window.removeEventListener('beforeunload', avantDepart);
      observateur.disconnect();
      panneau.detruire();
      zoneCalques.hidden = true;
    },
  };
}
