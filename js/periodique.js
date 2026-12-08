/** Lance `fn` toutes les `ms` tant que l'onglet est visible, et à son retour s'il a pris du retard. */
export function toutesLes(ms, fn) {
  let dernier = Date.now();
  const lancer = () => {
    if (document.hidden) return;
    dernier = Date.now();
    fn();
  };
  setInterval(lancer, ms);
  document.addEventListener('visibilitychange', () => { if (Date.now() - dernier >= ms) lancer(); });
}
