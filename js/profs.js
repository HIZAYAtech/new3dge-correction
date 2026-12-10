// Écran Profs (superviseur) : liste à gauche, fiche du prof choisi à droite.
// Rien n'est décidé ici : droits, garde-fous et fermeture des sessions sont dans la base
// (supabase/migrations/20261210000001_profs.sql). L'écran ne fait que les annoncer.

import { exigerProf } from './auth.js';
import { mailInvitation } from './lien-connexion.js';
import { afficherCadre } from './entete.js';
import { supabase } from './supabase.js';
import { listerExercices } from './evaluations.js';
import { nomProf, estSuperviseur } from './droits.js';
import { h, vider, messageChargement } from './dom.js';
import { boutonIcone, caseACocher, confirmer, segmente, messages } from './charte.js';

const FORMAT_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const $ = (id) => document.getElementById(id);
const SITE = () => new URL('./', window.location.href).href; // l'adresse du site, page de connexion

function dateConnexion(iso) {
  if (!iso) return 'jamais';
  const d = new Date(iso);
  const jour = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
  return `${jour} ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
}

/** Ce qui se modifie dans une fiche. */
const saisieDe = (p) => ({ prenom: p.prenom, nom: p.nom, email: p.email, role: p.role, exercices: [...p.exercices].sort() });
const VIDE = { prenom: '', nom: '', email: '', role: 'prof', exercices: [] };
const normalise = (s) => JSON.stringify({ ...s, prenom: s.prenom.trim(), nom: s.nom.trim(), email: s.email.trim().toLowerCase(), exercices: [...s.exercices].sort() });

/** Refus de la base, en clair. */
function enClair(error) {
  if (error.code === '42501') return 'Réservé au superviseur.';
  if (error.code === '23505') return 'Cet email est déjà utilisé par un autre prof.';
  if (error.code === '23514') return 'Email ou rôle refusé pour ce compte.';
  if (error.code === 'P0001') return error.message;
  return `Enregistrement impossible : ${error.message}`;
}

const moi = await exigerProf();
if (moi && !estSuperviseur(moi)) window.location.replace('accueil.html');
else if (moi) await demarrer();

async function demarrer() {
  afficherCadre(moi, 'profs');

  let profs = [];
  let exercices = [];
  let fiche = null; // { id | null, saisie, depart, estModifiee() }

  async function lire() {
    const { data, error } = await supabase.rpc('liste_profs');
    if (error) throw error;
    profs = data;
  }
  try {
    [exercices] = await Promise.all([listerExercices(), lire()]);
  } catch (err) {
    vider($('sections'), h('p', { class: 'erreur' }, messageChargement('la liste des profs', err)));
    $('btn-ajouter').hidden = true;
    $('page').hidden = false;
    return;
  }
  const trouver = (id) => profs.find((p) => p.id === id);

  const { annoncer } = messages($('avis'));
  const alerter = (message) => annoncer(message, null, 'alerte');


  // --- Liste -----------------------------------------------------------------------
  /** Une ligne de métadonnée, deux informations au plus : le rôle et les exercices. */
  function resume(p) {
    if (estSuperviseur(p)) return 'Superviseur';
    const noms = exercices.filter((e) => p.exercices.includes(e.id)).map((e) => e.nom);
    const role = p.compte_test ? 'Compte de test' : 'Prof';
    const quoi = !noms.length ? 'aucun exercice' : noms.length > 2 ? `${noms.length} exercices` : noms.join(', ');
    return `${role} · ${quoi}`;
  }
  function ligne(p) {
    return h('li', null, h('button', {
      type: 'button', class: 'hz-list-row', 'data-prof': p.id, 'aria-current': fiche?.id === p.id && 'true',
      onclick: () => { if (fiche?.id !== p.id) ouvrirFiche(p.id); },
    },
    h('span', { class: 'hz-list-main' },
      h('span', { class: 'hz-list-title' }, nomProf(p)),
      h('span', { class: 'hz-list-meta' }, resume(p))),
    h('span', { class: 'hz-list-trail' },
      h('span', { class: 'hz-list-value', title: 'Dernière connexion' }, dateConnexion(p.derniere_connexion)))));
  }
  function section(titre, liste, colonne = null) {
    if (!liste.length) return null;
    return h('section', { class: 'hz-section', 'aria-label': titre },
      h('div', { class: 'hz-section-head' },
        h('h2', { class: 'hz-section-title' }, titre),
        h('span', { class: 'hz-section-spacer' }),
        colonne ? h('span', { class: 'hz-list-meta' }, colonne) : null),
      h('ul', { class: 'hz-list' }, liste.map(ligne)));
  }
  function afficherListe() {
    vider($('sections'), section('Actifs', profs.filter((p) => p.actif), 'Dernière connexion'), section('Désactivés', profs.filter((p) => !p.actif)));
    $('btn-ajouter').classList.toggle('hz-btn-primary', !(fiche && !fiche.id)); // nouvelle fiche : l'action principale est « Ajouter le prof »
  }

  async function rafraichir() {
    await lire();
    afficherListe();
  }

  // --- Fiche -----------------------------------------------------------------------
  function fermerFiche() {
    if (!abandonner()) return;
    const id = fiche?.id;
    fiche = null;
    $('fiche').hidden = true;
    afficherListe();
    (document.querySelector(`[data-prof="${id}"]`) ?? $('btn-ajouter')).focus();
  }

  /** Quitte la fiche ouverte : ce qui n'a pas été enregistré reste récupérable. Faux pendant un ajout. */
  function abandonner() {
    if (fiche?.occupee) return false;
    if (fiche?.estModifiee()) {
      const { id, saisie } = fiche;
      annoncer(id ? 'Modification non enregistrée abandonnée' : 'Nouveau prof abandonné', { faire: () => { if (!fiche?.occupee) montrerFiche(id, saisie); } });
    }
    return true;
  }

  function ouvrirFiche(id) {
    if (abandonner()) montrerFiche(id);
  }

  function champ(nom, libelle, valeur, { type = 'text', desactive = false, aide = '' } = {}) {
    const input = h('input', {
      id: `champ-${nom}`, class: 'hz-input', type, value: valeur, disabled: desactive,
      autocomplete: 'off', spellcheck: 'false', 'aria-describedby': `champ-${nom}-msg`,
    });
    const message = h('div', { id: `champ-${nom}-msg`, class: 'hz-field-msg' }, aide);
    return {
      input,
      message,
      element: h('div', { class: 'hz-field' },
        h('label', { class: 'hz-field-label', for: `champ-${nom}` }, libelle),
        h('div', { class: 'hz-input-wrap' }, input), message),
      erreur(texte) {
        message.textContent = texte || aide;
        message.classList.toggle('is-error', Boolean(texte));
        if (texte) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
      },
    };
  }

  /** Ce qui ne va pas dans un email, ou null. */
  function problemeEmail(saisi, id) {
    const email = saisi.trim().toLowerCase();
    if (!FORMAT_EMAIL.test(email)) return 'Saisissez une adresse complète, comme prenom.nom@exemple.com.';
    const autre = profs.find((x) => x.email === email && x.id !== id);
    return autre ? `Cet email est déjà celui de ${nomProf(autre)}.` : null;
  }

  const aideExercices = (role) => (role === 'superviseur'
    ? 'Un superviseur note tous les exercices ; ceux-ci s’ouvrent en premier.'
    : 'Les seuls que ce prof peut noter ; ils s’ouvrent en premier.');

  async function ecrire(id, valeurs) {
    const { data, error } = await supabase.rpc('enregistrer_prof', {
      p_id: id, p_prenom: valeurs.prenom.trim(), p_nom: valeurs.nom.trim(), p_email: valeurs.email.trim().toLowerCase(),
      p_role: valeurs.role, p_exercices: valeurs.exercices,
    });
    if (error) throw error;
    return data;
  }

  /** @param saisie ce qui n'avait pas été enregistré, à reprendre */
  function montrerFiche(id, saisie = null) {
    $('fiche').hidden = false; // avant de construire : le curseur s'y pose
    $('fiche').scrollTop = 0;
    if (id) ficheProf(trouver(id), saisie); else ficheNouveau(saisie);
    afficherListe();
  }

  /** Nouveau prof : rien n'existe avant « Ajouter le prof ». */
  function ficheNouveau(saisie) {
    fiche = { id: null, saisie: structuredClone(saisie ?? VIDE), occupee: false };
    const f = fiche;
    f.estModifiee = () => normalise(f.saisie) !== normalise(VIDE);

    const champs = { prenom: champ('prenom', 'Prénom', f.saisie.prenom), nom: champ('nom', 'Nom', f.saisie.nom), email: champ('email', 'Email', f.saisie.email, { type: 'email' }) };
    const ajouter = h('button', { type: 'submit', class: 'hz-btn hz-btn-primary' }, 'Ajouter le prof');
    const erreurGenerale = h('div', { class: 'hz-field-msg is-error', role: 'alert' });
    const aide = h('div', { class: 'hz-field-msg' });
    const roles = segmente({
      libelle: 'Rôle', valeur: f.saisie.role,
      options: [{ id: 'prof', libelle: 'Prof' }, { id: 'superviseur', libelle: 'Superviseur' }],
      surChoix: (code) => { f.saisie.role = code; roles.definir(code); maj(); },
    });
    const cases = exercices.map((e) => caseACocher({
      libelle: e.nom, valeur: e.id, cochee: f.saisie.exercices.includes(e.id),
      surChangement: (ev) => {
        const garde = f.saisie.exercices.filter((x) => x !== e.id);
        f.saisie.exercices = ev.target.checked ? [...garde, e.id] : garde;
      },
    }));
    function maj() {
      aide.textContent = aideExercices(f.saisie.role);
      ajouter.disabled = f.occupee || !(f.saisie.prenom.trim() && f.saisie.nom.trim() && !problemeEmail(f.saisie.email, null));
    }
    for (const [nom, c] of Object.entries(champs)) {
      c.input.addEventListener('input', () => {
        f.saisie[nom] = c.input.value;
        const probleme = nom === 'email' ? problemeEmail(f.saisie.email, null) : null;
        c.erreur(probleme && (c.input.hasAttribute('aria-invalid') || probleme.startsWith('Cet')) ? probleme : '');
        maj();
      });
    }
    champs.email.input.addEventListener('blur', () => champs.email.erreur(f.saisie.email.trim() ? problemeEmail(f.saisie.email, null) : ''));

    async function soumettre(ev) {
      ev.preventDefault();
      if (ajouter.disabled) return;
      f.occupee = true;
      erreurGenerale.textContent = '';
      maj();
      try {
        const cible = await ecrire(null, f.saisie);
        await rafraichir();
        f.occupee = false;
        montrerFiche(cible);
        const cree = trouver(cible);
        annoncer(`Fiche de ${nomProf(cree)} créée`, { libelle: 'Préparer l’invitation', icone: false, faire: () => inviter(cree) });
      } catch (error) {
        f.occupee = false;
        if (error.code === '23505') champs.email.erreur(enClair(error));
        else erreurGenerale.textContent = enClair(error);
        maj();
      }
    }

    const titre = h('h2', { id: 'fiche-titre', tabindex: '-1' }, 'Nouveau prof');
    vider($('fiche'),
      h('div', { class: 'fiche-tete' }, titre, boutonIcone('fermer', 'Fermer la fiche (Échap)', fermerFiche)),
      h('form', { class: 'fiche-form', novalidate: true, onsubmit: soumettre },
        h('div', { class: 'fiche-identite' }, champs.prenom.element, champs.nom.element),
        champs.email.element,
        h('div', { class: 'hz-field' }, h('span', { class: 'hz-field-label' }, 'Rôle'), roles.element),
        h('div', { class: 'hz-field' },
          h('span', { class: 'hz-field-label' }, 'Exercices assignés'), aide,
          h('div', { class: 'cases', role: 'group', 'aria-label': 'Exercices assignés' }, cases)),
        erreurGenerale,
        h('div', { class: 'fiche-actions' }, ajouter)));
    maj();
    champs.prenom.input.focus();
  }

  /**
   * Prof existant : nom, rôle et exercices s'enregistrent aussitôt, l'un après l'autre ;
   * changer l'adresse et désactiver le compte passent par une confirmation.
   */
  function ficheProf(p, saisie) {
    const id = p.id;
    const soi = id === moi.id;
    const verrou = soi || p.compte_test; // email et rôle
    let demande = saisieDe(p); // ce qui est enregistré, ou en cours d'enregistrement
    fiche = { id, saisie: structuredClone(saisie ?? demande), occupee: false, enCours: 0 };
    const f = fiche;
    const estOuverte = () => fiche === f;
    const nom = () => nomProf(trouver(id) ?? p); // à jour après un changement de nom
    f.estModifiee = () => normalise(f.saisie) !== normalise(demande);

    const etat = h('span', { class: 'enregistre', role: 'status' });
    const etatExercices = h('span', { class: 'enregistre', role: 'status' });
    let file = Promise.resolve();

    /**
     * Enregistre la fiche avec ces changements, après ceux déjà demandés.
     * @param apres message une fois enregistré (avec « Annuler » éventuel) ; refusé, la fiche est relue.
     */
    function sauver(changes, zone = etat, apres = null) {
      const avant = demande;
      demande = { ...demande, ...changes };
      const valeurs = demande;
      f.enCours += 1;
      zone.className = 'enregistre';
      zone.textContent = 'Enregistrement…';
      file = file.then(async () => {
        try {
          await ecrire(id, valeurs);
          await rafraichir().catch(() => {});
          if (estOuverte()) {
            if (f.enCours === 1) zone.textContent = 'Enregistré';
            titre.textContent = nom();
          }
          apres?.(avant);
        } catch (error) {
          demande = avant;
          alerter(enClair(error));
          if (estOuverte()) montrerFiche(id, { ...f.saisie, ...Object.fromEntries(Object.keys(changes).map((k) => [k, avant[k]])) });
        } finally {
          f.enCours -= 1;
        }
      });
      return file;
    }

    // Prénom et nom : enregistrés en quittant le champ, ou avec Entrée
    const champs = {
      prenom: champ('prenom', 'Prénom', f.saisie.prenom),
      nom: champ('nom', 'Nom', f.saisie.nom),
    };
    for (const [nom, c] of Object.entries(champs)) {
      const valider = () => {
        const texte = c.input.value.trim();
        if (!texte) { c.erreur(`${nom === 'prenom' ? 'Le prénom' : 'Le nom'} ne peut pas rester vide.`); return; }
        c.erreur('');
        if (texte !== demande[nom].trim()) sauver({ [nom]: texte });
      };
      c.input.addEventListener('input', () => { f.saisie[nom] = c.input.value; if (c.input.value.trim()) c.erreur(''); });
      c.input.addEventListener('change', valider);
      c.input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); valider(); } });
    }

    // Email : « Changer l'adresse » apparaît quand il diffère, puis confirmation
    const email = champ('email', 'Email', f.saisie.email, {
      type: 'email', desactive: verrou,
      aide: soi ? 'Votre email, votre rôle et votre accès se changent depuis un autre compte superviseur.'
        : p.compte_test ? 'Compte de test : adresse sans boîte mail.' : '',
    });
    const btnAdresse = h('button', { type: 'button', class: 'hz-btn hz-btn-sm', onclick: () => changerAdresse() }, 'Changer l’adresse');
    const actionsAdresse = h('div', { class: 'adresse-actions' }, btnAdresse,
      h('button', { type: 'button', class: 'hz-btn hz-btn-plain hz-btn-sm', onclick: () => remettreAdresse() }, 'Garder l’ancienne'));
    const emailModifie = () => f.saisie.email.trim().toLowerCase() !== demande.email;
    function majAdresse() {
      actionsAdresse.hidden = !emailModifie();
      majInvitation();
    }
    function remettreAdresse() {
      f.saisie.email = demande.email;
      email.input.value = demande.email;
      email.erreur('');
      majAdresse();
      email.input.focus();
    }
    async function changerAdresse() {
      const nouvelle = f.saisie.email.trim().toLowerCase();
      const probleme = problemeEmail(nouvelle, id);
      if (probleme) { email.erreur(probleme); email.input.focus(); return; }
      const ok = await confirmer({
        titre: `Changer l’adresse de ${nom()} ?`,
        corps: `Ses sessions ouvertes seront fermées. Il faudra se reconnecter avec ${nouvelle} : l’ancienne adresse ne permettra plus d’entrer.`,
        libelle: 'Changer l’adresse', danger: false,
      });
      if (!ok || !estOuverte()) { if (estOuverte()) email.input.focus(); return; }
      f.saisie.email = nouvelle;
      email.input.value = nouvelle;
      sauver({ email: nouvelle }, etat, () => { if (estOuverte()) majAdresse(); annoncer(`Adresse de ${nom()} changée`); });
      majAdresse();
    }
    email.input.addEventListener('input', () => {
      f.saisie.email = email.input.value;
      const probleme = problemeEmail(f.saisie.email, id);
      email.erreur(probleme && (email.input.hasAttribute('aria-invalid') || probleme.startsWith('Cet')) ? probleme : '');
      majAdresse();
    });
    email.input.addEventListener('blur', () => { if (emailModifie()) email.erreur(problemeEmail(f.saisie.email, id) ?? ''); });
    email.input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && emailModifie()) { ev.preventDefault(); changerAdresse(); }
    });

    // Rôle
    const aide = h('div', { class: 'hz-field-msg' }, aideExercices(f.saisie.role));
    const roles = segmente({
      libelle: 'Rôle', desactive: verrou, valeur: f.saisie.role,
      options: [{ id: 'prof', libelle: 'Prof' }, { id: 'superviseur', libelle: 'Superviseur' }],
      surChoix: (code) => {
        if (code === demande.role) return;
        f.saisie.role = code;
        roles.definir(code);
        aide.textContent = aideExercices(code);
        sauver({ role: code }, etat, (avant) => annoncer(
          `${nom()} est maintenant ${code === 'superviseur' ? 'superviseur' : 'prof'}`,
          { faire: () => { if (estOuverte()) { f.saisie.role = avant.role; roles.definir(avant.role); aide.textContent = aideExercices(avant.role); } sauverHorsFiche({ role: avant.role }); } },
        ));
      },
    });
    /** « Annuler » d'un message : fiche peut-être fermée entre-temps. */
    function sauverHorsFiche(changes) {
      if (estOuverte()) { sauver(changes); return; }
      const cible = trouver(id);
      if (!cible) return;
      ecrire(id, { ...saisieDe(cible), ...changes }).then(rafraichir).then(() => annoncer('Remis comme avant')).catch((error) => alerter(enClair(error)));
    }

    // Exercices
    const cases = exercices.map((e) => caseACocher({
      libelle: e.nom, valeur: e.id, cochee: f.saisie.exercices.includes(e.id),
      surChangement: (ev) => {
        const garde = f.saisie.exercices.filter((x) => x !== e.id);
        f.saisie.exercices = (ev.target.checked ? [...garde, e.id] : garde).sort();
        sauver({ exercices: f.saisie.exercices }, etatExercices);
      },
    }));

    // Accès
    // Invitation : un brouillon dans la messagerie du superviseur, avec le lien du site (adresse pré-remplie).
    const btnLien = h('a', { class: 'hz-btn', id: 'btn-inviter' }, 'Préparer l’invitation');
    const noteLien = h('div', { class: 'hz-field-msg' }, 'Ouvre un brouillon dans votre messagerie : rien ne part sans vous.');
    function majInvitation() {
      const bloque = emailModifie();
      if (bloque) btnLien.removeAttribute('href'); else btnLien.href = mailInvitation(trouver(id) ?? p, SITE()).href;
      btnLien.setAttribute('aria-disabled', String(bloque));
    }

    async function desactiver() {
      const ok = await confirmer({
        titre: `Désactiver le compte de ${nom()} ?`,
        corps: 'Ses sessions ouvertes seront fermées et la connexion deviendra impossible. Ses notes, commentaires et calques restent ; le compte pourra être réactivé.',
        libelle: 'Désactiver',
      });
      if (ok) changerActif(false);
    }
    async function changerActif(actif) {
      const { data, error } = await supabase.from('profs').update({ actif }).eq('id', id).select('id');
      const refus = error ? enClair(error) : data.length ? null : 'Réservé au superviseur.';
      if (refus) { alerter(refus); return; }
      await rafraichir().catch(() => {});
      if (fiche?.id === id) montrerFiche(id, fiche.estModifiee() ? fiche.saisie : null);
      if (actif) annoncer(`Compte de ${nom()} réactivé`, { faire: () => changerActif(false) });
      else annoncer(`Compte de ${nom()} désactivé`);
    }

    const acces = h('section', { class: 'hz-section fiche-acces', 'aria-label': 'Accès' },
      h('div', { class: 'hz-section-head' }, h('h3', { class: 'hz-section-title' }, 'Accès')),
      h('p', { class: 'fiche-note' }, p.actif
        ? `Dernière connexion : ${dateConnexion(p.derniere_connexion)}.`
        : 'Compte désactivé : connexion impossible. Ses notes, commentaires et calques sont conservés.'),
      p.actif && !p.compte_test ? [btnLien, noteLien] : null,
      soi ? null : p.actif
        ? h('button', { type: 'button', class: 'hz-btn hz-btn-danger', id: 'btn-actif', onclick: desactiver }, 'Désactiver le compte')
        : h('button', { type: 'button', class: 'hz-btn', id: 'btn-actif', onclick: () => changerActif(true) }, 'Réactiver le compte'));

    const titre = h('h2', { id: 'fiche-titre', tabindex: '-1' }, nomProf(p));
    vider($('fiche'),
      h('div', { class: 'fiche-tete' }, h('div', { class: 'fiche-nom' }, titre, etat),
        boutonIcone('fermer', 'Fermer la fiche (Échap)', fermerFiche)),
      h('div', { class: 'fiche-form' },
        h('div', { class: 'fiche-identite' }, champs.prenom.element, champs.nom.element),
        h('div', { class: 'fiche-email' }, email.element, actionsAdresse),
        h('div', { class: 'hz-field' }, h('span', { class: 'hz-field-label' }, 'Rôle'), roles.element),
        h('div', { class: 'hz-field' },
          h('div', { class: 'libelle-etat' }, h('span', { class: 'hz-field-label' }, 'Exercices assignés'), etatExercices),
          aide,
          h('div', { class: 'cases', role: 'group', 'aria-label': 'Exercices assignés' }, cases))),
      acces);
    for (const nom of ['prenom', 'nom']) if (!f.saisie[nom].trim()) champs[nom].erreur(`${nom === 'prenom' ? 'Le prénom' : 'Le nom'} ne peut pas rester vide.`);
    if (emailModifie()) email.erreur(problemeEmail(f.saisie.email, id) ?? '');
    majAdresse();
    titre.focus();
  }

  /** Invitation d'un prof qui vient d'être créé : le brouillon s'ouvre dans la messagerie. */
  function inviter(cible) {
    h('a', { href: mailInvitation(cible, SITE()).href }).click();
  }

  $('btn-ajouter').addEventListener('click', () => { if (!fiche || fiche.id) ouvrirFiche(null); });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && fiche && !document.querySelector('dialog[open]')) fermerFiche();
  });
  const enAttente = () => fiche?.occupee || fiche?.enCours > 0 || fiche?.estModifiee();
  window.addEventListener('beforeunload', (ev) => {
    if (enAttente()) { ev.preventDefault(); ev.returnValue = ''; }
  });
  document.addEventListener('avant-rechargement', (ev) => {
    if (!enAttente()) return;
    ev.preventDefault();
    alerter(fiche.id ? 'Terminez ou fermez la fiche avant de recharger' : 'Ajoutez le prof ou fermez la fiche avant de recharger');
  });

  afficherListe();
  $('page').hidden = false;
}
