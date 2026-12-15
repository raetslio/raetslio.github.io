/* Offline-Hinweis: setzt die Klasse rs-offline am <html>, solange keine Verbindung besteht.
   Oben erscheint die schmale Leiste (.rs-offline-bar); das Pünktchen bleibt unverändert. */
(function () {
  var root = document.documentElement, compact = false;
  var LOCKSEL = '.btn-logout,#rs-dw-logout,#rs-am-logout,#rs-am-support,#tab-support,#tab-loesen,.st-tile[data-key="loesen"],.rs-am-item[data-page="loesen"],#btn-open-print,#print-modal .export-grid button,#view-loesen button,#view-loesen input,#acct-support button,#view-support button,a[href="/beta/support/"],[onclick*="switchMode(\'support\')"]';
  /* Gesperrte Elemente zusätzlich markieren (Stil sicher, auch wenn andere Regeln die Deckkraft setzen) */
  function mark() {
    var off = navigator.onLine === false, list = document.querySelectorAll(LOCKSEL);
    for (var i = 0; i < list.length; i++) {
      if (off) { list[i].setAttribute('data-rs-lock', ''); list[i].setAttribute('aria-disabled', 'true'); list[i].style.setProperty('opacity', '.4', 'important'); list[i].style.setProperty('filter', 'grayscale(1)', 'important'); }
      else { list[i].removeAttribute('data-rs-lock'); list[i].removeAttribute('aria-disabled'); list[i].style.removeProperty('opacity'); list[i].style.removeProperty('filter'); }
    }
  }
  function sync() { root.classList.toggle('rs-offline', navigator.onLine === false); mark(); }
  function onScroll() {
    var y = window.pageYOffset || root.scrollTop || 0;
    if (!compact && y > 40) compact = true; else if (compact && y <= 4) compact = false; else return;
    root.classList.toggle('rs-ob-compact', compact);
  }
  /* Offline gesperrt: Abmelden und Support überall, auf der Anmeldeseite zusätzlich alle Anmelde-Knöpfe (auch per Enter-Taste) */
  var LOCK = '.btn-logout,#rs-dw-logout,#rs-am-logout,#rs-am-support,#tab-support,#tab-loesen,.st-tile[data-key="loesen"],.rs-am-item[data-page="loesen"],#btn-open-print,#print-modal .export-grid button,#view-loesen button,#view-loesen input,#acct-support button,#view-support button,#view-support input[type=submit]';
  function blocked(t) {
    if (!root.classList.contains('rs-offline') || !document.body || !t || !t.closest) return false;
    var el = t.closest('button,a,[onclick],input[type=submit]');
    if (!el) return false;
    var oc = el.getAttribute('onclick') || '', href = el.getAttribute('href') || '';
    if (el.matches(LOCK) || /RSAUTH\.logout|switchMode\('(support|loesen)'\)|openPrintModal/.test(oc) || /\/support\//.test(href)) return true;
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
  try { var t = 0; new MutationObserver(function () { if (navigator.onLine === false && !t) t = setTimeout(function () { t = 0; mark(); }, 200); }).observe(document.documentElement, { childList: true, subtree: true }); } catch (e) {}
  sync(); onScroll();
})();
