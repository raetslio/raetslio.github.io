/* Offline-Hinweis: setzt die Klasse rs-offline am <html>, solange keine Verbindung besteht.
   Die Leiste (.rs-offline-bar) ersetzt dann die Maskottchen-Karte oben: ganz oben groß mit Pünktchen,
   nach dem Runterscrollen schmal (Klasse rs-ob-compact) ohne Maskottchen, und bleibt dabei sichtbar. */
(function () {
  var root = document.documentElement, compact = false;
  function sync() { root.classList.toggle('rs-offline', navigator.onLine === false); }
  function onScroll() {
    var y = window.pageYOffset || root.scrollTop || 0;
    if (!compact && y > 40) compact = true; else if (compact && y <= 4) compact = false; else return;
    root.classList.toggle('rs-ob-compact', compact);
  }
  /* Anmeldeseite offline: Anmelden, Code senden usw. sperren (auch per Enter-Taste) */
  function blocked(t) {
    if (!root.classList.contains('rs-offline') || !document.body || !document.body.classList.contains('rs-login')) return false;
    var b = t && t.closest ? t.closest('#acct-modal button') : null;
    if (!b) return false;
    return !/RSAUTH\.show\(|toggle/.test(b.getAttribute('onclick') || '');
  }
  document.addEventListener('click', function (e) { if (blocked(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener('submit', function (e) { if (root.classList.contains('rs-offline') && document.body.classList.contains('rs-login')) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  window.addEventListener('online', sync);
  window.addEventListener('offline', sync);
  window.addEventListener('scroll', onScroll, { passive: true });
  sync(); onScroll();
})();
