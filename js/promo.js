// Écran Promo : où en est chaque élève pour l'exercice choisi.
import { exigerProf } from './auth.js';
import { afficherCadre } from './entete.js';
import { listerEleves, FILTRES, filtreCourant, choisirFiltre, retenirOrdre, nomComplet, libelleDepartement } from './eleves.js';
import { arbreEleve, viderCache, heureLecture } from './drive.js';
import { ARBORESCENCE, RIEN, vueExercice, statut, tousLesFichiers } from './livraison.js';
import { h, vider, messageChargement } from './dom.js';
import { toutesLes } from './periodique.js';
import { listerExercices, exerciceCourant, choisirExercice, chargerNotes, majCriteresActifs, majDossiers, libelleDepartements } from './evaluations.js';
import { criteresActifs, indexerNotes, avancementCorrection, texteSheet, estConcerne, sansCompteTest } from './grille.js';
import { estSuperviseur, groupesExercices } from './droits.js';
import { copier } from './presse-papiers.js';
import { boutonIcone, caseACocher, etat, interrupteur, menu, messages, pastille, recherche, tableau } from './charte.js';

const PERIODE_DRIVE = 3 * 60 * 1000; // nouveaux dépôts cherchés en arrière-plan
const DUREE_COPIE = 15 * 1000; // le temps d'aller dans le Sheet
const CLE_TRI = 'promo:tri'; // pour la session
const CLE_DETAILS = 'promo:details';
const COLONNES = [
  { id: 'nom', libelle: 'Élève' },
  { id: 'departement', libelle: 'Département', detail: true },
  { id: 'total', libelle: 'Tout le rendu', detail: true },
  { id: 'livraison', libelle: 'Livraison' },
  { id: 'correction', libelle: 'Correction' },
];
const INCONNU = -1; // tri : pas encore lu, illisible ou sans objet

const $ = (id) => document.getElementById(id);
const faible = (texte, titre = null) => h('span', { class: 'faible', title: titre }, texte);
const majuscule = (texte) => texte.charAt(0).toUpperCase() + texte.slice(1);
const enFichiers = (n) => `${n} fichier${n > 1 ? 's' : ''}`;
/** Pour chercher un nom sans ses accents ni ses majuscules. */
const simple = (texte) => texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function triRetenu() {
  try {
    const lu = JSON.parse(sessionStorage.getItem(CLE_TRI));
    if (COLONNES.some((c) => c.id === lu?.colonne)) return lu;
  } catch { /* valeur abîmée */ }
  return { colonne: 'nom', descendant: false };
}

const prof = await exigerProf();
if (prof) await demarrer(prof);

async function demarrer(prof) {
  if (window.location.hash) history.replaceState(null, '', window.location.pathname);
  afficherCadre(prof, 'promo');
  $('page').hidden = false;

  let eleves;
  let exercices;
  try {
    [eleves, exercices] = await Promise.all([listerEleves(), listerExercices()]);
  } catch (err) {
    $('btn-actualiser').hidden = true;
    vider($('contenu'), h('p', { class: 'erreur' }, messageChargement('la liste des élèves et des exercices', err)));
    return;
  }
  const exercice = exerciceCourant(exercices, prof);
  const { annoncer, fermer } = messages($('avis'));
  const alerter = (message) => annoncer(message, null, 'alerte');

  // --- Exercice ----------------------------------------------------------------
  if (exercice) {
    $('nom-exercice').textContent = exercice.nom;
    $('choix-exercice').replaceWith(menu({
      libelle: 'Changer d’exercice', classe: 'hz-btn hz-btn-sm',
      options: groupesExercices(exercices, prof).flatMap((g) => [
        ...(g.titre ? [{ titre: g.titre }] : []),
        ...g.exercices.map((x) => ({
          id: x.id, choisi: x.id === exercice.id,
          libelle: x.departements.length === 1 ? `${x.nom} (${libelleDepartements(x)})` : x.nom,
        })),
      ]),
      // Le Drive est en cache : recharger la page est instantané et repart d'un état propre.
      surChoix: (id) => { if (id !== exercice.id) { choisirExercice(id); window.location.reload(); } },
    }).element);
  }

  // --- Tableau -----------------------------------------------------------------
  let tri = triRetenu();
  let cherche = '';
  const arbres = new Map(); // élève → arbre de son dossier Drive
  const lignes = new Map(); // élève → { tr, cellules, rangs: valeurs de tri }
  const table = tableau({
    colonnes: COLONNES, tri,
    surTri: (nouveau) => { tri = nouveau; sessionStorage.setItem(CLE_TRI, JSON.stringify(tri)); ranger(); },
  });
  table.corps.id = 'lignes';
  const vide = h('div', { class: 'hz-table-empty' });
  $('tableau').append(table.element, vide);

  for (const [i, e] of eleves.entries()) {
    const adresse = `eleve.html?id=${e.id}`;
    const { tr, cellules } = table.ligne(() => { window.location.href = adresse; });
    cellules.nom.append(h('a', { href: adresse }, nomComplet(e)));
    cellules.departement.append(majuscule(libelleDepartement(e.departement)));
    cellules.correction.append(faible('…'));
    lignes.set(e.id, { tr, cellules, rangs: { nom: i, departement: e.departement ?? '~', total: INCONNU, livraison: INCONNU, correction: INCONNU } });
    resumer(e);
  }

  /** Colonnes de détail : tout le rendu de l'élève, et l'aperçu au survol. */
  function resumer(e) {
    const { cellules, rangs } = lignes.get(e.id);
    const arbre = arbres.get(e.id);
    rangs.total = arbre ? tousLesFichiers(arbre).length : INCONNU;
    cellules.total.textContent = arbre ? enFichiers(rangs.total) : '';
    cellules.apercu.textContent = [e.departement, arbre ? `${enFichiers(rangs.total)} en tout` : null].filter(Boolean).join(' · ');
  }

  /** Lignes dans l'ordre du tri, filtrées par département et par nom. */
  function ranger() {
    const { garde } = filtreCourant();
    const sens = tri.descendant ? -1 : 1;
    const rang = (e) => lignes.get(e.id).rangs[tri.colonne];
    const ordre = [...eleves].sort((a, b) => sens * ((rang(a) > rang(b)) - (rang(a) < rang(b))));
    retenirOrdre(ordre.filter(garde)); // J/K ne s'arrête pas aux noms cherchés
    const mots = simple(cherche).split(/\s+/);
    for (const e of ordre) {
      const { tr } = lignes.get(e.id);
      tr.hidden = !garde(e) || !mots.every((m) => simple(nomComplet(e)).includes(m));
      table.corps.append(tr);
    }
    vide.hidden = ordre.some((e) => !lignes.get(e.id).tr.hidden);
    vide.textContent = eleves.length ? 'Aucun élève ne correspond.' : 'Aucun élève dans la base.';
  }

  // --- Filtres, détails, recherche -----------------------------------------------
  function afficherFiltres() {
    const courant = filtreCourant();
    const comptes = FILTRES.map((f) => ({ ...f, compte: eleves.filter(f.garde).length }));
    vider($('pastilles'), comptes.filter((f) => f.compte || f.cle === courant.cle).map((f) => pastille({
      libelle: f.libelle, compte: f.compte, active: f.cle === courant.cle,
      surClic: () => {
        choisirFiltre(f.cle);
        afficherFiltres();
        ranger();
        $('pastilles').querySelector('[aria-pressed="true"]').focus();
      },
    })));
  }
  function detailler(oui) {
    table.detailler(oui);
    try { localStorage.setItem(CLE_DETAILS, oui ? '1' : '0'); } catch { /* navigation privée */ }
  }
  const details = localStorage.getItem(CLE_DETAILS) === '1';
  table.detailler(details);
  $('filtres').append(
    interrupteur({ libelle: 'Détails', allume: details, surChangement: detailler }).element,
    recherche({ libelle: 'Rechercher un élève', surSaisie: (texte) => { cherche = texte; ranger(); } }));
  afficherFiltres();
  ranger();

  // --- Livraison (Drive, en cache pour la session sauf « Actualiser ») --------------
  const btnActualiser = $('btn-actualiser');
  const etatDrive = $('etat-drive');

  function afficherLivraison(e) {
    const { cellules: { livraison }, rangs } = lignes.get(e.id);
    const arbre = arbres.get(e.id);
    if (!arbre) return;
    resumer(e);
    rangs.livraison = INCONNU;
    if (!exercice?.dossiers.length) { vider(livraison, faible('Hors Drive')); return; }
    if (!estConcerne(exercice, e)) { vider(livraison); return; }
    const vue = vueExercice(arbre, exercice, e);
    const { texte, vide: rien } = statut(vue);
    rangs.livraison = vue.rendus.length;
    vider(livraison, rien ? faible(majuscule(texte.replace(RIEN, 'rien de reconnu')), RIEN) : h('span', null, texte));
  }

  let generation = 0;
  async function charger(forcer, { discret = false } = {}) { // discret : rien ne change avant la réponse
    const gen = ++generation;
    if (!discret) {
      btnActualiser.disabled = true;
      etatDrive.textContent = 'Lecture du Drive…';
    }
    const lus = [];
    let erreurs = 0;

    await Promise.all(eleves.map(async (e) => {
      const { livraison } = lignes.get(e.id).cellules;
      if (!e.drive_folder_id) {
        vider(livraison, faible('Pas de dossier Drive'));
        return;
      }
      if ((forcer && !discret) || !arbres.has(e.id)) vider(livraison, faible('…'));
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
    if (!discret) ranger();
    if (discret && erreurs) return; // prochain essai dans trois minutes
    etatDrive.textContent = erreurs
      ? `${erreurs} dossier${erreurs > 1 ? 's illisibles' : ' illisible'}.`
      : lus.length ? `Drive lu à ${heureLecture(Math.min(...lus))}` : '';
  }

  // --- Correction (critères notés / actifs) ------------------------------------
  async function chargerCorrections() {
    const remplir = (e, contenu, rang = INCONNU) => {
      const { cellules, rangs } = lignes.get(e.id);
      vider(cellules.correction, contenu);
      rangs.correction = rang;
    };
    if (!exercice) {
      for (const e of eleves) remplir(e, faible('Pas d’exercice'));
      return;
    }
    try {
      const index = indexerNotes(sansCompteTest(await chargerNotes(exercice.id)));
      const actifs = criteresActifs(exercice.grille, exercice);
      for (const e of eleves) {
        if (!estConcerne(exercice, e)) {
          remplir(e, faible('Non concerné', `Exercice réservé aux ${libelleDepartements(exercice)}`));
          continue;
        }
        const { notes, total } = avancementCorrection(index.get(e.id), actifs);
        const fini = notes === total && total > 0;
        const [ton, mot] = fini ? ['ok', 'Corrigé'] : notes ? ['warn', 'En cours'] : ['idle', 'À corriger'];
        remplir(e, etat(ton, mot, notes && !fini ? `${notes}/${total}` : null), total ? notes / total : 0);
      }
    } catch (err) {
      for (const e of eleves) remplir(e, h('span', { class: 'erreur', title: err.message }, 'Notes illisibles'));
    }
    if (tri.colonne === 'correction') ranger();
  }

  // --- Réglages du superviseur : critères actifs et dossiers ------------------------
  function fermerReglages() {
    $('fiche').hidden = true;
    $('btn-reglages').setAttribute('aria-expanded', 'false');
    $('btn-reglages').focus();
  }

  /** Cases à cocher enregistrées à chaque clic. */
  function groupe({ titre, aide = null, options, coches, enregistrer }) {
    const message = h('div', { class: 'hz-field-msg', role: 'status' });
    const cases = options.map((o) => caseACocher({
      valeur: o.id, libelle: o.libelle, cochee: coches.includes(o.id),
      surChangement: async (ev) => {
        const choix = cases.map((c) => c.querySelector('input')).filter((c) => c.checked).map((c) => c.value);
        message.className = 'hz-field-msg';
        message.textContent = 'Enregistrement…';
        try {
          await enregistrer(choix);
          message.textContent = 'Enregistré';
        } catch (err) {
          ev.target.checked = !ev.target.checked;
          message.className = 'hz-field-msg is-error';
          message.textContent = err.message;
        }
      },
    }));
    return h('section', { class: 'hz-section', 'aria-label': titre },
      h('div', { class: 'hz-section-head' }, h('h3', { class: 'hz-section-title' }, titre), h('span', { class: 'hz-section-spacer' }), message),
      aide ? h('div', { class: 'hz-field-msg' }, aide) : null,
      h('div', { class: 'cases' }, cases));
  }

  function ouvrirReglages() {
    const titre = h('h2', { id: 'fiche-titre', tabindex: '-1' }, 'Réglages de l’exercice');
    vider($('fiche'),
      h('div', { class: 'fiche-tete' }, titre, boutonIcone('fermer', 'Fermer (Échap)', fermerReglages)),
      groupe({
        titre: 'Critères notés', coches: exercice.criteres_actifs,
        options: exercice.grille.criteres.map((c) => ({ id: c.code, libelle: c.libelle })),
        async enregistrer(codes) {
          exercice.criteres_actifs = await majCriteresActifs(exercice.id, codes);
          chargerCorrections();
        },
      }),
      groupe({
        titre: 'Dossiers du rendu', coches: exercice.dossiers,
        aide: [
          'Aucun dossier : rendu hors Drive.',
          exercice.elements?.length ? `Dossier partagé : seuls comptent les fichiers ${exercice.elements.join(', ')}, et ceux à trier.` : null,
        ].filter(Boolean).join(' '),
        options: ARBORESCENCE.map((d) => ({ id: d, libelle: d })),
        async enregistrer(dossiers) {
          exercice.dossiers = await majDossiers(exercice.id, dossiers);
          for (const e of eleves) afficherLivraison(e);
        },
      }));
    $('fiche').hidden = false;
    $('fiche').scrollTop = 0;
    $('btn-reglages').setAttribute('aria-expanded', 'true');
    titre.focus();
  }

  if (exercice && estSuperviseur(prof)) {
    $('btn-reglages').hidden = false;
    $('btn-reglages').addEventListener('click', () => ($('fiche').hidden ? ouvrirReglages() : fermerReglages()));
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !$('fiche').hidden) fermerReglages(); });
  }

  // --- Notes à coller dans le Sheet -----------------------------------------------
  if (exercice?.onglet_sheet) {
    const btnExport = $('btn-export');
    const ou = `olle en D4 de l’onglet ${exercice.onglet_sheet} (Cmd+V)`;
    const secours = $('secours');
    const texteSecours = $('secours-texte');
    $('secours-titre').textContent = `Copie refusée par le navigateur : fais Cmd+C, puis c${ou}.`;
    secours.append(boutonIcone('fermer', 'Fermer', () => { secours.hidden = true; btnExport.focus(); }));
    btnExport.title = `Ensuite, c${ou}`;
    btnExport.hidden = false;

    /** Élèves, réglages et notes relus au moment de la copie. */
    const preparer = async () => {
      const [elevesAJour, exercicesAJour, evaluations] = await Promise.all([listerEleves(), listerExercices(), chargerNotes(exercice.id)]);
      const aJour = exercicesAJour.find((x) => x.id === exercice.id);
      return texteSheet({ eleves: elevesAJour, evaluations, grille: aJour.grille, exercice: aJour });
    };
    btnExport.addEventListener('click', async () => {
      const texte = preparer();
      const copie = copier(texte); // tout de suite : Safari l'exige pendant le clic
      copie.catch(() => {});
      secours.hidden = true;
      fermer();
      try {
        await texte;
      } catch (err) {
        alerter(`Rien n’a été copié : ${err.message}`);
        return;
      }
      try {
        await copie;
        annoncer(`Notes copiées. C${ou}`, null, 'coche', DUREE_COPIE);
      } catch {
        texteSecours.value = await texte;
        secours.hidden = false;
        texteSecours.focus();
        texteSecours.select();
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
