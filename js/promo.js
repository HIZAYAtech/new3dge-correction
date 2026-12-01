import { exigerProf } from './auth.js';
import { afficherEntete } from './entete.js';
import { listerEleves, FILTRES, filtreCourant, choisirFiltre, nomComplet } from './eleves.js';
import { arbreEleve, viderCache, heureLecture } from './drive.js';
import { evaluer } from './checklist.js';
import { h, vider } from './dom.js';
import { avancement, progression } from './vues.js';
import { listerExercices, exerciceCourant, choisirExercice, chargerNotes, majCriteresActifs } from './evaluations.js';
import { criteresActifs, indexerNotes, avancementCorrection, texteExport } from './grille.js';

const $ = (id) => document.getElementById(id);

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
  let exercices;
  try {
    [eleves, exercices] = await Promise.all([listerEleves(), listerExercices()]);
  } catch {
    vider(corps, h('tr', null, h('td', { colspan: 4, class: 'erreur' }, 'Impossible de charger la liste des élèves.')));
    return;
  }
  if (eleves.length === 0) {
    vider(corps, h('tr', null, h('td', { colspan: 4, class: 'discret' }, 'Aucun élève dans la base.')));
    return;
  }
  const exercice = exerciceCourant(exercices);

  // Lignes
  const lignes = new Map();
  for (const e of eleves) {
    const livraison = h('td', { class: 'livraison' });
    const correction = h('td', { class: 'livraison' }, h('span', { class: 'discret' }, '…'));
    const ouvrir = () => { window.location.href = `eleve.html?id=${e.id}`; };
    const tr = h('tr', { class: 'cliquable', onclick: ouvrir },
      h('td', null, h('a', { href: `eleve.html?id=${e.id}`, onclick: (ev) => ev.stopPropagation() }, nomComplet(e))),
      h('td', null, e.departement
        ? h('span', { class: `badge dept-${e.departement}` }, e.departement)
        : h('span', { class: 'discret' }, 'non renseigné')),
      livraison,
      correction);
    lignes.set(e.id, { tr, livraison, correction });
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

  // --- Correction (critères notés / actifs) ------------------------------------
  async function chargerCorrections() {
    if (!exercice) {
      for (const { correction } of lignes.values()) vider(correction, h('span', { class: 'discret' }, 'pas d’exercice'));
      return;
    }
    try {
      const index = indexerNotes(await chargerNotes(exercice.id));
      const actifs = criteresActifs(exercice.grille, exercice);
      for (const e of eleves) {
        const { notes, total } = avancementCorrection(index.get(e.id), actifs);
        vider(lignes.get(e.id).correction, progression(notes, total, `${notes} critère(s) noté(s) sur ${total} actif(s)`));
      }
    } catch (err) {
      for (const { correction } of lignes.values()) vider(correction, h('span', { class: 'erreur', title: err.message }, 'notes illisibles'));
    }
  }

  // --- Exercice ----------------------------------------------------------------
  $('nom-exercice').textContent = exercice ? `— ${exercice.nom}` : '';
  if (exercices.length > 1) {
    const choix = $('choix-exercice');
    vider(choix, exercices.map((x) => h('option', { value: x.id, selected: x.id === exercice.id }, x.nom)));
    choix.hidden = false;
    choix.addEventListener('change', () => { choisirExercice(choix.value); window.location.reload(); });
  }

  // --- Réglages du superviseur : critères actifs ----------------------------------
  if (exercice && prof.role === 'superviseur') {
    const zone = $('reglages-criteres');
    const etatReglages = $('etat-reglages');
    const cases = exercice.grille.criteres.map((c) => h('label', { class: 'reglage-critere' },
      h('input', {
        type: 'checkbox', value: c.code, checked: exercice.criteres_actifs.includes(c.code),
        onchange: async (ev) => {
          const coches = cases.map((l) => l.querySelector('input')).filter((i) => i.checked).map((i) => i.value);
          etatReglages.textContent = 'Enregistrement…';
          try {
            exercice.criteres_actifs = await majCriteresActifs(exercice.id, coches);
            etatReglages.textContent = `Enregistré ✓ — ${coches.length} critère(s) actif(s).`;
            chargerCorrections();
          } catch (err) {
            ev.target.checked = !ev.target.checked;
            etatReglages.textContent = `Erreur : ${err.message}`;
          }
        },
      }),
      ` ${c.libelle}`));
    vider(zone, cases);
    $('reglages').hidden = false;
  }

  // --- Export ------------------------------------------------------------------
  $('btn-export').addEventListener('click', async () => {
    const etatExport = $('etat-export');
    const secours = $('export-secours');
    if (!exercice) return;
    etatExport.textContent = 'Préparation…';
    try {
      const texte = texteExport({
        eleves,
        evaluations: await chargerNotes(exercice.id), // notes à jour au moment de l'export
        grille: exercice.grille,
        exercice,
        enTete: $('export-entete').checked,
        avecNoms: $('export-noms').checked,
      });
      const nbLignes = texte.split('\n').length - ($('export-entete').checked ? 1 : 0);
      const nbColonnes = criteresActifs(exercice.grille, exercice).length;
      try {
        await navigator.clipboard.writeText(texte);
        secours.hidden = true;
        etatExport.textContent = `Copié ✓ — ${nbLignes} élèves × ${nbColonnes} critères. Colle-le dans le Sheet.`;
      } catch {
        // Copie refusée par le navigateur : texte affiché et sélectionné.
        secours.value = texte;
        secours.hidden = false;
        secours.select();
        etatExport.textContent = 'Copie automatique refusée : le texte est sélectionné, fais Cmd+C (ou Ctrl+C).';
      }
    } catch (err) {
      etatExport.textContent = `Erreur : ${err.message}`;
    }
  });

  btnActualiser.addEventListener('click', () => {
    viderCache();
    charger(true);
    chargerCorrections();
  });
  charger(false);
  chargerCorrections();
}
