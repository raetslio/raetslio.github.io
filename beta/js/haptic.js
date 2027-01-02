/* ======================================================================
   Vibration beim Antippen (Einstellung „Vibration“, je Gerät, Standard an)
   iPhone: Safari vibriert nur, wenn ein echter Finger einen iOS-Schalter (<input switch>) betätigt. Deshalb bekommt jedes
   ausgewählte Element eine unsichtbare Fläche (label mit verstecktem Schalter). Wischen und Scrollen bleiben möglich.
   Android: navigator.vibrate beim Antippen, an denselben Elementen.
   ====================================================================== */
'use strict';
(function () {
  /* Nur diese Stellen (dazu die beschrifteten Schalter): Leiste unten samt Mehr-Menü, Seitenmenü, Knöpfe unter den Rätseln,
     Leiste oben, Auswahlleisten und Knöpfe in den Rätsel-Einstellungen. Spielfelder nicht. */
  var SEL = '#rs-appnav button, #rs-appnav a, .rs-appmore button, .rs-appmore a, #rs-menu-btn, #rs-backdrop, #rs-drawer button, #rs-drawer a, '
    + '.board-actions button, .rs-act2 button, .rs-actionbar button, .keypad-wrap button, .dpad button, #esc-root button.btn, '
    + '.header-controls button, .header-controls a, '
    + '.segmented button, .hilfe-tabs [role="tab"], [data-theme-set], [data-theme-opt], .btn-sm[aria-pressed], '
    + '.rs-settings button, .rs-settings a.btn';
  /* … außer wenn ein Tipp nichts Wichtiges bewirkt: vorgegebene Felder, gesperrte oder schon gewählte Elemente, Info, Schließen, Abbrechen.
     Das Suchsel-Gitter bleibt ohne Fläche (dort ging sonst das Markieren nicht). */
  function idle(el) {
    return el.matches('.given, .ws-cell, .sc-info, .sc-info-x, :disabled, [aria-disabled="true"], .sudoku-cell.selected, [aria-selected="true"], [aria-current]:not([aria-current="false"]):not([aria-expanded]), [aria-label="Schließen"]')
      /* Auswahlgruppen (nur eins wählbar); echte Umschalter mit aria-pressed vibrieren weiter */
      || (el.getAttribute('aria-pressed') === 'true' && el.matches('.chip-btn, .seg-btn, .btn-sm, .acct-swatch, .bk-swatch, [data-theme-set], [data-theme-opt], [data-v], [data-k]'))
      || (el.tagName === 'LABEL' && !!el.querySelector('input:disabled, input[type="radio"]:checked')) || /^\s*(×|Abbrechen|Schließen)\s*$/.test(el.textContent);
  }
  var ios = /iPhone|iPod/.test(navigator.userAgent), vib = !ios && /Android/.test(navigator.userAgent) && !!navigator.vibrate;
  function get() { try { return localStorage.getItem('rs_haptic') !== '0'; } catch (e) { return true; } }
  function add(el) {
    if (idle(el)) { var was = el.querySelector(':scope > .rs-hz'); if (was) was.remove(); return; }
    if (el.__hz && el.__hz.parentNode === el) return;
    /* Beschriftete Schalter: Fläche über das label, ein Tipp schaltet wie bisher um */
    var sw = el.tagName === 'LABEL' && el.querySelector('input[type="checkbox"],input[type="radio"]');
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) || (!sw && el.querySelector('input,select,textarea')) || el.namespaceURI !== 'http://www.w3.org/1999/xhtml') return;
    var old = el.querySelector(':scope > .rs-hz'); if (old) old.remove(); /* aus wiederhergestelltem innerHTML */
    var l = document.createElement('label'), s = document.createElement('input');
    l.className = 'rs-hz'; l.setAttribute('aria-hidden', 'true');
    l.style.cssText = 'position:absolute;inset:0;margin:0;padding:0;-webkit-tap-highlight-color:transparent';
    s.type = 'checkbox'; s.setAttribute('switch', ''); s.tabIndex = -1; s.style.display = 'none';
    l.appendChild(s);
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.appendChild(l); el.__hz = l;
  }
  function scan() {
    if (!ios) return;
    if (!get()) { Array.prototype.forEach.call(document.querySelectorAll('.rs-hz'), function (l) { l.remove(); }); return; }
    Array.prototype.forEach.call(document.querySelectorAll(SEL), add);
    Array.prototype.forEach.call(document.querySelectorAll('label:not(.rs-hz)'), function (l) { if (l.querySelector('input[type="checkbox"],input[type="radio"]')) add(l); });
  }
  window.rsHaptic = {
    supported: function () { return ios || vib; },
    get: get,
    set: function (on) { try { localStorage.setItem('rs_haptic', on ? '1' : '0'); } catch (e) {} scan(); }
  };
  if (ios) {
    /* Der Tipp auf die Fläche gilt dem Element darunter; der versteckte Schalter soll sonst nichts auslösen */
    ['click', 'input', 'change'].forEach(function (n) {
      window.addEventListener(n, function (e) {
        var t = e.target, l = t && t.closest && t.closest('.rs-hz'); if (!l) return;
        e.stopImmediatePropagation();
        if (n !== 'click' || t !== l) return;
        window.__rsHz = e.isTrusted; try { l.parentNode.click(); } finally { window.__rsHz = false; }
      }, true);
    });
    var due = false;
    new MutationObserver(function () { if (due) return; due = true; requestAnimationFrame(function () { due = false; scan(); }); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'disabled', 'aria-pressed', 'aria-selected', 'aria-current', 'aria-disabled'] });
    scan();
  } else if (vib) {
    document.addEventListener('click', function (e) {
      if (!e.isTrusted || !get() || !e.target.closest) return;
      var el = e.target.closest(SEL + ', input[type="checkbox"], input[type="radio"]');
      if (el && (el.tagName === 'INPUT' || !idle(el))) navigator.vibrate(10);
    }, true);
  }
})();
