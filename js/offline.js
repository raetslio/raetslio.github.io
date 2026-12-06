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
  /* Offline gesperrt: Abmelden und Support überall, auf der Anmeldeseite zusätzlich alle Anmelde-Knöpfe (auch per Enter-Taste) */
  var LOCK = '.btn-logout,#rs-dw-logout,#rs-am-logout,#rs-am-support,#tab-support,#acct-support button,#view-support button,#view-support input[type=submit]';
  function blocked(t) {
    if (!root.classList.contains('rs-offline') || !document.body || !t || !t.closest) return false;
    var el = t.closest('button,a,[onclick],input[type=submit]');
    if (!el) return false;
    var oc = el.getAttribute('onclick') || '', href = el.getAttribute('href') || '';
    if (el.matches(LOCK) || /RSAUTH\.logout|switchMode\('support'\)/.test(oc) || /\/support\//.test(href)) return true;
    if (document.body.classList.contains('rs-login') && el.closest('#acct-modal') && el.tagName === 'BUTTON') return !/RSAUTH\.show\(|toggle/.test(oc);
    return false;
  }
  document.addEventListener('click', function (e) { if (blocked(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener('submit', function (e) {
    if (!root.classList.contains('rs-offline') || !document.body) return;
    if (document.body.classList.contains('rs-login') || (e.target.closest && e.target.closest('#view-support'))) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  window.addEventListener('online', sync);
  window.addEventListener('offline', sync);
  window.addEventListener('scroll', onScroll, { passive: true });
  sync(); onScroll();
})();
