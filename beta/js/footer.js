/* Copyright-Zeile unten auf allen Seiten. Startjahr 2027 (Veröffentlichung am 1.1.2027); ab 2028 automatisch „2027–2028“ usw.
   Sie steht am Ende von .app-shell (vor dem Platz für die untere Leiste), sonst am Ende der Seite. */
(function () {
  function jahr() { var y = new Date().getFullYear(), s = 2027; return y > s ? s + '\u2013' + y : String(s); }
  function add(fallback) {
    if (document.getElementById('rs-copy') || !document.body) return true;
    var konto = document.body.classList.contains('rs-konto'), modal = document.getElementById('acct-modal');
    var host = (konto || document.body.classList.contains('rs-login')) ? null : document.querySelector('.app-shell');
    if (konto && !modal && !fallback) return false;
    if (!konto && !host && !fallback && !document.body.classList.contains('rs-login')) return false;
    var d = document.createElement('div');
    d.id = 'rs-copy';
    d.textContent = '\u00a9 ' + jahr() + ' R\u00e4tslio\u2122 \u00b7 Alle Rechte vorbehalten';
    d.style.cssText = 'text-align:center;font:12px/1.4 system-ui,-apple-system,sans-serif;opacity:.6;padding:28px 12px 4px;color:inherit;clear:both;display:block';
    if (!host) d.style.paddingBottom = 'calc(18px + env(safe-area-inset-bottom,0px))';
    if (konto) { d.style.paddingBottom = '12px'; keepKonto(d); }
    else (host || document.body).appendChild(d);
    return true;
  }
  /* Einstellungen: Der Inhalt scrollt im Bereich .acct-pane (wird beim Umschalten neu gezeichnet), die Zeile bleibt an dessen Ende. */
  function keepKonto(d) {
    var busy = false;
    function fix() {
      busy = false;
      var pane = document.querySelector('.acct-pane') || document.querySelector('.acct-layout');
      var modal = document.getElementById('acct-modal');
      var layout = document.querySelector('.acct-layout');
      /* Handy, Menüliste: Der Bereich .acct-pane ist dort ausgeblendet (display:none), also steht die Zeile am Ende der Liste */
      var shown = pane && pane.getClientRects().length > 0;
      var target = shown ? pane : (layout || pane || (modal && modal.parentNode));
      if (!target) return;
      if (d.parentNode !== target || d.nextSibling) {
        if (target === (modal && modal.parentNode) && target !== pane && target !== layout) target.insertBefore(d, modal.nextSibling); else target.appendChild(d);
      }
    }
    function plan() { if (!busy) { busy = true; requestAnimationFrame(fix); } }
    fix();
    new MutationObserver(plan).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-tab'] });
    window.addEventListener('resize', plan);
  }
  function start() {
    if (add(false)) return;
    var mo = new MutationObserver(function () { if (add(false)) mo.disconnect(); });
    mo.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(function () { mo.disconnect(); add(true); }, 3000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
