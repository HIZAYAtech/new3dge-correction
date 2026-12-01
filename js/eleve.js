import { exigerProf } from './auth.js';
import { afficherEntete } from './entete.js';
import { listerEleves, filtreCourant, nomComplet } from './eleves.js';
import { arbreEleve, heureLecture, estImage } from './drive.js';
import { evaluer } from './checklist.js';
import { h, vider, saisieEnCours } from './dom.js';
import { avancement } from './vues.js';
import { ouvrirVisionneuseImage } from './visionneuse-image.js';
import { listerExercices, exerciceCourant } from './evaluations.js';
import { ouvrirPanneauGrille } from './panneau-grille.js';

const CLE_GRILLE_REPLIEE = 'eleve:grille-repliee';

const $ = (id) => document.getElementById(id);

function iconeFichier(f) {
  if (f.statut === 'non-reconnu') return { icone: '?', classe: 'statut-inconnu', titre: 'Nom non reconnu' };
  if (f.alertes.length) return { icone: '⚠', classe: 'statut-alerte', titre: 'À vérifier' };
  if (f.statut === 'specifique') return { icone: '·', classe: 'statut-neutre', titre: 'Spécifique à un département' };
  return { icone: '✓', classe: 'statut-ok', titre: 'Reconnu' };
}

async function demarrer(prof) {
  afficherEntete(prof);
  const id = new URLSearchParams(window.location.search).get('id');

  let eleves;
  let exercices;
  try {
    [eleves, exercices] = await Promise.all([listerEleves(), listerExercices()]);
  } catch {
    afficherErreurPage('Impossible de charger la liste des élèves.');
    return;
  }
  const eleve = eleves.find((e) => e.id === id);
  if (!eleve) {
    afficherErreurPage('Élève introuvable.');
    return;
  }

  document.title = `${nomComplet(eleve)} — Correction New3dge`;
  $('titre').textContent = nomComplet(eleve);
  vider($('departement'), eleve.departement
    ? h('span', { class: `badge dept-${eleve.departement}` }, eleve.departement)
    : h('span', { class: 'discret' }, 'département non renseigné'));
  $('page').hidden = false;

  let selection = null; // id du fichier affiché au centre
  let resultat = null;
  let visionneuse = null; // visionneuse d'image ouverte
  let panneau = null; // grille de notation

  // Avant de changer d'élève : attendre la fin des enregistrements en cours.
  const terminerEcritures = () => Promise.all([panneau?.attendre(), visionneuse?.attendre()]);
  installerNavigation(eleves, eleve, terminerEcritures);

  // Grille de notation (repliable, état mémorisé d'un élève à l'autre)
  const exercice = exerciceCourant(exercices);
  if (exercice) {
    panneau = ouvrirPanneauGrille($('grille'), { eleve, exercice });
  } else {
    vider($('grille'), h('p', { class: 'discret' }, 'Aucun exercice avec grille.'));
  }
  installerRepli();

  function selectionner(idFichier) {
    if (idFichier === selection && visionneuse) return; // déjà ouvert
    selection = idFichier;
    for (const el of document.querySelectorAll('[data-fichier]')) {
      el.classList.toggle('selectionne', el.dataset.fichier === idFichier);
    }
    afficherVisionneuse(resultat?.fichiers.find((f) => f.id === idFichier) ?? null);
  }

  const boutonFichier = (f, texte = f.name) => {
    const { icone, classe, titre } = iconeFichier(f);
    return h('button', {
      type: 'button',
      class: `fichier ${selection === f.id ? 'selectionne' : ''}`,
      'data-fichier': f.id,
      onclick: () => selectionner(f.id),
    }, h('span', { class: `statut ${classe}`, title: titre }, icone), h('span', { class: 'nom-fichier' }, texte));
  };

  function afficherChecklist(res) {
    const parId = new Map(res.fichiers.map((f) => [f.id, f]));
    const groupes = new Map();
    for (const item of res.items) {
      if (!groupes.has(item.groupe)) groupes.set(item.groupe, []);
      groupes.get(item.groupe).push(item);
    }
    vider($('checklist'), [...groupes].map(([groupe, items]) => h('div', { class: 'groupe' },
      h('h3', null, groupe, ' ', h('span', { class: 'discret' }, `${items.filter((i) => i.present).length}/${items.length}`)),
      h('ul', { class: 'checklist' }, items.map((item) => {
        const fichiers = item.parties.flatMap((p) => p.fichiers.map((idF) => parId.get(idF)));
        // « manque : … » seulement quand une partie est là et pas l'autre.
        const manquantes = fichiers.length && item.parties.length > 1 ? item.parties.filter((p) => !p.fichiers.length) : [];
        return h('li', { class: item.present ? 'present' : 'manquant' },
          h('span', { class: 'coche', 'aria-label': item.present ? 'présent' : 'manquant' }, item.present ? '✓' : '✗'),
          h('div', null,
            h('span', { class: 'libelle' }, item.libelle),
            manquantes.length ? h('span', { class: 'discret' }, ` — manque : ${manquantes.map((p) => p.libelle).join(', ')}`) : null,
            fichiers.length ? h('div', { class: 'fichiers-item' }, fichiers.map((f) => boutonFichier(f))) : null));
      })))));

    const aVerifier = res.fichiers.filter((f) => f.alertes.length);
    $('section-anomalies').hidden = aVerifier.length === 0;
    vider($('anomalies'), aVerifier.map((f) => h('li', null,
      boutonFichier(f, f.chemin ? `${f.chemin}/${f.name}` : f.name),
      h('ul', { class: 'alertes' }, f.alertes.map((a) => h('li', null, a.message))))));
  }

  function afficherArbre(arbre, res) {
    const parId = new Map(res.fichiers.map((f) => [f.id, f]));
    const noeud = (n) => {
      const vide = n.dossiers.length === 0 && n.fichiers.length === 0;
      return h('ul', { class: 'arbre' },
        n.dossiers.map((d) => h('li', { class: 'dossier' },
          h('span', { class: 'nom-dossier' }, `${d.nom}/`),
          d.dossiers.length === 0 && d.fichiers.length === 0 ? h('span', { class: 'discret' }, ' (vide)') : null,
          noeud(d))),
        n.fichiers.map((f) => h('li', null, boutonFichier(parId.get(f.id)))),
        vide && n === arbre ? h('li', { class: 'discret' }, 'Dossier vide') : null);
    };
    vider($('arbre'), noeud(arbre));
  }

  function afficherVisionneuse(f) {
    const zone = $('visionneuse');
    visionneuse?.detruire();
    visionneuse = null;
    zone.classList.toggle('avec-image', Boolean(f && estImage(f.name)));
    if (!f) {
      vider(zone, h('p', { class: 'discret centre' }, 'Sélectionne un fichier. Les images JPG et PNG s’ouvrent ici.'));
      return;
    }
    const lien = f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`;
    const ouvrirDrive = h('a', { href: lien, target: '_blank', rel: 'noopener noreferrer', class: 'bouton secondaire' }, 'Ouvrir dans Drive');
    const alertes = f.alertes.length ? h('ul', { class: 'alertes' }, f.alertes.map((a) => h('li', null, a.message))) : null;

    if (estImage(f.name)) {
      const corps = h('div', { class: 'vis-corps' });
      vider(zone,
        h('div', { class: 'vis-entete' },
          h('div', null,
            h('h2', { class: 'nom-fichier' }, f.name),
            h('span', { class: 'discret' }, [f.chemin || 'racine du dossier', f.elements.length ? ` · ${f.elements.join(', ')}` : ''].join(''))),
          ouvrirDrive),
        alertes,
        corps);
      visionneuse = ouvrirVisionneuseImage(corps, { prof, eleve, fichier: f });
      return;
    }

    const video = /\.(mp4|mov|m4v|webm)$/i.test(f.name);
    vider(zone,
      h('h2', { class: 'nom-fichier' }, f.name),
      h('p', { class: 'discret' }, f.chemin || 'racine du dossier'),
      f.elements.length ? h('p', null, 'Reconnu comme : ', h('strong', null, f.elements.join(', '))) : null,
      alertes,
      h('p', null, ouvrirDrive),
      h('p', { class: 'discret' }, video ? 'La lecture vidéo arrive à l’étape 5 : en attendant, ouvre-la dans le Drive.' : 'Ce type de fichier s’ouvre dans le Drive.'));
  }

  async function charger(forcer) {
    if (!eleve.drive_folder_id) {
      vider($('checklist'), h('p', { class: 'erreur' }, 'Pas de dossier Drive pour cet élève.'));
      return;
    }
    $('btn-actualiser').disabled = true;
    $('etat-drive').textContent = 'Lecture du Drive…';
    try {
      const { arbre, lu } = await arbreEleve(eleve.drive_folder_id, { forcer });
      resultat = evaluer(arbre, eleve);
      vider($('avancement'), avancement(resultat));
      const note = $('note-departement');
      note.hidden = Boolean(resultat.departement);
      note.textContent = `Département non renseigné : seuls les ${resultat.total} éléments communs sont comptés.`;
      afficherChecklist(resultat);
      afficherArbre(arbre, resultat);
      if (selection && !resultat.fichiers.some((f) => f.id === selection)) selection = null;
      if (visionneuse && visionneuse.idFichier === selection) {
        visionneuse.recharger(); // même image : on garde zoom et outil, on relit les annotations
      } else {
        afficherVisionneuse(resultat.fichiers.find((f) => f.id === selection) ?? null);
      }
      $('etat-drive').textContent = `Drive lu à ${heureLecture(lu)}`;
    } catch (err) {
      $('etat-drive').textContent = '';
      vider($('checklist'), h('p', { class: 'erreur' }, `Lecture du Drive impossible : ${err.message}`));
    } finally {
      $('btn-actualiser').disabled = false;
    }
  }

  $('btn-actualiser').addEventListener('click', () => { charger(true); panneau?.recharger(); });
  afficherVisionneuse(null);
  await charger(false);
}

/** Panneau de la grille repliable : bouton et touche G (jamais pendant une saisie). */
function installerRepli() {
  const colonnes = document.querySelector('.colonnes');
  const bouton = $('btn-grille');
  const appliquer = (replie) => {
    colonnes.classList.toggle('grille-repliee', replie);
    bouton.setAttribute('aria-expanded', String(!replie));
    bouton.textContent = replie ? '◂ Grille' : 'Replier ▸';
    bouton.title = replie ? 'Déplier la grille (G)' : 'Replier la grille (G)';
    try { localStorage.setItem(CLE_GRILLE_REPLIEE, replie ? '1' : '0'); } catch { /* sans importance */ }
  };
  const basculer = () => appliquer(!colonnes.classList.contains('grille-repliee'));
  appliquer(localStorage.getItem(CLE_GRILLE_REPLIEE) === '1');
  bouton.addEventListener('click', basculer);
  document.addEventListener('keydown', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey || saisieEnCours(ev)) return;
    if (ev.key === 'g' || ev.key === 'G') basculer();
  });
}

/** J / K : élève suivant / précédent, dans l'ordre du filtre choisi sur Promo. */
function installerNavigation(eleves, eleve, terminerEcritures) {
  const filtre = filtreCourant();
  let ordre = eleves.filter(filtre.garde);
  if (!ordre.some((e) => e.id === eleve.id)) ordre = eleves;
  const index = ordre.findIndex((e) => e.id === eleve.id);
  const precedent = ordre[index - 1];
  const suivant = ordre[index + 1];

  let enPartance = false;
  const aller = async (cible) => {
    if (!cible || enPartance) return;
    enPartance = true;
    $('etat-drive').textContent = 'Enregistrement…';
    await terminerEcritures().catch(() => {});
    window.location.href = `eleve.html?id=${cible.id}`;
  };
  const btnP = $('btn-precedent');
  const btnS = $('btn-suivant');
  btnP.disabled = !precedent;
  btnS.disabled = !suivant;
  if (precedent) btnP.title = `Élève précédent (K) : ${nomComplet(precedent)}`;
  if (suivant) btnS.title = `Élève suivant (J) : ${nomComplet(suivant)}`;
  btnP.addEventListener('click', () => aller(precedent));
  btnS.addEventListener('click', () => aller(suivant));

  document.addEventListener('keydown', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (saisieEnCours(ev)) return; // jamais pendant une saisie de texte
    if (ev.key === 'j' || ev.key === 'J') aller(suivant);
    if (ev.key === 'k' || ev.key === 'K') aller(precedent);
  });
}

function afficherErreurPage(message) {
  const page = $('page');
  vider(page, h('div', { class: 'page' }, h('p', { class: 'erreur' }, message), h('a', { href: 'promo.html' }, '← Retour à la promo')));
  page.hidden = false;
}

// Démarrage en dernier : toutes les déclarations ci-dessus sont initialisées.
const prof = await exigerProf();
if (prof) await demarrer(prof);
