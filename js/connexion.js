// Écran Connexion : une adresse, puis un code à 6 chiffres reçu par mail. Aucun lien dans le mail.
import { demanderCode, verifierCode, sessionActive, MSG_REFUS } from './auth.js';
import { lireArrivee, chiffresDuCode } from './lien-connexion.js';

const DELAI_RENVOI = 30; // secondes avant « Renvoyer le code » (auth.email.max_frequency côté Supabase)
const VALIDITE = 60 * 60 * 1000; // un code vaut 1 heure (auth.email.otp_expiry)
const CLE_EMAIL = 'connexion:email'; // adresse de la dernière connexion réussie sur cet appareil
const CLE_ATTENTE = 'connexion:attente'; // code demandé dans cet onglet : { email, envoye } (le téléphone peut recharger la page au retour du mail)
const $ = (id) => document.getElementById(id);
const champ = $('email');
const bouton = $('btn-envoyer');
const saisie = $('saisie-code');
const cases = [...document.querySelectorAll('.case')];
let aCorriger = false; // une première erreur a été montrée : le message suit la saisie
let minuterie = null;
let emailEnvoye = '';
let essai = ''; // code en cours de vérification : jamais deux fois le même en même temps

const adresse = () => champ.value.trim().toLowerCase();
const lire = (cle, stockage = localStorage) => { try { return stockage.getItem(cle); } catch { return null; } };
const ecrire = (cle, valeur, stockage = localStorage) => {
  try { if (valeur == null) stockage.removeItem(cle); else stockage.setItem(cle, valeur); } catch { /* sans importance */ }
};

/** Seul écran visible : 'formulaire', 'code' ou 'desactive' (alors rien d'autre dans la page). */
function montrer(ecran) {
  for (const id of ['formulaire', 'code', 'desactive']) $(id).hidden = id !== ecran;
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

async function demander(email) {
  try {
    return await demanderCode(email);
  } catch {
    return { ok: false, message: 'Pas de réponse du serveur. Vérifiez votre connexion, puis réessayez.' };
  }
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
  const { ok, message, desactive } = await demander(adresse());
  bouton.disabled = false;
  bouton.textContent = 'Recevoir mon code';
  if (desactive) montrer('desactive');
  else if (ok) montrerCode(adresse(), Date.now());
  else direErreur(message);
});

// --- Code --------------------------------------------------------------------------
function montrerCode(email, envoye) {
  emailEnvoye = email;
  ecrire(CLE_ATTENTE, JSON.stringify({ email, envoye }), sessionStorage);
  $('adresse-envoyee').textContent = email;
  direCode('');
  remplir('');
  montrer('code');
  saisie.focus();
  attendre(envoye);
}

/** Message sous les cases : une erreur, ou un simple état (« Connexion… », « Nouveau code envoyé. »). */
function direCode(texte, erreur = false) {
  const msg = $('code-msg');
  msg.textContent = texte;
  msg.classList.toggle('is-error', erreur);
  if (erreur) saisie.setAttribute('aria-invalid', 'true'); else saisie.removeAttribute('aria-invalid');
}

/** Les cases montrent les chiffres du champ ; la case courante porte le curseur. */
function remplir(valeur) {
  if (saisie.value !== valeur) saisie.value = valeur;
  cases.forEach((c, i) => {
    c.textContent = valeur[i] ?? '';
    c.classList.toggle('is-courante', i === Math.min(valeur.length, cases.length - 1));
  });
  auBout();
}

/** Le curseur reste après le dernier chiffre : on efface depuis la fin, comme dans les cases. */
function auBout() {
  const n = saisie.value.length;
  try { if (saisie.selectionStart !== n || saisie.selectionEnd !== n) saisie.setSelectionRange(n, n); } catch { /* sans importance */ }
}

function prendre(texte) {
  if (saisie.readOnly) return;
  const code = chiffresDuCode(texte);
  remplir(code);
  if (code.length < 6) { if (code) direCode(''); return; }
  verifier(code);
}

saisie.addEventListener('input', () => prendre(saisie.value));
// Collage : tout le texte, même « Code : 123 456 » (le champ seul n'en garderait que le début).
saisie.addEventListener('paste', (ev) => {
  const texte = ev.clipboardData?.getData('text');
  if (texte == null) return;
  ev.preventDefault();
  prendre(texte);
});
for (const type of ['focus', 'click', 'select', 'keyup']) saisie.addEventListener(type, auBout);

async function verifier(code) {
  if (essai === code) return;
  essai = code;
  saisie.readOnly = true; // pas disabled : le clavier du téléphone resterait fermé ensuite
  $('cases').classList.add('is-occupe');
  direCode('Connexion…');
  let reponse;
  try {
    reponse = await verifierCode(emailEnvoye, code);
  } catch {
    reponse = { ok: false, message: 'Pas de réponse du serveur. Vérifiez votre connexion, puis réessayez.' };
  }
  if (reponse.ok) {
    ecrire(CLE_EMAIL, emailEnvoye);
    ecrire(CLE_ATTENTE, null, sessionStorage);
    window.location.replace('accueil.html');
    return;
  }
  essai = '';
  saisie.readOnly = false;
  $('cases').classList.remove('is-occupe');
  remplir('');
  direCode(reponse.message, true);
  saisie.focus();
}

/** « Renvoyer le code » se débloque au bout de 30 s (à l'horloge : un onglet en arrière-plan ralentit). */
function attendre(depuis) {
  const fin = depuis + DELAI_RENVOI * 1000;
  clearInterval(minuterie);
  const battre = () => {
    const reste = Math.max(0, Math.ceil((fin - Date.now()) / 1000));
    $('attente').hidden = !reste;
    $('btn-renvoyer').hidden = Boolean(reste);
    $('compte').textContent = `0:${String(reste).padStart(2, '0')}`;
    if (!reste) clearInterval(minuterie);
  };
  minuterie = setInterval(battre, 1000);
  battre();
}

$('btn-renvoyer').addEventListener('click', async () => {
  $('btn-renvoyer').disabled = true;
  direCode('Envoi…');
  const { ok, message, desactive } = await demander(emailEnvoye);
  $('btn-renvoyer').disabled = false;
  if (desactive) { montrer('desactive'); return; }
  if (!ok) { direCode(message, true); return; }
  const maintenant = Date.now();
  ecrire(CLE_ATTENTE, JSON.stringify({ email: emailEnvoye, envoye: maintenant }), sessionStorage);
  remplir('');
  direCode('Nouveau code envoyé.');
  saisie.focus(); // le bouton qui avait le focus disparaît
  attendre(maintenant);
});

$('btn-changer').addEventListener('click', () => {
  clearInterval(minuterie);
  ecrire(CLE_ATTENTE, null, sessionStorage);
  champ.value = emailEnvoye;
  montrer('formulaire');
  champ.focus();
  champ.select();
});

// --- Interrupteur « Sombre » -------------------------------------------------------
// Chargé à part : s'il manque, la connexion marche quand même.
import('./charte.js').then(({ interrupteurSombre }) => $('haut').append(interrupteurSombre())).catch(() => {});

// --- Arrivée -----------------------------------------------------------------------
// ?email= (invitation) pré-remplit ; sinon l'adresse de la dernière connexion sur cet appareil.
// Les anciens liens magiques arrivent ici avec #error=… ou ?code=… : la page habituelle, jamais une erreur.
const { email: emailInvite, motif } = lireArrivee(window.__requeteInitiale ?? window.location.search);
const connue = emailInvite || lire(CLE_EMAIL) || '';
if (connue) champ.value = connue;
if (motif === 'refus') direErreur(MSG_REFUS);
if (motif === 'desactive') montrer('desactive');

let attente = null;
try { attente = JSON.parse(lire(CLE_ATTENTE, sessionStorage) ?? 'null'); } catch { /* sans importance */ }
if (!motif && attente?.email && Date.now() - attente.envoye < VALIDITE && (!emailInvite || emailInvite === attente.email)) {
  montrerCode(attente.email, attente.envoye); // retour du mail : la page a pu être rechargée
} else if (!motif || motif === 'refus') {
  if (connue) { champ.removeAttribute('autofocus'); bouton.focus(); } else champ.focus();
}

// Motif de refus : jamais de retour automatique vers l'accueil, qui renverrait ici.
if (motif !== 'refus' && motif !== 'desactive' && await sessionActive()) window.location.replace('accueil.html');
else if (window.location.search || window.location.hash) history.replaceState(null, '', window.location.pathname); // ni erreur ni adresse dans la barre
