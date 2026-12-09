// Panneau des calques d'une image, façon Photoshop : le premier de la liste est au-dessus.
// Il n'affiche et ne modifie rien lui-même : il transmet les gestes à la visionneuse.

import { h, vider } from './dom.js';
import { boutonIcone, icone, reglage } from './charte.js';
import { deplacer } from './ordre-calques.js';

const NOM_MAX = 60;
const SEUIL_GLISSER = 5; // px
const DOUBLE_CLIC = 450; // ms
const BORD = 16; // px : zone où glisser fait défiler
const PAS = 8; // px par mouvement

/**
 * @param zone    élément qui reçoit le panneau
 * @param etat    () => { charge: boolean, miens: calque[], groupes: [{ id, nom, calques }], actif: id|null,
 *                        estVisible: (calque) => boolean, nombre: (calque) => number }
 * @param gestes  { creer, activer, renommer, supprimer, montrer, montrerGroupe, apercuOpacite, opacite, ordonner }
 */
export function creerPanneauCalques(zone, { etat, gestes }) {
  let renomme = null; // calque en cours de renommage
  let glisse = null; // { id, y, pointeur, bouge, ordre }
  let dernierClic = { id: null, t: 0 };

  const oeil = (visible, quoi, surClic) => boutonIcone(visible ? 'oeil' : 'oeilBarre', `${visible ? 'Masquer' : 'Afficher'} ${quoi}`, () => surClic(!visible), 16);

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
    mien ? boutonIcone('corbeille', `Supprimer le calque ${c.nom}`, () => gestes.supprimer(c), 16) : null,
    h('span', { class: 'calque-nombre', title: `${n} dessin${n > 1 ? 's' : ''}` }, n));
  }

  const opacite = reglage({
    libelle: 'Opacité',
    surApercu: (v) => { if (calqueActif) gestes.apercuOpacite(calqueActif, v); },
    surChoix: (v) => { if (calqueActif) gestes.opacite(calqueActif, v); },
  });
  const liste = h('div', { class: 'calques-corps' });
  vider(zone,
    h('div', { class: 'calques-tete' }, h('h2', { class: 'notation-titre' }, 'Calques'), boutonIcone('plus', 'Nouveau calque', () => gestes.creer())),
    opacite.element, liste);
  let calqueActif = null;

  function afficher() {
    if (glisse?.bouge) return; // ne pas contrarier un glisser en cours
    const { charge, miens, groupes, actif, estVisible } = etat();
    const defilement = liste.scrollTop;
    const avant = calqueActif?.id;
    calqueActif = miens.find((c) => c.id === actif) ?? null;
    opacite.element.hidden = !calqueActif;
    opacite.definir(calqueActif?.opacite ?? 100, Boolean(calqueActif));
    vider(liste,
      miens.length
        ? h('ol', { class: 'calques-liste calques-miens' }, miens.map((c) => ligne(c, true)))
        : charge && h('p', { class: 'calques-vide' }, 'Le premier trait crée « Calque 1 ».'),
      groupes.map((g) => h('div', { class: 'calques-groupe', 'data-prof': g.id },
        h('div', { class: 'calques-groupe-tete' },
          oeil(g.calques.some(estVisible), `les calques de ${g.nom}`, (v) => gestes.montrerGroupe(g, v)),
          h('span', { class: 'calque-nom', title: `Calques de ${g.nom}, verrouillés` }, g.nom),
          icone('cadenas', 14)),
        h('ol', { class: 'calques-liste' }, g.calques.map((c) => ligne(c, false))))));
    liste.scrollTop = defilement;
    if (calqueActif && calqueActif.id !== avant) liste.querySelector('.actif').scrollIntoView({ block: 'nearest' });
    const champ = zone.querySelector('.calque-champ');
    if (champ) { champ.focus({ preventScroll: true }); champ.select(); } // tout de suite : la première lettre ne va pas aux raccourcis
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
    const cadre = liste.getBoundingClientRect(); // au bord : la liste défile
    liste.scrollTop += (ev.clientY > cadre.bottom - BORD) * PAS - (ev.clientY < cadre.top + BORD) * PAS;
    const miens = zone.querySelector('.calques-miens');
    const li = [...miens.children].find((x) => x.dataset.calque === glisse.id);
    li.classList.add('glisse');
    const autres = [...miens.children].filter((x) => x !== li);
    const vers = autres.filter((x) => { const r = x.getBoundingClientRect(); return ev.clientY > r.top + r.height / 2; }).length;
    miens.insertBefore(li, autres[vers] ?? null);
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

  return {
    afficher,
    detruire() {
      zone.removeEventListener('pointerdown', surAppui);
      window.removeEventListener('pointermove', surMouvement);
      window.removeEventListener('pointerup', surRelache);
      window.removeEventListener('pointercancel', surRelache);
      vider(zone);
    },
  };
}
