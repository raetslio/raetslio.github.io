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

/* Auge bei jedem Passwortfeld (auch bei später eingefügten): anzeigen bzw. verbergen; durchgestrichen, solange das Passwort sichtbar ist. Liegt hier, weil footer.js auf allen Seiten geladen wird. */
(function () {
  var SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0"/>';
  function paint(b, sichtbar) {
    var t = sichtbar ? 'Passwort verbergen' : 'Passwort anzeigen';
    b.innerHTML = SVG + (sichtbar ? '<path d="M4 4l16 16"/>' : '') + '</svg>';
    b.setAttribute('aria-label', t); b.title = t; b.setAttribute('aria-pressed', String(sichtbar));
  }
  function add(inp) {
    if (inp.getAttribute('data-rs-eye')) return;
    inp.setAttribute('data-rs-eye', '1');
    var box = document.createElement('div'), b = document.createElement('button');
    box.style.cssText = 'position:relative;width:100%';
    inp.parentNode.insertBefore(box, inp); box.appendChild(inp);
    inp.style.width = '100%'; inp.style.paddingRight = '48px'; inp.style.boxSizing = 'border-box';
    b.type = 'button'; b.className = 'rs-pw-eye';
    b.style.cssText = 'position:absolute;right:4px;top:50%;transform:translateY(-50%);width:40px;height:40px;display:flex;align-items:center;justify-content:center;padding:0;margin:0;border:0;background:transparent;color:inherit;cursor:pointer';
    paint(b, false);
    b.addEventListener('click', function () { var zeigen = inp.type === 'password'; inp.type = zeigen ? 'text' : 'password'; paint(b, zeigen); });
    box.appendChild(b);
  }
  function scan() { Array.prototype.forEach.call(document.querySelectorAll('input[type="password"]:not([data-rs-eye])'), add); }
  function start() { scan(); new MutationObserver(scan).observe(document.body, { childList: true, subtree: true }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
