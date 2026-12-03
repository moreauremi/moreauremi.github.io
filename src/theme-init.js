// Thème du visiteur, posé avant le premier affichage (pas de flash du mauvais
// thème). Chargé sans defer ni async dans <head> : il bloque le rendu le temps
// de quelques lignes. Fichier externe plutôt que script en ligne, pour que la
// CSP garde script-src 'self' sans 'unsafe-inline'.
// La classe « js » active les animations d'apparition (styles.css).
(function () {
  var d = document.documentElement;
  d.classList.add('js');
  try {
    var t = localStorage.getItem('theme');
    if (t === 'light' || t === 'dark') {
      d.dataset.theme = t;
      return;
    }
  } catch (e) {
    // Stockage refusé (navigation privée, cookies bloqués) : réglage du système
  }
  // Sans choix mémorisé : le réglage clair/sombre de l'appareil l'emporte sur
  // le thème par défaut de la page
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) d.dataset.theme = 'light';
})();
