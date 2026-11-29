/* Seitenmenü: öffnen/schließen, Wischgesten, Tastatur. Verändert keine Rätsel-Funktionen. */
(function () {
  'use strict';
  var body = document.body, drawer = document.getElementById('rs-drawer'), back = document.getElementById('rs-backdrop');
  var openBtn = document.getElementById('rs-menu-btn'), closeBtn = document.getElementById('rs-menu-close');
  if (!drawer || !openBtn) return;
  function isOpen() { return body.classList.contains('rs-menu-open'); }
  function setOpen(o) {
    body.classList.toggle('rs-menu-open', o);
    openBtn.setAttribute('aria-expanded', o ? 'true' : 'false');
    drawer.setAttribute('aria-hidden', o ? 'false' : 'true');
    drawer.style.transform = ''; back.style.opacity = '';
    if (o) { var sel = drawer.querySelector('.nav-tab[aria-selected="true"]') || closeBtn; try { sel.focus({ preventScroll: true }); } catch (e) {} }
    else if (document.activeElement && drawer.contains(document.activeElement)) { try { openBtn.focus({ preventScroll: true }); } catch (e) {} }
  }
  openBtn.addEventListener('click', function () { setOpen(true); });
  closeBtn.addEventListener('click', function () { setOpen(false); });
  back.addEventListener('click', function () { setOpen(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOpen()) setOpen(false); });
  /* Nach Auswahl einer Rätselart bzw. nach Konto-Klick Menü schließen */
  drawer.addEventListener('click', function (e) { if (e.target.closest('.nav-tab, #btn-account')) setOpen(false); });
  var cur = null; /* Wischen: nur im geöffneten Menü nach links schließen */
  var W = function () { return drawer.offsetWidth || 300; };
  document.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) return; var t = e.touches[0];
    if (isOpen()) cur = { x: t.clientX, y: t.clientY, mode: 'close', lock: false };
    else cur = null; /* Öffnen per Wischen vom Rand ist bewusst aus (kollidiert mit der Zurück-Geste des Browsers) */
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (!cur) return; var t = e.touches[0], dx = t.clientX - cur.x, dy = t.clientY - cur.y;
    if (!cur.lock) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { cur = null; return; }
      if ((cur.mode === 'open' && dx > 10) || (cur.mode === 'close' && dx < -10)) { cur.lock = true; drawer.classList.add('rs-dragging'); } else return;
    }
    var p = cur.mode === 'open' ? Math.min(Math.max(dx / W(), 0), 1) : 1 - Math.min(Math.max(-dx / W(), 0), 1);
    cur.p = p; drawer.style.transform = 'translateX(' + ((p - 1) * 100) + '%)'; back.style.visibility = 'visible'; back.style.opacity = p;
  }, { passive: true });
  document.addEventListener('touchend', function () {
    if (!cur) return; var c = cur; cur = null; if (!c.lock) return;
    drawer.classList.remove('rs-dragging'); back.style.visibility = '';
    setOpen(c.p > 0.4);
  }, { passive: true });
  document.addEventListener('touchcancel', function () { if (cur && cur.lock) { drawer.classList.remove('rs-dragging'); back.style.visibility = ''; setOpen(isOpen()); } cur = null; }, { passive: true });
})();

/* Höhe der festen Kopfzeile als CSS-Variable (--rs-hdr): Platzhalter im Seitenfluss und Position der Kontoleiste */
(function () {
  var root = document.documentElement;
  function set() { var h = document.querySelector('header.site-header'); if (h && h.offsetHeight) root.style.setProperty('--rs-hdr', h.offsetHeight + 'px'); }
  set(); window.addEventListener('resize', set); window.addEventListener('load', set);
  document.addEventListener('DOMContentLoaded', set);
  try { var h0 = document.querySelector('header.site-header'); if (h0 && window.ResizeObserver) new ResizeObserver(set).observe(h0); } catch (e) {}
})();

/* Zoom und Textmarkierung: Einstellung pro Gerät (Konto → Profil & Design), Standard: beides aus.
   Zoom aus: viewport-Angabe + Gesten-Sperre (iOS ignoriert user-scalable=no). Markieren an: Klasse rs-textsel (siehe css/sidebar.css). */
(function () {
  function get(k) { try { return localStorage.getItem('rs_' + k) === '1'; } catch (e) { return false; } }
  function apply() {
    var zoom = get('zoom'), sel = get('textsel'), root = document.documentElement;
    window.__rsZoomOn = zoom;
    root.classList.toggle('rs-zoom', zoom); root.classList.toggle('rs-textsel', sel);
    var m = document.querySelector('meta[name="viewport"]');
    if (m) { var c = m.getAttribute('content') || '', fit = /viewport-fit=cover/.test(c) ? ', viewport-fit=cover' : ''; m.setAttribute('content', 'width=device-width, initial-scale=1.0' + (zoom ? '' : ', maximum-scale=1.0, user-scalable=no') + fit); }
  }
  window.rsViewPrefs = { get: get, apply: apply, set: function (k, on) { try { localStorage.setItem('rs_' + k, on ? '1' : '0'); } catch (e) {} apply(); } };
  apply();
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (ev) { document.addEventListener(ev, function (e) { if (!window.__rsZoomOn) e.preventDefault(); }, { passive: false }); });
  var last = 0;
  document.addEventListener('touchend', function (e) { var n = Date.now(); if (!window.__rsZoomOn && n - last < 300 && !e.target.closest('input,textarea,select')) e.preventDefault(); last = n; }, { passive: false });
})();
