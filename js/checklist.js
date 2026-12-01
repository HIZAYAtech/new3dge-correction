// Checklist de livraison : noms de fichiers → éléments attendus.
// Fonctions pures (aucune dépendance au navigateur) : testées par tests/checklist.test.mjs.

import { ATTENDUS, DEPARTEMENTS, TYPES_CAPTURE, FORMATS_A_SIGNALER } from './attendus.js';

/** Minuscules, sans accents, sans rien d'autre que lettres et chiffres. */
export function normaliser(texte) {
  return texte
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const REGLES = ATTENDUS.map((r) => ({
  ...r,
  groupe: r.groupe ?? r.dossier,
  motifsN: (r.motifs ?? []).map(normaliser),
  capturesN: (r.captures ?? []).map(normaliser),
}));

const estCapture = (regle) => regle.capturesN.length > 0;

/**
 * Éléments comptés pour un département. Département vide ou inconnu :
 * seulement les éléments communs à tous les départements.
 */
export function attendusPour(departement) {
  if (DEPARTEMENTS.includes(departement)) return REGLES.filter((r) => r.depts.includes(departement));
  return REGLES.filter((r) => DEPARTEMENTS.every((d) => r.depts.includes(d)));
}

export function dansDossier(chemin, dossier) {
  return chemin === dossier || chemin.startsWith(`${dossier}/`);
}

/** Règles (tous départements confondus) qui reconnaissent un nom sans préfixe. */
function correspondances(reste) {
  if (!reste) return [];
  const trouvees = [];
  for (const regle of REGLES) {
    if (estCapture(regle)) {
      if (!regle.capturesN.some((e) => reste.startsWith(e))) continue;
      const type = TYPES_CAPTURE.find((t) => reste.includes(t.cle));
      if (type) trouvees.push({ regle, partie: type.cle });
    } else if (regle.motifsN.some((m) => reste.startsWith(m))) {
      trouvees.push({ regle, partie: 'fichier' });
    }
  }
  // Une capture (MAIN_Paume_LayerManager) n'est pas aussi l'élément (MAIN_Paume).
  return trouvees.some((c) => estCapture(c.regle)) ? trouvees.filter((c) => estCapture(c.regle)) : trouvees;
}

/**
 * Analyse un nom de fichier pour un élève.
 * Le préfixe attendu est exactement « NOM_Prenom_ » (nom du dossier de l'élève).
 * Tolérances, dans l'ordre : préfixe mal écrit ou inversé, préfixe d'un autre
 * élève, pas de préfixe du tout. Ces cas sont reconnus mais signalés.
 */
export function analyserNom(nomFichier, eleve) {
  const point = nomFichier.lastIndexOf('.');
  const ext = point > 0 ? nomFichier.slice(point + 1).toLowerCase() : '';
  const base = point > 0 ? nomFichier.slice(0, point) : nomFichier;
  const complet = normaliser(base);
  const nom = normaliser(eleve.nom);
  const prenom = normaliser(eleve.prenom);
  const prefixeOk = base.startsWith(`${eleve.nom}_${eleve.prenom}_`);

  const candidats = [nom + prenom, prenom + nom]
    .filter((p) => complet.startsWith(p))
    .map((p) => complet.slice(p.length));
  if (candidats.length === 0) {
    const morceaux = base.split('_');
    if (morceaux.length > 2) candidats.push(normaliser(morceaux.slice(2).join('')));
    candidats.push(complet);
  }

  for (const reste of candidats) {
    const c = correspondances(reste);
    if (c.length) return { ext, prefixeOk, correspondances: c };
  }
  return { ext, prefixeOk, correspondances: [] };
}

/** Tous les fichiers d'un arbre, chacun avec son `chemin` relatif au dossier élève. */
export function tousLesFichiers(arbre) {
  return [...arbre.fichiers, ...arbre.dossiers.flatMap(tousLesFichiers)];
}

const pluriel = (dept) => `${dept}s`;

/**
 * Checklist d'un élève à partir de l'arbre de son dossier Drive.
 * @param arbre  { fichiers: [{ id, name, chemin, … }], dossiers: [arbre…] }
 * @param eleve  { nom, prenom, departement }
 */
export function evaluer(arbre, eleve) {
  const departement = DEPARTEMENTS.includes(eleve.departement) ? eleve.departement : null;
  const attendus = attendusPour(departement);
  const idsAttendus = new Set(attendus.map((r) => r.id));

  const items = attendus.map((r) => ({
    id: r.id,
    libelle: r.libelle,
    groupe: r.groupe,
    dossier: r.dossier,
    affichage: r.dossier ?? r.affichage ?? null,
    parties: estCapture(r)
      ? TYPES_CAPTURE.map((t) => ({ cle: t.cle, libelle: t.libelle, fichiers: [] }))
      : [{ cle: 'fichier', libelle: r.libelle, fichiers: [] }],
  }));
  const itemParId = new Map(items.map((i) => [i.id, i]));
  const ajouter = (idItem, partie, idFichier) => {
    itemParId.get(idItem).parties.find((p) => p.cle === partie).fichiers.push(idFichier);
  };

  const fichiers = tousLesFichiers(arbre).map((f) => {
    const analyse = analyserNom(f.name, eleve);
    const alertes = [];
    let statut;
    let elements = [];

    const applicables = analyse.correspondances.filter((c) => idsAttendus.has(c.regle.id));

    if (applicables.length) {
      statut = 'reconnu';
      for (const c of applicables) {
        ajouter(c.regle.id, c.partie, f.id);
        elements.push(c.regle.libelle);
        if (c.regle.dossier && !dansDossier(f.chemin, c.regle.dossier)) {
          alertes.push({
            type: 'dossier',
            message: `Rangé dans ${f.chemin || 'la racine du dossier'}, attendu dans ${c.regle.dossier}.`,
          });
        }
      }
      if (!analyse.prefixeOk) {
        alertes.push({ type: 'prefixe', message: `Le nom ne commence pas par ${eleve.nom}_${eleve.prenom}_.` });
      }
    } else if (analyse.correspondances.length) {
      elements = analyse.correspondances.map((c) => c.regle.libelle);
      const depts = [...new Set(analyse.correspondances.flatMap((c) => c.regle.depts))];
      if (departement) {
        statut = 'hors-departement';
        alertes.push({
          type: 'hors-departement',
          message: `Attendu seulement pour les ${depts.map(pluriel).join(' et ')}, pas pour les ${pluriel(departement)}.`,
        });
      } else {
        // Département pas encore renseigné : reconnu, mais ni compté ni signalé.
        statut = 'specifique';
        elements = elements.map((e) => `${e} (${depts.join(', ')})`);
      }
    } else if (idsAttendus.has('enviro-assets') && dansDossier(f.chemin, 'ENVIRO/ASSET')) {
      statut = 'reconnu';
      ajouter('enviro-assets', 'fichier', f.id);
      elements = [itemParId.get('enviro-assets').libelle];
    } else {
      statut = 'non-reconnu';
      alertes.push({ type: 'non-reconnu', message: 'Nom non reconnu : ne correspond à aucun élément attendu.' });
    }

    if (FORMATS_A_SIGNALER[analyse.ext]) {
      alertes.push({ type: 'format', message: FORMATS_A_SIGNALER[analyse.ext] });
    }

    return { ...f, statut, elements: [...new Set(elements)], alertes };
  });

  for (const item of items) item.present = item.parties.every((p) => p.fichiers.length > 0);

  return {
    departement,
    items,
    presents: items.filter((i) => i.present).length,
    total: items.length,
    fichiers,
    anomalies: fichiers.filter((f) => f.alertes.length > 0).length,
  };
}

/**
 * Vue d'un dossier (= d'un exercice) : éléments attendus qui s'y affichent (avec
 * leurs fichiers, où qu'ils soient rangés) et autres fichiers présents dans le dossier.
 */
export function vueDossier(res, dossier) {
  const items = res.items.filter((i) => i.affichage === dossier);
  const dansItems = new Set(items.flatMap((i) => i.parties.flatMap((p) => p.fichiers)));
  const autres = res.fichiers.filter((f) => dansDossier(f.chemin, dossier) && !dansItems.has(f.id));
  const parId = new Map(res.fichiers.map((f) => [f.id, f]));
  const concernes = [...dansItems].map((id) => parId.get(id)).concat(autres);
  return {
    departement: res.departement,
    items,
    autres,
    presents: items.filter((i) => i.present).length,
    total: items.length,
    anomalies: concernes.filter((f) => f?.alertes.length).length,
  };
}
