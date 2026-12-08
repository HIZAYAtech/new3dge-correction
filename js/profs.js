// Écran Profs (superviseur) : liste à gauche, fiche du prof choisi à droite.
// Rien n'est décidé ici : droits, garde-fous et fermeture des sessions sont dans la base
// (supabase/migrations/20261210000001_profs.sql). L'écran ne fait que les annoncer.

import { exigerProf, envoyerLien } from './auth.js';
import { afficherEntete } from './entete.js';
import { supabase } from './supabase.js';
import { listerExercices } from './evaluations.js';
import { nomProf, estSuperviseur } from './droits.js';
import { h, vider, messageChargement } from './dom.js';

const DUREE_AVIS = 6000;
const FORMAT_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const $ = (id) => document.getElementById(id);

const TRACES = {
  fermer: ['M6 6l12 12', 'M18 6L6 18'],
  annuler: ['M9 14L4 9l5-5', 'M4 9h10.5a5.5 5.5 0 0 1 0 11H11'],
};
function svg(attributs, traces) {
  const creer = (nom, props) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', nom);
    for (const [k, v] of Object.entries(props)) el.setAttribute(k, v);
    return el;
  };
  const el = creer('svg', attributs);
  el.append(...traces.map((d) => creer('path', { d })));
  return el;
}
const icone = (nom, taille = 18) => svg({
  class: 'hz-icon', width: taille, height: taille, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
}, TRACES[nom]);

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
if (moi && !estSuperviseur(moi)) window.location.replace('promo.html');
else if (moi) await demarrer();

async function demarrer() {
  afficherEntete(moi, { page: 'profs', bouton: 'hz-btn hz-btn-sm' });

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

  // --- Confirmations -------------------------------------------------------------
  let minuterie = null;
  function fermerAvis() {
    clearTimeout(minuterie);
    vider($('avis'));
  }
  function annoncer(message, action = null) {
    fermerAvis();
    $('avis').append(h('div', { class: 'hz-toast' },
      h('span', { class: 'hz-toast-msg' }, message),
      action ? h('button', { type: 'button', class: 'hz-btn hz-btn-plain hz-btn-sm', onclick: () => { fermerAvis(); action.faire(); } },
        action.icone === false ? null : icone('annuler', 16), action.libelle ?? 'Annuler') : null,
      h('button', { type: 'button', class: 'hz-iconbtn', 'aria-label': 'Fermer', title: 'Fermer', onclick: fermerAvis }, icone('fermer'))));
    minuterie = setTimeout(fermerAvis, DUREE_AVIS);
  }

  // --- Liste -----------------------------------------------------------------------
  function ligne(p) {
    const noms = exercices.filter((e) => p.exercices.includes(e.id)).map((e) => e.nom).join(', ');
    const role = estSuperviseur(p) ? 'Superviseur' : p.compte_test ? 'Compte de test' : 'Prof';
    return h('li', null, h('button', {
      type: 'button', class: 'hz-list-row', 'data-prof': p.id, 'aria-current': fiche?.id === p.id && 'true',
      onclick: () => { if (fiche?.id !== p.id) ouvrirFiche(p.id); },
    },
    h('span', { class: 'hz-list-main' },
      h('span', { class: 'hz-list-title' }, nomProf(p)),
      h('span', { class: 'hz-list-meta' }, p.email),
      h('span', { class: 'hz-list-meta' }, `${role}, ${noms || (estSuperviseur(p) ? 'tous les exercices' : 'aucun exercice')}`)),
    h('span', { class: 'hz-list-trail' },
      h('span', { class: 'hz-list-value', title: 'Dernière connexion' }, dateConnexion(p.derniere_connexion)))));
  }
  function section(titre, liste, colonne = null) {
    if (!liste.length) return null;
    return h('section', { class: 'hz-section', 'aria-label': titre },
      h('div', { class: 'hz-section-head' },
        h('h2', { class: 'hz-section-title' }, titre),
        h('span', { class: 'hz-section-count' }, liste.length),
        h('span', { class: 'hz-section-spacer' }),
        colonne ? h('span', { class: 'hz-list-meta' }, colonne) : null),
      h('ul', { class: 'hz-list' }, liste.map(ligne)));
  }
  function afficherListe() {
    vider($('sections'), section('Actifs', profs.filter((p) => p.actif), 'Dernière connexion'), section('Désactivés', profs.filter((p) => !p.actif)));
    $('btn-ajouter').classList.toggle('hz-btn-primary', !fiche); // fiche ouverte : l'action principale est « Enregistrer »
  }

  /** Après une écriture : liste relue ; la fiche ouverte garde la saisie en cours. */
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

  /** Quitte la fiche ouverte : une saisie non enregistrée reste récupérable. Faux pendant un enregistrement. */
  function abandonner() {
    if (fiche?.occupee) return false;
    if (fiche?.estModifiee()) {
      const { id, saisie } = fiche;
      annoncer('Modifications non enregistrées abandonnées', { faire: () => { if (!fiche?.occupee) montrerFiche(id, saisie); } });
    }
    return true;
  }

  function ouvrirFiche(id) {
    if (abandonner()) montrerFiche(id);
  }

  function champ(nom, libelle, { type = 'text', desactive = false, aide = '' } = {}) {
    const input = h('input', {
      id: `champ-${nom}`, class: 'hz-input', type, value: fiche.saisie[nom], disabled: desactive,
      autocomplete: 'off', spellcheck: 'false', 'aria-describedby': `champ-${nom}-msg`,
    });
    const message = h('div', { id: `champ-${nom}-msg`, class: 'hz-field-msg' }, aide);
    return {
      input,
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

  /** @param saisie modifications à reprendre, sinon la fiche enregistrée */
  function montrerFiche(id, saisie = null) {
    const p = id ? trouver(id) : null;
    const soi = p?.id === moi.id;
    const depart = p ? saisieDe(p) : VIDE;
    fiche = { id, depart, saisie: structuredClone(saisie ?? depart), occupee: false };
    const f = fiche;
    f.estModifiee = () => normalise(f.saisie) !== normalise(f.depart);

    const champs = {
      prenom: champ('prenom', 'Prénom'),
      nom: champ('nom', 'Nom'),
      email: champ('email', 'Email', {
        type: 'email', desactive: soi || p?.compte_test,
        aide: soi ? 'Ton email, ton rôle et ton accès se changent depuis un autre compte superviseur.'
          : p?.compte_test ? 'Compte de test : adresse sans boîte mail.' : '',
      }),
    };
    const enregistrer = h('button', { type: 'submit', class: 'hz-btn hz-btn-primary' }, p ? 'Enregistrer la fiche' : 'Ajouter le prof');
    const erreurGenerale = h('div', { class: 'hz-field-msg is-error', role: 'alert' });

    // Rôle
    const roles = [['prof', 'Prof'], ['superviseur', 'Superviseur']].map(([code, libelle]) => h('button', {
      type: 'button', 'data-role': code, disabled: soi || p?.compte_test,
      onclick: () => { f.saisie.role = code; maj(); },
    }, libelle));
    const aideExercices = h('div', { class: 'hz-field-msg' });

    // Exercices
    const cases = exercices.map((e) => h('label', { class: 'hz-check' },
      h('input', {
        type: 'checkbox', class: 'hz-check-input', value: e.id, checked: f.saisie.exercices.includes(e.id),
        onchange: (ev) => {
          const garde = f.saisie.exercices.filter((x) => x !== e.id);
          f.saisie.exercices = ev.target.checked ? [...garde, e.id] : garde;
          maj();
        },
      }),
      h('span', { class: 'hz-check-box', 'aria-hidden': 'true' }, svg({ viewBox: '0 0 16 16', width: 16, height: 16 }, ['M3.5 8.5l3 3 6-6.5'])),
      h('span', { class: 'hz-check-text' }, e.nom)));

    /** Ce qui ne va pas dans l'email saisi, ou null. */
    function problemeEmail() {
      const email = f.saisie.email.trim().toLowerCase();
      if (!FORMAT_EMAIL.test(email)) return 'Saisis une adresse complète, comme prenom.nom@exemple.com.';
      const autre = profs.find((x) => x.email === email && x.id !== id);
      return autre ? `Cet email est déjà celui de ${nomProf(autre)}.` : null;
    }

    const btnLien = h('button', { type: 'button', class: 'hz-btn', onclick: lien }, 'Envoyer le lien de connexion');
    const noteLien = h('div', { class: 'hz-field-msg' });
    const emailChange = () => p && f.saisie.email.trim().toLowerCase() !== p.email;

    function maj() {
      for (const b of roles) b.setAttribute('aria-pressed', String(b.dataset.role === f.saisie.role));
      aideExercices.textContent = f.saisie.role === 'superviseur'
        ? 'Un superviseur note tous les exercices ; ceux-ci s’ouvrent en premier.'
        : 'Les seuls que ce prof peut noter ; ils s’ouvrent en premier.';
      const complet = f.saisie.prenom.trim() && f.saisie.nom.trim() && !problemeEmail();
      enregistrer.disabled = f.occupee || !complet || !f.estModifiee();
      btnLien.disabled = Boolean(emailChange());
      if (emailChange()) noteLien.textContent = 'Enregistre d’abord le nouvel email.';
      else if (btnLien.disabled === false && noteLien.textContent.startsWith('Enregistre')) noteLien.textContent = '';
    }
    for (const [nom, c] of Object.entries(champs)) {
      c.input.addEventListener('input', () => {
        f.saisie[nom] = c.input.value;
        // L'email se juge en quittant le champ, ou dès qu'il est rempli et déjà pris.
        const probleme = nom === 'email' ? problemeEmail() : null;
        c.erreur(probleme && (c.input.hasAttribute('aria-invalid') || probleme.startsWith('Cet')) ? probleme : '');
        maj();
      });
    }
    champs.email.input.addEventListener('blur', () => champs.email.erreur(f.saisie.email.trim() ? problemeEmail() : ''));

    async function ecrire(valeurs) {
      const { data, error } = await supabase.rpc('enregistrer_prof', {
        p_id: id, p_prenom: valeurs.prenom, p_nom: valeurs.nom, p_email: valeurs.email, p_role: valeurs.role, p_exercices: valeurs.exercices,
      });
      if (error) throw error;
      await rafraichir();
      return data;
    }

    async function soumettre(ev) {
      ev.preventDefault();
      if (enregistrer.disabled) return;
      f.occupee = true;
      erreurGenerale.textContent = '';
      maj();
      try {
        const cible = await ecrire(f.saisie);
        f.occupee = false;
        montrerFiche(cible);
        afficherListe();
        const enregistre = trouver(cible);
        if (p) annoncer(`Fiche de ${nomProf(enregistre)} enregistrée`, { faire: () => remettre(depart) });
        else annoncer(`Fiche de ${nomProf(enregistre)} créée`, { libelle: 'Envoyer le lien', icone: false, faire: () => envoyer(enregistre) });
      } catch (error) {
        f.occupee = false;
        if (error.code === '23505') champs.email.erreur(enClair(error));
        else erreurGenerale.textContent = enClair(error);
        maj();
      }
    }
    async function remettre(valeurs) {
      try {
        await ecrire(valeurs);
        if (fiche?.id === id) { montrerFiche(id); afficherListe(); }
        annoncer('Fiche remise comme avant');
      } catch (error) { annoncer(enClair(error)); }
    }

    // Accès
    async function envoyer(cible) {
      btnLien.disabled = true;
      noteLien.className = 'hz-field-msg';
      noteLien.textContent = 'Envoi…';
      const { ok, message } = await envoyerLien(cible.email);
      noteLien.textContent = ok ? '' : message;
      noteLien.classList.toggle('is-error', !ok);
      annoncer(ok ? `Lien envoyé à ${cible.email}` : message);
      maj();
    }
    function lien() { return envoyer(p); }

    async function changerActif(actif) {
      const { data, error } = await supabase.from('profs').update({ actif }).eq('id', id).select('id');
      const refus = error ? enClair(error) : data.length ? null : 'Réservé au superviseur.';
      if (refus) { annoncer(refus); return; }
      await rafraichir().catch(() => {});
      if (fiche?.id === id) montrerFiche(id, fiche.estModifiee() ? fiche.saisie : null);
      annoncer(`Compte de ${nomProf(p)} ${actif ? 'réactivé' : 'désactivé'}`, { faire: () => changerActif(!actif) });
    }

    const acces = p && h('section', { class: 'hz-section fiche-acces', 'aria-label': 'Accès' },
      h('div', { class: 'hz-section-head' }, h('h3', { class: 'hz-section-title' }, 'Accès')),
      h('p', { class: 'fiche-note' }, p.actif
        ? `Dernière connexion : ${dateConnexion(p.derniere_connexion)}.`
        : 'Compte désactivé : connexion impossible. Ses notes, commentaires et calques sont conservés.'),
      p.actif && !p.compte_test ? [btnLien, noteLien] : null,
      soi ? null : h('button', { type: 'button', class: 'hz-btn', id: 'btn-actif', onclick: () => changerActif(!p.actif) },
        p.actif ? 'Désactiver le compte' : 'Réactiver le compte'));

    const titre = h('h2', { id: 'fiche-titre', tabindex: '-1' }, p ? nomProf(p) : 'Nouveau prof');
    vider($('fiche'),
      h('div', { class: 'fiche-tete' }, titre,
        h('button', { type: 'button', class: 'hz-iconbtn', 'aria-label': 'Fermer la fiche', title: 'Fermer la fiche (Échap)', onclick: fermerFiche }, icone('fermer'))),
      h('form', { class: 'fiche-form', novalidate: true, onsubmit: soumettre },
        h('div', { class: 'fiche-identite' }, champs.prenom.element, champs.nom.element),
        champs.email.element,
        h('div', { class: 'hz-field' },
          h('span', { class: 'hz-field-label' }, 'Rôle'),
          h('div', { class: 'hz-seg', role: 'group', 'aria-label': 'Rôle' }, roles)),
        h('div', { class: 'hz-field' },
          h('span', { class: 'hz-field-label' }, 'Exercices assignés'),
          aideExercices,
          h('div', { class: 'exercices', role: 'group', 'aria-label': 'Exercices assignés' }, cases)),
        erreurGenerale,
        h('div', { class: 'fiche-actions' }, enregistrer)),
      acces);
    maj();
    $('fiche').hidden = false;
    $('fiche').scrollTop = 0;
    afficherListe();
    (p ? titre : champs.prenom.input).focus();
  }

  $('btn-ajouter').addEventListener('click', () => { if (!fiche || fiche.id) ouvrirFiche(null); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && fiche) fermerFiche(); });
  window.addEventListener('beforeunload', (ev) => {
    if (fiche?.occupee || fiche?.estModifiee()) { ev.preventDefault(); ev.returnValue = ''; }
  });
  document.addEventListener('avant-rechargement', (ev) => {
    if (!fiche?.occupee && !fiche?.estModifiee()) return;
    ev.preventDefault();
    annoncer('Enregistre ou ferme la fiche avant de recharger');
  });

  afficherListe();
  $('page').hidden = false;
}
