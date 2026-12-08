// Écran Connexion : une adresse, puis « Regarde tes mails ».
import { demanderLien, sessionActive, MSG_REFUS } from './auth.js';

const DELAI_RENVOI = 60; // secondes : le délai imposé par Supabase entre deux mails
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
  if (!a) return 'Saisis ton email.';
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
  bouton.textContent = 'Recevoir le lien';
  if (desactive) montrer('desactive');
  else if (ok) montrerEnvoye();
  else direErreur(message);
});

async function demander() {
  try {
    return await demanderLien(adresse());
  } catch {
    return { ok: false, message: 'Pas de réponse du serveur. Vérifie ta connexion, puis réessaie.' };
  }
}

// --- Lien envoyé -------------------------------------------------------------------
function montrerEnvoye() {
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
import('./charte.js').then(({ interrupteur }) => {
  const { theme } = window; // js/theme.js
  const sombre = interrupteur({ libelle: 'Sombre', allume: theme.estSombre(), surChangement: theme.choisir });
  document.addEventListener('theme', () => sombre.definir(theme.estSombre()));
  $('haut').append(sombre.element);
}).catch(() => {});

// --- Arrivée -----------------------------------------------------------------------
const motif = new URLSearchParams(window.location.search).get('motif');
if (motif === 'refus') direErreur(MSG_REFUS);
if (motif === 'lien') direErreur('Ce lien a expiré ou a déjà servi. Demande un nouveau lien.');
if (motif === 'desactive') montrer('desactive');

// Motif de refus : jamais de retour automatique vers Promo, qui renverrait ici.
if (motif !== 'refus' && motif !== 'desactive' && await sessionActive()) window.location.replace('promo.html');
