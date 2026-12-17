/* Copyright-Zeile unten auf allen Seiten. Startjahr 2027 (Veröffentlichung am 1.1.2027); ab 2028 automatisch „2027–2028“ usw.
   Sie steht am Ende von .app-shell (vor dem Platz für die untere Leiste), sonst am Ende der Seite. */
(function () {
  function jahr() { var y = new Date().getFullYear(), s = 2027; return y > s ? s + '\u2013' + y : String(s); }
  /* Ein Element, das bei jedem Zustandswechsel (auch ohne Neuladen, z. B. Wechsel in die Einstellungen) an die passende Stelle wandert. */
  var d, busy = false;
  function place() {
    busy = false;
    var body = document.body;
    if (!body) return;
    if (!d) {
      d = document.createElement('div');
      d.id = 'rs-copy';
      d.textContent = '\u00a9 ' + jahr() + ' R\u00e4tslio\u2122 \u00b7 Alle Rechte vorbehalten';
      d.style.cssText = 'text-align:center;font:12px/1.4 system-ui,-apple-system,sans-serif;opacity:.6;padding:28px 12px 4px;color:inherit;clear:both;display:block';
    }
    var konto = body.classList.contains('rs-konto'), host = null, pad;
    if (konto) {
      /* Handy, Menüliste: .acct-pane ist dort ausgeblendet, dann steht die Zeile am Ende der Liste */
      var pane = document.querySelector('.acct-pane'), layout = document.querySelector('.acct-layout'), modal = document.getElementById('acct-modal');
      host = pane && pane.getClientRects().length ? pane : (layout || (modal && modal.parentNode));
      pad = '12px';
    } else {
      if (!body.classList.contains('rs-login')) host = document.querySelector('.app-shell');
      pad = host ? '4px' : 'calc(18px + env(safe-area-inset-bottom,0px))';
    }
    host = host || body;
    if (d.style.paddingBottom !== pad) d.style.paddingBottom = pad;
    if (d.parentNode !== host || (konto && host !== body && d.nextSibling)) host.appendChild(d);
  }
  function plan() { if (!busy) { busy = true; requestAnimationFrame(place); } }
  function start() {
    place();
    new MutationObserver(plan).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-tab'] });
    window.addEventListener('resize', plan);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
