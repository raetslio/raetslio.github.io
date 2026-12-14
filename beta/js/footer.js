/* Copyright-Zeile unten auf allen Seiten. Startjahr 2027 (Veröffentlichung am 1.1.2027); ab 2028 automatisch „2027–2028“ usw. */
(function () {
  function add() {
    if (document.getElementById('rs-copy') || !document.body) return;
    var y = new Date().getFullYear(), start = 2027;
    var jahr = y > start ? start + '\u2013' + y : String(start);
    var d = document.createElement('div');
    d.id = 'rs-copy';
    d.textContent = '\u00a9 ' + jahr + ' R\u00e4tslio\u2122 \u00b7 Alle Rechte vorbehalten';
    d.style.cssText = 'text-align:center;font:12px/1.4 system-ui,-apple-system,sans-serif;opacity:.6;padding:18px 12px calc(18px + env(safe-area-inset-bottom,0px));color:inherit;clear:both';
    document.body.appendChild(d);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
})();
