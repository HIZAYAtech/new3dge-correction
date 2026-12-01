import { exigerProf } from './auth.js';
import { afficherEntete } from './entete.js';
import { listerEleves, FILTRES, filtreCourant, choisirFiltre, nomComplet } from './eleves.js';
import { arbreEleve, viderCache, heureLecture } from './drive.js';
import { evaluer } from './checklist.js';
import { h, vider } from './dom.js';
import { avancement } from './vues.js';

const prof = await exigerProf();
if (prof) await demarrer(prof);

async function demarrer(prof) {
  if (window.location.hash) history.replaceState(null, '', window.location.pathname);
  afficherEntete(prof);
  document.getElementById('page').hidden = false;

  const corps = document.getElementById('lignes');
  const etat = document.getElementById('etat-drive');
  const btnActualiser = document.getElementById('btn-actualiser');
  const zoneFiltres = document.getElementById('filtres');

  let eleves;
  try {
    eleves = await listerEleves();
  } catch {
    vider(corps, h('tr', null, h('td', { colspan: 3, class: 'erreur' }, 'Impossible de charger la liste des élèves.')));
    return;
  }
  if (eleves.length === 0) {
    vider(corps, h('tr', null, h('td', { colspan: 3, class: 'discret' }, 'Aucun élève dans la base.')));
    return;
  }

  // Lignes
  const lignes = new Map();
  for (const e of eleves) {
    const livraison = h('td', { class: 'livraison' });
    const ouvrir = () => { window.location.href = `eleve.html?id=${e.id}`; };
    const tr = h('tr', { class: 'cliquable', onclick: ouvrir },
      h('td', null, h('a', { href: `eleve.html?id=${e.id}`, onclick: (ev) => ev.stopPropagation() }, nomComplet(e))),
      h('td', null, e.departement
        ? h('span', { class: `badge dept-${e.departement}` }, e.departement)
        : h('span', { class: 'discret' }, 'non renseigné')),
      livraison);
    lignes.set(e.id, { tr, livraison });
    corps.append(tr);
  }

  // Filtres
  function afficherFiltres() {
    const courant = filtreCourant();
    vider(zoneFiltres, FILTRES.map((f) => h('button', {
      type: 'button',
      class: 'filtre',
      'aria-pressed': String(f.cle === courant.cle),
      onclick: () => { choisirFiltre(f.cle); afficherFiltres(); },
    }, `${f.libelle} `, h('span', { class: 'discret' }, eleves.filter(f.garde).length))));
    for (const e of eleves) lignes.get(e.id).tr.hidden = !courant.garde(e);
  }
  afficherFiltres();

  // Lecture du Drive (cache de session, sauf « Actualiser »)
  let generation = 0;
  async function charger(forcer) {
    const gen = ++generation;
    btnActualiser.disabled = true;
    etat.textContent = 'Lecture du Drive…';
    const lus = [];
    let erreurs = 0;

    await Promise.all(eleves.map(async (e) => {
      const { livraison } = lignes.get(e.id);
      if (!e.drive_folder_id) {
        vider(livraison, h('span', { class: 'discret' }, 'pas de dossier Drive'));
        return;
      }
      if (forcer || !livraison.hasChildNodes()) vider(livraison, h('span', { class: 'discret' }, '…'));
      try {
        const { arbre, lu } = await arbreEleve(e.drive_folder_id, { forcer });
        if (gen !== generation) return;
        vider(livraison, avancement(evaluer(arbre, e)));
        lus.push(lu);
      } catch (err) {
        if (gen !== generation) return;
        erreurs += 1;
        vider(livraison, h('span', { class: 'erreur', title: err.message }, 'Drive illisible'));
      }
    }));

    if (gen !== generation) return;
    btnActualiser.disabled = false;
    etat.textContent = erreurs
      ? `${erreurs} dossier(s) illisible(s) : Actualiser pour réessayer`
      : lus.length ? `Drive lu à ${heureLecture(Math.min(...lus))}` : '';
  }

  btnActualiser.addEventListener('click', () => {
    viderCache();
    charger(true);
  });
  charger(false);
}
