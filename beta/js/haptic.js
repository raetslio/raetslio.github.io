/* ======================================================================
   Vibration beim Antippen (Einstellung „Vibration“, je Gerät, Standard an)
   iPhone: Safari vibriert nur, wenn ein echter Finger einen iOS-Schalter (<input switch>) betätigt. Deshalb bekommt jedes
   antippbare Element eine unsichtbare Fläche (label mit verstecktem Schalter). Wischen und Scrollen bleiben möglich.
   Android: navigator.vibrate beim Antippen, an denselben Elementen.
   ====================================================================== */
'use strict';
(function () {
  var SEL = 'button, summary, [role="button"], [role="tab"], nav a, a.btn, .sudoku-cell, .ws-cell, .nx-cell, .nw-cell';
  var ios = /iPhone|iPod/.test(navigator.userAgent), vib = !ios && /Android/.test(navigator.userAgent) && !!navigator.vibrate;
  function get() { try { return localStorage.getItem('rs_haptic') !== '0'; } catch (e) { return true; } }
  function add(el) {
    if (el.__hz && el.__hz.parentNode === el) return;
    /* Beschriftete Schalter außerhalb der Einstellungen: Fläche über das label, ein Tipp schaltet wie bisher um */
    var sw = el.tagName === 'LABEL' && !el.closest('#acct-body') && el.querySelector('input[type="checkbox"],input[type="radio"]');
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
  /* Schalter in den Einstellungen als echte iOS-Schalter */
  function native(cb) {
    if (cb.hasAttribute('switch') || cb.closest('.rs-hz')) return;
    cb.setAttribute('switch', '');
    cb.style.cssText += ';-webkit-appearance:auto;appearance:auto;width:auto;height:auto;flex:none;accent-color:var(--primary)';
  }
  /* Der nachgebaute Schalter der Seite (Hintergrund und Knopf aus dem CSS) darf nicht hinter dem iOS-Schalter liegen */
  if (ios) { var css = document.createElement('style'); css.textContent = 'html #acct-body input[type="checkbox"][switch]{background:none!important;border:0!important}html #acct-body input[type="checkbox"][switch]::after{content:none!important}'; document.head.appendChild(css); }
  function scan() {
    if (!ios) return;
    Array.prototype.forEach.call(document.querySelectorAll('#acct-body input[type="checkbox"]'), native);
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
    new MutationObserver(function () { if (due) return; due = true; requestAnimationFrame(function () { due = false; scan(); }); }).observe(document.body, { childList: true, subtree: true });
    scan();
  } else if (vib) {
    document.addEventListener('click', function (e) {
      if (!e.isTrusted || !get() || !e.target.closest) return;
      if (e.target.closest(SEL + ', input[type="checkbox"], input[type="radio"]')) navigator.vibrate(10);
    }, true);
  }
})();
