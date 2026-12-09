// Nouvelle version du site (script classique, indépendant du reste : il marche même si un
// module ne se charge pas).
// - Page à peine ouverte et déjà ancienne (copie gardée par le navigateur) : elle se recharge
//   seule, une fois, si le prof n'a encore rien touché.
// - Mise en ligne pendant qu'une page est ouverte : bandeau « Recharger », jamais d'office.
(() => {
  const PERIODE = 3 * 60 * 1000;
  const CLE = 'version:essayee';
  const ici = document.querySelector('meta[name="version"]').content;
  let touche = false;
  let bandeau = null;
  for (const type of ['pointerdown', 'keydown', 'input']) addEventListener(type, () => { touche = true; }, { capture: true, once: true });

  async function recharger(ev) {
    const bouton = ev.target;
    // La page peut refuser (commentaire à garder) ou demander d'attendre ses enregistrements.
    const demande = new CustomEvent('avant-rechargement', { cancelable: true, detail: { attentes: [], relancer: () => recharger(ev) } });
    if (!document.dispatchEvent(demande)) return;
    bouton.disabled = true;
    try {
      await Promise.all(demande.detail.attentes);
      location.reload();
    } catch {
      bandeau.firstChild.textContent = 'Enregistrement impossible, rien n’a été rechargé';
    }
    bouton.disabled = false;
  }

  function montrerBandeau() {
    if (bandeau) return;
    bandeau = document.createElement('div');
    bandeau.className = 'bandeau-version';
    bandeau.setAttribute('role', 'status');
    const texte = document.createElement('span');
    texte.textContent = 'Nouvelle version';
    const bouton = document.createElement('button');
    bouton.type = 'button';
    bouton.textContent = 'Recharger';
    bouton.addEventListener('click', recharger);
    bandeau.append(texte, bouton);
    document.body.append(bandeau);
  }

  async function verifier(ouverture) {
    let enLigne;
    try {
      enLigne = (await (await fetch('version.json', { cache: 'no-store' })).json()).version;
    } catch { return; } // hors ligne : on verra plus tard
    if (!enLigne || enLigne === ici) return;
    let essayee = enLigne; // sans mémoire de session, pas de rechargement d'office
    try {
      essayee = sessionStorage.getItem(CLE);
      sessionStorage.setItem(CLE, enLigne);
    } catch { /* navigation privée */ }
    // Fragment d'URL : lien de connexion en cours de lecture, à ne pas perdre.
    if (ouverture && !touche && !location.hash && essayee !== enLigne) location.reload();
    else montrerBandeau();
  }

  verifier(true);
  let dernier = Date.now();
  const suite = () => {
    if (document.hidden) return;
    dernier = Date.now();
    verifier(false);
  };
  setInterval(suite, PERIODE);
  document.addEventListener('visibilitychange', () => { if (Date.now() - dernier >= PERIODE) suite(); });
})();
