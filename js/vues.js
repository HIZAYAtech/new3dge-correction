import { h } from './dom.js';

/** Contenu de la cellule « Livraison » : x/y, barre, anomalies. */
export function avancement(res) {
  const pct = res.total ? Math.round((res.presents / res.total) * 100) : 0;
  return [
    h('span', { class: 'compte' }, `${res.presents}/${res.total}`),
    h('span', { class: 'progression', role: 'img', 'aria-label': `${pct} %` },
      h('span', { style: `width:${pct}%` })),
    res.anomalies
      ? h('span', { class: 'alerte', title: `${res.anomalies} fichier(s) à vérifier` }, `⚠ ${res.anomalies}`)
      : null,
    res.departement ? null : h('span', { class: 'discret', title: 'Département non renseigné : seuls les éléments communs sont comptés.' }, 'éléments communs'),
  ];
}

/** Compteur « x/y » avec barre (colonne Correction). */
export function progression(fait, total, titre) {
  const pct = total ? Math.round((fait / total) * 100) : 0;
  return [
    h('span', { class: 'compte', title: titre }, `${fait}/${total}`),
    h('span', { class: `progression${fait === total && total ? ' complete' : ''}`, role: 'img', 'aria-label': `${pct} %` },
      h('span', { style: `width:${pct}%` })),
  ];
}
