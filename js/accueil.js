// Écran d'accueil, première page après la connexion (gabarit Accueil de la charte).
// Prof : « Bonjour Camille », ses exercices à corriger (seulement les siens), et une action :
// « Corriger Comp », puis « Reprendre la correction » une fois commencé.
// Superviseur : en plus, l'avancement de tous les exercices et leurs profs.
import { exigerProf } from './auth.js';
import { afficherCadre } from './entete.js';
import { listerEleves, retenirOrdre, nomComplet } from './eleves.js';
import { arbreEleve, preparerEleve } from './drive.js';
import { listerExercices, exerciceCourant, choisirExercice, chargerToutesNotes, listerVisites, listerAffectations } from './evaluations.js';
import { estAssigne, estSuperviseur, nomProf } from './droits.js';
import { avancement, indexParExercice, nouveauxDepots, resumeProf, resumeSuperviseur, salutation, texteAvancement, texteDepots, titreDate } from './avancement.js';
import { h, vider, messageChargement } from './dom.js';
import { etat, icone } from './charte.js';

const $ = (id) => document.getElementById(id);

const prof = await exigerProf();
if (prof) await demarrer(prof);

async function demarrer(prof) {
  if (window.location.hash) history.replaceState(null, '', window.location.pathname);
  afficherCadre(prof, 'accueil');
  $('titre').textContent = salutation(prof);
  $('date').textContent = titreDate(new Date());
  document.title = 'Accueil — Correction New3dge';
  $('page').hidden = false;
  const contenu = $('contenu');

  let eleves;
  let exercices;
  let evaluations;
  let visites;
  let profs;
  try {
    [eleves, exercices, evaluations, visites, profs] = await Promise.all([
      listerEleves(), listerExercices(), chargerToutesNotes(),
      listerVisites().catch(() => new Map()), // sans les visites, on ne compte pas les dépôts
      listerAffectations()]);
  } catch (err) {
    vider(contenu, h('p', { class: 'erreur' }, messageChargement('l’avancement des exercices', err)));
    return;
  }

  const superviseur = estSuperviseur(prof);
  const index = indexParExercice(evaluations);
  const etats = new Map(exercices.map((x) => [x.id, avancement(x, eleves, index.get(x.id))]));
  const miens = exercices.filter((x) => estAssigne(prof, x)); // un prof ne voit que ceux-là
  const reste = (x) => etats.get(x.id).total - etats.get(x.id).notes;

  /** Prochain élève à noter de cet exercice ; Promo s'il n'y en a plus. */
  function ouvrir(exercice, { noter = false } = {}) {
    const { prochain, concernes } = etats.get(exercice.id);
    choisirExercice(exercice.id);
    if (noter && prochain) {
      retenirOrdre(concernes); // J / K : de BASTARD à ZHANG, sans les élèves non concernés
      window.location.href = `eleve.html?id=${prochain.id}`;
    } else {
      window.location.href = 'promo.html';
    }
  }

  // --- Résumé et action principale ------------------------------------------------
  const morceaux = [];
  if (miens.length) morceaux.push(...resumeProf(miens.map((x) => ({ nom: x.nom, reste: reste(x) }))));
  if (superviseur) {
    const assignes = (x) => profs.filter((p) => p.exercices.includes(x.id));
    if (morceaux.length) morceaux.push(' ');
    morceaux.push(...resumeSuperviseur(exercices.map((x) => ({ assignes: assignes(x).length, termine: etats.get(x.id).termine }))));
  }
  const ouverture = h('div', { class: 'ouverture' });
  if (morceaux.length) {
    ouverture.append(h('p', { class: 'chapeau', id: 'resume' }, morceaux.map((m) => (typeof m === 'string' ? m : h('b', null, m.fort)))));
  } else {
    const responsables = profs.filter(estSuperviseur).map((p) => p.prenom || nomProf(p));
    const qui = responsables.length ? responsables.join(' ou ') : 'le superviseur';
    ouverture.append(h('p', { class: 'chapeau', id: 'resume' }, `Aucun exercice ne vous est attribué, contactez ${qui}.`));
  }
  // Le dernier exercice ouvert s'il reste à noter, sinon le premier.
  const enCours = miens.filter((x) => etats.get(x.id).prochain);
  const courant = exerciceCourant(exercices, prof);
  const cible = enCours.includes(courant) ? courant : enCours[0];
  if (cible) {
    // Commencé = au moins une note posée dans l'exercice (hors compte de test).
    const commence = (index.get(cible.id)?.size ?? 0) > 0;
    const prochain = `Prochain élève : ${nomComplet(etats.get(cible.id).prochain)}`;
    ouverture.append(h('div', { class: 'reprise' },
      h('button', { type: 'button', class: 'hz-btn hz-btn-primary', id: 'btn-reprendre', onclick: () => ouvrir(cible, { noter: true }) },
        commence ? 'Reprendre la correction' : `Corriger ${cible.nom}`),
      h('span', { class: 'destination' }, commence && miens.length > 1 ? `${cible.nom} · ${prochain}` : prochain,
        // Un seul exercice : pas de liste (elle redirait la phrase) ; les nouveaux dépôts, s'il y en a, ici.
        miens.length === 1 ? h('span', { class: 'depots', id: 'depots' }) : null)));
  }
  // Un seul exercice, avec l'action principale : la liste « À corriger » redirait la phrase et le bouton (épuré).
  const listeUtile = miens.length > 1 || !cible;
  const blocs = [ouverture];

  // --- Lignes -------------------------------------------------------------------------
  const metas = new Map(); // exercice → ligne de métadonnée de « À corriger »
  function ligne(exercice, meta, surClic) {
    const a = etats.get(exercice.id);
    const metaEl = meta == null ? null : h('span', { class: 'hz-list-meta' }, meta);
    const chevron = icone('droite', 16);
    chevron.classList.add('hz-list-chev');
    return {
      metaEl,
      element: h('li', null, h('button', { type: 'button', class: 'hz-list-row', 'data-exercice': exercice.id, onclick: surClic },
        h('span', { class: 'hz-list-main' }, h('span', { class: 'hz-list-title' }, exercice.nom), metaEl),
        h('span', { class: 'hz-list-trail' },
          a.termine ? etat('ok', 'Terminé') : h('span', { class: 'hz-list-value' }, texteAvancement(a)),
          chevron))),
    };
  }
  // Sans compteur à côté du titre (épuré) : la liste se compte d'un coup d'œil.
  const section = (id, titreSection, lignes) => h('section', { class: 'hz-section', id, 'aria-labelledby': `${id}-titre` },
    h('div', { class: 'hz-section-head' },
      h('h2', { class: 'hz-section-title', id: `${id}-titre`, tabindex: '-1' }, titreSection)),
    h('ul', { class: 'hz-list' }, lignes));

  if (miens.length && listeUtile) {
    blocs.push(section('a-corriger', 'À corriger', miens.map((x) => {
      const { element, metaEl } = ligne(x, '', () => ouvrir(x, { noter: true }));
      metas.set(x.id, metaEl);
      return element;
    })));
  }

  if (superviseur) {
    // Ce qui n'est assigné à personne d'abord, puis dans l'ordre des exercices.
    const noms = (x) => profs.filter((p) => p.exercices.includes(x.id)).map(nomProf);
    const tous = [...exercices].sort((a, b) => Boolean(noms(a).length) - Boolean(noms(b).length));
    blocs.push(section('tous', 'Tous les exercices', tous.map((x) => {
      const qui = noms(x);
      return ligne(x, qui.length ? qui.join(', ') : 'Assigné à personne', () => ouvrir(x)).element;
    })));
  }
  vider(contenu, blocs);

  // Le prochain élève de chaque exercice est lu à l'avance : un clic l'affiche aussitôt.
  for (const x of [cible, ...enCours].filter(Boolean)) preparerEleve(etats.get(x.id).prochain);

  // --- Nouveaux dépôts depuis la dernière visite (Drive) ----------------------------------
  const suivis = miens.map((x) => ({ x, hors: !x.dossiers?.length, visite: visites.get(x.id) ?? null }));
  // Seulement ce qui change quelque chose : de nouveaux dépôts, ou un Drive illisible. « Lecture du Drive… »,
  // « Aucun nouveau dépôt », « Hors Drive » ne s'affichent plus (épuré).
  const afficher = (s, plus = {}) => {
    const cible1 = metas.get(s.x.id) ?? $('depots');
    if (!cible1) return;
    const utile = plus.erreur || plus.nouveaux;
    cible1.textContent = utile ? texteDepots({ hors: s.hors, visite: s.visite, ...plus }) : '';
  };
  suivis.forEach((s) => afficher(s));
  const aLire = suivis.filter((s) => !s.hors && s.visite);
  if (!aLire.length) return;
  const concernes = new Map(aLire.flatMap((s) => etats.get(s.x.id).concernes).map((e) => [e.id, e]));
  const arbres = new Map();
  let erreurs = 0;
  await Promise.all([...concernes.values()].map(async (e) => {
    if (!e.drive_folder_id) return;
    try {
      arbres.set(e.id, (await arbreEleve(e.drive_folder_id)).arbre);
    } catch {
      erreurs += 1;
    }
  }));
  for (const s of aLire) {
    if (erreurs && !arbres.size) afficher(s, { erreur: true });
    else afficher(s, { lu: true, nouveaux: nouveauxDepots(s.x, eleves, arbres, s.visite) });
  }
}
