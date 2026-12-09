// Écran Connexion : une adresse, puis « Consultez vos mails ».
import { demanderLien, sessionActive, MSG_REFUS } from './auth.js';
import { erreurLien, TEXTES_LIEN } from './lien-connexion.js';

const DELAI_RENVOI = 60; // secondes : le délai imposé par Supabase entre deux mails
const CLE_EMAIL = 'connexion:email'; // dernière adresse qui a reçu un lien, dans ce navigateur
const $ = (id) => document.getElementById(id);
const champ = $('email');
const bouton = $('btn-envoyer');
let aCorriger = false; // une première erreur a été montrée : le message suit la saisie
let minuterie = null;

const adresse = () => champ.value.trim().toLowerCase();

/** Seul écran visible : 'formulaire', 'envoye' ou 'desactive' (alors rien d'autre dans la page). */
function montrer(ecran) {
  for (const id of ['formulaire', 'envoye', 'desactive']) $(id).hidden = id !== ecran;
  $('haut').hidden = ecran === 'desactive';
}

function probleme() {
  const a = adresse();
  if (!a) return 'Saisissez votre email.';
  if (!a.includes('@')) return 'Il manque le @ de l’adresse.';
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(a) ? '' : 'L’adresse semble incomplète après le @.';
}

function direErreur(texte) {
  $('email-msg').textContent = texte;
  if (texte) champ.setAttribute('aria-invalid', 'true'); else champ.removeAttribute('aria-invalid');
}

// --- Formulaire --------------------------------------------------------------------
champ.addEventListener('input', () => direErreur(aCorriger ? probleme() : ''));
champ.addEventListener('blur', () => { if (adresse() && probleme()) { aCorriger = true; direErreur(probleme()); } });

$('formulaire').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (bouton.disabled) return;
  if (probleme()) {
    aCorriger = true;
    direErreur(probleme());
    champ.focus();
    return;
  }
  direErreur('');
  bouton.disabled = true;
  bouton.textContent = 'Envoi…';
  const { ok, message, desactive } = await demander();
  bouton.disabled = false;
  bouton.textContent = libelleBouton;
  if (desactive) montrer('desactive');
  else if (ok) montrerEnvoye();
  else direErreur(message);
});

async function demander() {
  try {
    return await demanderLien(adresse());
  } catch {
    return { ok: false, message: 'Pas de réponse du serveur. Vérifiez votre connexion, puis réessayez.' };
  }
}

let libelleBouton = 'Recevoir le lien';

function retenirAdresse() {
  try { localStorage.setItem(CLE_EMAIL, adresse()); } catch { /* sans importance */ }
}

/** Le lien reçu n'a pas abouti : même formulaire, autres mots, adresse pré-remplie si ce navigateur la connaît. */
function montrerLienPerime(cas) {
  const { titre, texte } = TEXTES_LIEN[cas];
  $('formulaire-titre').textContent = titre;
  $('formulaire-texte').textContent = texte;
  libelleBouton = 'Recevoir un nouveau lien';
  bouton.textContent = libelleBouton;
  let connue = '';
  try { connue = localStorage.getItem(CLE_EMAIL) ?? ''; } catch { /* sans importance */ }
  if (connue) champ.value = connue;
  champ.removeAttribute('autofocus');
  history.replaceState(null, '', window.location.pathname); // l'erreur ne reste pas dans l'adresse
  montrer('formulaire');
  (connue ? bouton : champ).focus();
}

// --- Lien envoyé -------------------------------------------------------------------
function montrerEnvoye() {
  retenirAdresse();
  $('adresse-envoyee').textContent = adresse();
  $('envoye-msg').textContent = '';
  montrer('envoye');
  $('envoye-titre').focus();
  attendre();
}

/** Le renvoi se débloque au bout d'une minute (à l'horloge : un onglet en arrière-plan ralentit). */
function attendre() {
  const fin = Date.now() + DELAI_RENVOI * 1000;
  clearInterval(minuterie);
  const battre = () => {
    const reste = Math.max(0, Math.ceil((fin - Date.now()) / 1000));
    $('attente').hidden = !reste;
    $('btn-renvoyer').hidden = Boolean(reste);
    $('compte').textContent = `${Math.floor(reste / 60)}:${String(reste % 60).padStart(2, '0')}`;
    if (!reste) clearInterval(minuterie);
  };
  minuterie = setInterval(battre, 1000);
  battre();
}

$('btn-renvoyer').addEventListener('click', async () => {
  const msg = $('envoye-msg');
  $('btn-renvoyer').disabled = true;
  msg.className = 'hz-field-msg';
  msg.textContent = 'Envoi…';
  const { ok, message, desactive } = await demander();
  $('btn-renvoyer').disabled = false;
  if (desactive) { montrer('desactive'); return; }
  msg.textContent = ok ? 'Nouveau lien envoyé.' : message;
  msg.classList.toggle('is-error', !ok);
  if (ok) { $('envoye-titre').focus(); attendre(); } // le bouton qui avait le focus disparaît
});

$('btn-changer').addEventListener('click', () => {
  clearInterval(minuterie);
  montrer('formulaire');
  champ.focus();
  champ.select();
});

// --- Interrupteur « Sombre » -------------------------------------------------------
// Chargé à part : s'il manque, la connexion marche quand même.
import('./charte.js').then(({ interrupteurSombre }) => $('haut').append(interrupteurSombre())).catch(() => {});

// --- Arrivée -----------------------------------------------------------------------
// Lien expiré, déjà servi ou ouvert dans un autre navigateur : un titre, une phrase, l'adresse si elle est
// connue, et une seule action. Jamais le code d'erreur.
const motif = new URLSearchParams(window.location.search).get('motif')
  ?? erreurLien(window.__hashInitial ?? '', window.__requeteInitiale ?? '');
if (motif === 'refus') direErreur(MSG_REFUS);
if (motif === 'desactive') montrer('desactive');
if (motif === 'lien' || motif === 'expire' || motif === 'ailleurs') montrerLienPerime(motif === 'ailleurs' ? 'ailleurs' : 'expire');

// Motif de refus : jamais de retour automatique vers l'accueil, qui renverrait ici.
if (motif !== 'refus' && motif !== 'desactive' && await sessionActive()) window.location.replace('accueil.html');
