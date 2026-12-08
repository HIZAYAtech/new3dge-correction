// Thème clair ou sombre (script classique, chargé avant les styles : la page ne clignote pas).
// Sans choix, l'outil suit l'ordinateur. Le choix est retenu par ce navigateur, pour tous les
// écrans ; revenir au thème de l'ordinateur, c'est le suivre à nouveau.
(() => {
  const CLE = 'theme';
  const ordinateur = matchMedia('(prefers-color-scheme: dark)');
  const suivi = () => (ordinateur.matches ? 'dark' : 'light');
  let choix = null;

  function lire() {
    try {
      const lu = localStorage.getItem(CLE);
      choix = ['light', 'dark'].includes(lu) ? lu : null;
    } catch { /* navigation privée : le choix dure le temps de la page */ }
    appliquer();
  }
  function appliquer() {
    document.documentElement.dataset.theme = choix ?? suivi();
    document.dispatchEvent(new Event('theme'));
  }

  window.theme = {
    estSombre: () => document.documentElement.dataset.theme === 'dark',
    choisir(sombre) {
      choix = sombre ? 'dark' : 'light';
      if (choix === suivi()) choix = null;
      try {
        if (choix) localStorage.setItem(CLE, choix); else localStorage.removeItem(CLE);
      } catch { /* voir lire() */ }
      appliquer();
    },
  };
  lire();
  ordinateur.addEventListener('change', appliquer);
  addEventListener('storage', (ev) => { if (ev.key === CLE || ev.key === null) lire(); }); // autre onglet
  addEventListener('pageshow', (ev) => { if (ev.persisted) lire(); }); // bouton Précédent du navigateur
})();
