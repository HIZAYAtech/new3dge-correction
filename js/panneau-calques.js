// Panneau des calques d'une image, façon Photoshop : le premier de la liste est au-dessus.
// Il n'affiche et ne modifie rien lui-même : il transmet les gestes à la visionneuse.

import { h, vider } from './dom.js';
import { deplacer } from './ordre-calques.js';

const NOM_MAX = 60;
const SEUIL_GLISSER = 5; // px
const DOUBLE_CLIC = 450; // ms

/**
 * @param zone    élément qui reçoit le panneau
 * @param etat    () => { miens: calque[], groupes: [{ id, nom, calques }], actif: id|null,
 *                        estVisible: (calque) => boolean, nombre: (calque) => number }
 * @param gestes  { creer, activer, renommer, supprimer, montrer, montrerGroupe, apercuOpacite, opacite, ordonner }
 */
export function creerPanneauCalques(zone, { etat, gestes }) {
  let renomme = null; // calque en cours de renommage
  let glisse = null; // { id, y, pointeur, bouge, ordre }
  let dernierClic = { id: null, t: 0 };

  const oeil = (visible, quoi, onclick) => h('button', {
    type: 'button', class: 'calque-oeil', 'aria-pressed': String(visible),
    title: `${visible ? 'Masquer' : 'Afficher'} ${quoi}`, 'aria-label': `${visible ? 'Masquer' : 'Afficher'} ${quoi}`,
    onclick: (ev) => { ev.stopPropagation(); onclick(!visible); },
  }, visible ? '👁' : '–');

  function champNom(c) {
    let fini = false;
    const terminer = (garder) => {
      if (fini) return;
      fini = true;
      renomme = null;
      const nom = champ.value.trim().slice(0, NOM_MAX);
      if (garder && nom && nom !== c.nom) gestes.renommer(c, nom); else afficher();
    };
    const champ = h('input', {
      type: 'text', class: 'calque-champ', maxlength: NOM_MAX, 'aria-label': 'Nom du calque',
      onkeydown: (ev) => {
        ev.stopPropagation(); // aucun raccourci pendant la saisie
        if (ev.isComposing) return;
        if (ev.key === 'Enter') terminer(true);
        if (ev.key === 'Escape') terminer(false);
      },
      onblur: () => terminer(true),
    });
    champ.value = c.nom;
    return champ;
  }

  function ligne(c, mien) {
    const { actif, estVisible, nombre } = etat();
    const n = nombre(c);
    return h('li', {
      class: `calque ${mien ? 'mien' : 'verrouille'} ${mien && c.id === actif ? 'actif' : ''} ${estVisible(c) ? '' : 'masque'}`,
      'data-calque': c.id,
      'aria-current': mien && c.id === actif ? 'true' : null,
    },
    oeil(estVisible(c), `le calque ${c.nom}`, (v) => gestes.montrer(c, v)),
    renomme === c.id ? champNom(c) : h('span', {
      class: 'calque-nom',
      title: mien ? `${c.nom}\nDouble-clic pour renommer, glisser pour réordonner` : c.nom,
    }, c.nom),
    h('span', { class: 'discret calque-nombre', title: `${n} dessin${n > 1 ? 's' : ''}` }, n),
    mien ? h('button', {
      type: 'button', class: 'calque-supprimer', title: `Supprimer le calque ${c.nom}`, 'aria-label': `Supprimer le calque ${c.nom}`,
      onclick: (ev) => { ev.stopPropagation(); gestes.supprimer(c); },
    }, '×') : null);
  }

  function afficher() {
    if (glisse?.bouge) return; // ne pas contrarier un glisser en cours
    const { miens, groupes, actif, estVisible } = etat();
    const calqueActif = miens.find((c) => c.id === actif);
    const valeur = h('span', { class: 'calque-pourcent' }, calqueActif ? `${calqueActif.opacite} %` : '—');
    const curseur = h('input', {
      type: 'range', min: 0, max: 100, step: 1, 'aria-label': 'Opacité du calque actif', disabled: !calqueActif,
      oninput: (ev) => { valeur.textContent = `${ev.target.value} %`; gestes.apercuOpacite(calqueActif, Number(ev.target.value)); },
      onchange: (ev) => gestes.opacite(calqueActif, Number(ev.target.value)),
    });
    curseur.value = calqueActif?.opacite ?? 100;
    const curseurActif = zone.contains(document.activeElement) && document.activeElement.type === 'range';

    vider(zone,
      h('div', { class: 'calques-tete' },
        h('h2', null, 'Calques'),
        h('button', { type: 'button', class: 'secondaire', title: 'Nouveau calque', onclick: () => gestes.creer() }, '+ Calque')),
      h('label', { class: 'calques-opacite' }, 'Opacité', curseur, valeur),
      miens.length
        ? h('ol', { class: 'calques-liste calques-miens' }, miens.map((c) => ligne(c, true)))
        : h('p', { class: 'discret calques-vide' }, 'Le premier trait crée « Calque 1 ».'),
      groupes.map((g) => {
        const visible = g.calques.some(estVisible);
        return h('div', { class: 'calques-groupe', 'data-prof': g.id },
          h('div', { class: 'calques-groupe-tete' },
            oeil(visible, `les calques de ${g.nom}`, (v) => gestes.montrerGroupe(g, v)),
            h('span', { class: 'calque-nom', title: `Calques de ${g.nom}, verrouillés` }, `🔒 ${g.nom}`)),
          h('ol', { class: 'calques-liste' }, g.calques.map((c) => ligne(c, false))));
      }));
    const champ = zone.querySelector('.calque-champ');
    if (champ) { champ.focus({ preventScroll: true }); champ.select(); } // tout de suite : la première lettre ne va pas aux raccourcis
    if (curseurActif) curseur.focus({ preventScroll: true }); // réglage au clavier
  }

  // --- Activer (clic) et réordonner (glisser) -----------------------------------
  const ligneDe = (el) => el.closest?.('.calque.mien');

  function surAppui(ev) {
    const li = ligneDe(ev.target);
    if (ev.button !== 0 || !li || ev.target.closest('button, input')) return;
    glisse = { id: li.dataset.calque, y: ev.clientY, pointeur: ev.pointerId, bouge: false, ordre: null };
  }

  function surMouvement(ev) {
    if (!glisse || ev.pointerId !== glisse.pointeur) return;
    if (!glisse.bouge && Math.abs(ev.clientY - glisse.y) < SEUIL_GLISSER) return;
    glisse.bouge = true;
    ev.preventDefault();
    const liste = zone.querySelector('.calques-miens');
    const li = [...liste.children].find((x) => x.dataset.calque === glisse.id);
    li.classList.add('glisse');
    const autres = [...liste.children].filter((x) => x !== li);
    const vers = autres.filter((x) => { const r = x.getBoundingClientRect(); return ev.clientY > r.top + r.height / 2; }).length;
    liste.insertBefore(li, autres[vers] ?? null);
    glisse.ordre = vers;
  }

  function surRelache(ev) {
    if (!glisse || ev.pointerId !== glisse.pointeur) return;
    const { id, bouge, ordre } = glisse;
    glisse = null;
    if (!bouge) {
      if (ev.type !== 'pointerup') return;
      // Activer redessine la liste : le navigateur ne verrait pas le double-clic.
      const double = dernierClic.id === id && ev.timeStamp - dernierClic.t < DOUBLE_CLIC;
      dernierClic = { id, t: ev.timeStamp };
      if (double) renomme = id;
      gestes.activer(id);
      return;
    }
    const { miens } = etat();
    const nouveau = deplacer(miens, id, ordre);
    if (ev.type === 'pointerup' && nouveau.some((c, i) => c !== miens[i])) gestes.ordonner(nouveau);
    else afficher();
  }

  zone.addEventListener('pointerdown', surAppui);
  window.addEventListener('pointermove', surMouvement);
  window.addEventListener('pointerup', surRelache);
  window.addEventListener('pointercancel', surRelache);
  zone.hidden = false;

  return {
    afficher,
    detruire() {
      zone.removeEventListener('pointerdown', surAppui);
      window.removeEventListener('pointermove', surMouvement);
      window.removeEventListener('pointerup', surRelache);
      window.removeEventListener('pointercancel', surRelache);
      vider(zone);
      zone.hidden = true;
    },
  };
}
