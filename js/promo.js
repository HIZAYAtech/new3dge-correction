import { exigerProf } from './auth.js';
import { afficherEntete } from './entete.js';
import { listerEleves, FILTRES, filtreCourant, choisirFiltre, nomComplet } from './eleves.js';
import { arbreEleve, viderCache, heureLecture } from './drive.js';
import { ARBORESCENCE, vueExercice, statut, tousLesFichiers } from './livraison.js';
import { h, vider, messageChargement } from './dom.js';
import { progression, remplirMenuExercices } from './vues.js';
import { toutesLes } from './periodique.js';
import { listerExercices, exerciceCourant, choisirExercice, chargerNotes, majCriteresActifs, majDossiers, libelleDepartements } from './evaluations.js';
import { criteresActifs, indexerNotes, avancementCorrection, texteSheet, estConcerne, sansCompteTest } from './grille.js';
import { copier } from './presse-papiers.js';

const PERIODE_DRIVE = 3 * 60 * 1000; // nouveaux dépôts cherchés en arrière-plan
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
  } catch (err) {
    vider(corps, h('tr', null, h('td', { colspan: 4, class: 'erreur' }, messageChargement('la liste des élèves et des exercices', err))));
    return;
  }
  if (eleves.length === 0) {
    vider(corps, h('tr', null, h('td', { colspan: 4, class: 'discret' }, 'Aucun élève dans la base.')));
    return;
  }
  const exercice = exerciceCourant(exercices, prof);
  const arbres = new Map(); // élève → arbre de son dossier Drive
  const nonConcerne = () => h('span', { class: 'discret non-concerne', title: exercice ? `Exercice réservé aux ${libelleDepartements(exercice)}` : '' }, 'non concerné');

  /** Colonne Livraison : statut de l'élève pour l'exercice ; total de la livraison en info-bulle. */
  function afficherLivraison(e) {
    const arbre = arbres.get(e.id);
    const cellule = lignes.get(e.id).livraison;
    if (!arbre) return;
    const total = tousLesFichiers(arbre).length;
    cellule.title = `Livraison complète : ${total} fichier${total > 1 ? 's' : ''}`;
    if (!exercice?.dossiers.length) { vider(cellule, h('span', { class: 'discret hors-drive' }, 'hors Drive')); return; }
    if (!estConcerne(exercice, e)) { vider(cellule, nonConcerne()); return; }
    const { texte, vide } = statut(vueExercice(arbre, exercice, e));
    vider(cellule, h('span', { class: vide ? 'discret' : '' }, texte));
  }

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
  async function charger(forcer, { discret = false } = {}) { // discret : rien ne change avant la réponse
    const gen = ++generation;
    if (!discret) {
      btnActualiser.disabled = true;
      etat.textContent = 'Lecture du Drive…';
    }
    const lus = [];
    let erreurs = 0;

    await Promise.all(eleves.map(async (e) => {
      const { livraison } = lignes.get(e.id);
      if (!e.drive_folder_id) {
        vider(livraison, h('span', { class: 'discret' }, 'pas de dossier Drive'));
        return;
      }
      if ((forcer && !discret) || !livraison.hasChildNodes()) vider(livraison, h('span', { class: 'discret' }, '…'));
      try {
        const { arbre, lu } = await arbreEleve(e.drive_folder_id, { forcer });
        if (gen !== generation) return;
        arbres.set(e.id, arbre);
        afficherLivraison(e);
        lus.push(lu);
      } catch (err) {
        if (gen !== generation) return;
        erreurs += 1;
        if (discret && arbres.has(e.id)) return; // on garde la dernière lecture
        vider(livraison, h('span', { class: 'erreur', title: err.message }, 'Drive illisible'));
      }
    }));

    if (gen !== generation) return;
    btnActualiser.disabled = false;
    if (discret && erreurs) return; // prochain essai dans trois minutes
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
      const index = indexerNotes(sansCompteTest(await chargerNotes(exercice.id)));
      const actifs = criteresActifs(exercice.grille, exercice);
      for (const e of eleves) {
        if (!estConcerne(exercice, e)) { vider(lignes.get(e.id).correction, nonConcerne()); continue; }
        const { notes, total } = avancementCorrection(index.get(e.id), actifs);
        vider(lignes.get(e.id).correction, progression(notes, total, `${notes} critère(s) noté(s) sur ${total} actif(s)`));
      }
    } catch (err) {
      for (const { correction } of lignes.values()) vider(correction, h('span', { class: 'erreur', title: err.message }, 'notes illisibles'));
    }
  }

  // --- Exercice ----------------------------------------------------------------
  $('nom-exercice').textContent = exercice ? `— ${exercice.nom}` : '';
  if (exercices.length) {
    const choix = $('choix-exercice');
    remplirMenuExercices(choix, {
      exercices, prof, choisi: exercice, libelle: (x) => (x.departements.length === 1 ? `${x.nom} (${libelleDepartements(x)})` : x.nom),
    });
    choix.hidden = false;
    // Le Drive est en cache : recharger la page est instantané et repart d'un état propre.
    choix.addEventListener('change', () => { choisirExercice(choix.value); window.location.reload(); });
  }

  // --- Réglages du superviseur : critères actifs et dossiers ------------------------
  if (exercice && prof.role === 'superviseur') {
    const zone = $('reglages-criteres');
    const etatReglages = $('etat-reglages');
    // Dossiers de l'exercice (aucun = rendu hors Drive)
    const casesDossiers = ARBORESCENCE.map((d) => h('label', { class: 'reglage-critere' },
      h('input', {
        type: 'checkbox', value: d, checked: exercice.dossiers.includes(d), 'data-reglage': 'dossier',
        onchange: async (ev) => {
          const coches = casesDossiers.map((l) => l.querySelector('input')).filter((i) => i.checked).map((i) => i.value);
          etatReglages.textContent = 'Enregistrement…';
          try {
            exercice.dossiers = await majDossiers(exercice.id, coches);
            etatReglages.textContent = coches.length
              ? `Enregistré ✓ — dossier(s) : ${coches.join(', ')}.`
              : 'Enregistré ✓ — aucun dossier : rendu hors Drive.';
            for (const e of eleves) afficherLivraison(e);
          } catch (err) {
            ev.target.checked = !ev.target.checked;
            etatReglages.textContent = `Erreur : ${err.message}`;
          }
        },
      }),
      ` ${d}`));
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
    vider(zone,
      h('h3', { class: 'reglages-titre' }, 'Critères actifs'), h('div', { class: 'reglages-criteres' }, cases),
      h('h3', { class: 'reglages-titre' }, 'Dossiers de la livraison (aucun = rendu hors Drive)'), h('div', { class: 'reglages-criteres' }, casesDossiers),
      exercice.elements?.length ? h('p', { class: 'discret' }, `Dossier partagé : cet exercice ne garde que les fichiers ${exercice.elements.join(', ')}, et ceux à trier.`) : null);
    $('reglages').hidden = false;
  }

  // --- Notes à coller dans le Sheet -----------------------------------------------
  if (exercice?.onglet_sheet) {
    const etatExport = $('etat-export');
    const secours = $('export-secours');
    const ou = `oller en D4 de l’onglet ${exercice.onglet_sheet} (Cmd+V)`;
    etatExport.textContent = `C${ou}`;
    $('export').hidden = false;
    /** Élèves, réglages et notes relus au moment de la copie. */
    const preparer = async () => {
      const [elevesAJour, exercicesAJour, evaluations] = await Promise.all([listerEleves(), listerExercices(), chargerNotes(exercice.id)]);
      const aJour = exercicesAJour.find((x) => x.id === exercice.id);
      return texteSheet({ eleves: elevesAJour, evaluations, grille: aJour.grille, exercice: aJour });
    };
    $('btn-export').addEventListener('click', async () => {
      const texte = preparer();
      const copie = copier(texte); // tout de suite : Safari l'exige pendant le clic
      copie.catch(() => {});
      secours.hidden = true;
      etatExport.textContent = 'Copie…';
      try {
        await texte;
      } catch (err) {
        etatExport.textContent = `Rien n’a été copié : ${err.message}`;
        return;
      }
      try {
        await copie;
        etatExport.textContent = `Copié. C${ou}`;
      } catch {
        // Copie refusée par le navigateur : texte affiché et sélectionné.
        secours.value = await texte;
        secours.hidden = false;
        secours.select();
        etatExport.textContent = `Copie refusée par le navigateur : fais Cmd+C, puis c${ou}`;
      }
    });
  }

  btnActualiser.addEventListener('click', () => {
    viderCache();
    charger(true);
    chargerCorrections();
  });
  charger(false);
  chargerCorrections();
  toutesLes(PERIODE_DRIVE, () => { if (!btnActualiser.disabled) charger(true, { discret: true }); });
}
