/* Seitenmenü: öffnen/schließen, Wischgesten, Tastatur. Verändert keine Rätsel-Funktionen. */
(function () {
  'use strict';
  var body = document.body, drawer = document.getElementById('rs-drawer'), back = document.getElementById('rs-backdrop');
  var openBtn = document.getElementById('rs-menu-btn'), closeBtn = document.getElementById('rs-menu-close');
  if (!drawer || !openBtn) return;
  /* Breite Fenster: Menü steht dauerhaft links (siehe css/redesign.css) und muss dann für Screenreader sichtbar sein */
  var wideMq = window.matchMedia ? window.matchMedia('(min-width: 99999px)') : null;
  function wide() { return !!(wideMq && wideMq.matches && !document.body.classList.contains('rs-login') && !document.documentElement.classList.contains('rs-anon-support')); }
  function isOpen() { return body.classList.contains('rs-menu-open'); }
  function setOpen(o) {
    body.classList.toggle('rs-menu-open', o);
    openBtn.setAttribute('aria-expanded', o ? 'true' : 'false');
    drawer.setAttribute('aria-hidden', (o || wide()) ? 'false' : 'true');
    drawer.style.transform = ''; back.style.opacity = ''; back.style.transition = '';
    if (o) { var sel = drawer.querySelector('.nav-tab[aria-selected="true"]') || closeBtn; try { sel.focus({ preventScroll: true }); } catch (e) {} }
    else if (document.activeElement && drawer.contains(document.activeElement)) { try { openBtn.focus({ preventScroll: true }); } catch (e) {} }
  }
  if (wideMq) { var syncWide = function () { drawer.setAttribute('aria-hidden', (isOpen() || wide()) ? 'false' : 'true'); }; syncWide(); if (wideMq.addEventListener) wideMq.addEventListener('change', syncWide); }
  openBtn.addEventListener('click', function () { setOpen(true); });
  closeBtn.addEventListener('click', function () { setOpen(false); });
  back.addEventListener('click', function () { setOpen(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOpen()) setOpen(false); });
  /* Nach Auswahl einer Rätselart bzw. nach Konto-Klick Menü schließen */
  drawer.addEventListener('click', function (e) { if (e.target.closest('.nav-tab, #btn-account')) setOpen(false); });
  var noClickUntil = 0;
  /* Nach einer Wischgeste kein versehentliches Antippen eines Menüeintrags */
  drawer.addEventListener('click', function (e) { if (Date.now() < noClickUntil) { e.stopPropagation(); e.preventDefault(); } }, true);
  var cur = null; /* Wischen: nur im geöffneten Menü nach links schließen */
  var W = function () { return drawer.offsetWidth || 300; };
  /* Nicht öffnen, wenn die Geste auf Eingabefeldern oder waagerecht scrollbaren Flächen beginnt */
  function blocked(el) {
    if (el && el.closest && el.closest('.board-viewport,.board-center-wrap,.keypad-wrap,.board-actions,button,a,label,canvas,svg,[role="grid"],[role="button"],[onclick],[draggable="true"]')) return true;
    for (var n = el; n && n.nodeType === 1 && n !== document.body; n = n.parentNode) {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName) || n.isContentEditable) return true;
      var ox = getComputedStyle(n).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && n.scrollWidth > n.clientWidth + 2) return true;
    }
    return false;
  }
  document.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) return; var t = e.touches[0];
    /* Randzonen frei lassen: links = Browser-Zurück, rechts = Browser-Vor (sonst laufen zwei Animationen gleichzeitig) */
    var EDGE = 28, x0 = t.clientX, vw = window.innerWidth || document.documentElement.clientWidth;
    if (isOpen()) cur = (x0 > vw - EDGE) ? null : { x: t.clientX, y: t.clientY, mode: 'close', lock: false };
    if (cur) { cur.t0 = Date.now(); cur.dx = 0; }
    else cur = null; /* Öffnen per Wischen ist abgeschaltet (störte); das offene Menü lässt sich weiter per Wischen nach links schließen */
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (window.__rsSel) { cur = null; return; }
    if (!cur) return; var t = e.touches[0], dx = t.clientX - cur.x, dy = t.clientY - cur.y;
    if (!cur.lock) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { cur = null; return; }
      if ((cur.mode === 'open' && dx > 10) || (cur.mode === 'close' && dx < -10)) { cur.lock = true; drawer.classList.add('rs-dragging'); } else return;
    }
    var p = cur.mode === 'open' ? Math.min(Math.max(dx / W(), 0), 1) : 1 - Math.min(Math.max(-dx / W(), 0), 1);
    cur.dx = dx; cur.p = p; back.style.transition = 'none'; drawer.style.transform = 'translateX(' + ((p - 1) * 100) + '%)'; back.style.visibility = 'visible'; back.style.opacity = p;
  }, { passive: true });
  document.addEventListener('touchend', function () {
    if (!cur) return; var c = cur; cur = null; if (window.__rsSel || !c.lock) return;
    drawer.classList.remove('rs-dragging'); back.style.visibility = '';
    var v = Math.abs(c.dx) / Math.max(Date.now() - c.t0, 1), flick = v > 0.3 && Math.abs(c.dx) > 25;
    noClickUntil = Date.now() + 400;
    setOpen(flick ? c.dx > 0 : (c.mode === 'open' ? c.p > 0.25 : c.p >= 0.75));
  }, { passive: true });
  document.addEventListener('touchcancel', function () { if (window.__rsSel) { cur = null; return; } if (cur && cur.lock) { drawer.classList.remove('rs-dragging'); back.style.visibility = ''; setOpen(isOpen()); } cur = null; }, { passive: true });
})();

/* Beta-Seite: Klasse rs-beta, damit feste Elemente unter der BETA-Leiste beginnen (css/polish.css). Erste Pfadstück prüfen, kein Pfad-Muster (Beta-Umschreibung). */
try { if (location.pathname.split('/')[1] === 'beta') document.documentElement.classList.add('rs-beta'); } catch (e) {}

/* Tastatur offen: iOS schiebt feste Leisten am unteren Rand mit hoch. Solange ein Eingabefeld Fokus hat, ist die untere Leiste ausgeblendet (Klasse rs-kb, css/polish.css). */
(function () {
  var root = document.documentElement, tm = 0;
  function typing(el) {
    if (!el || !el.tagName) return false;
    if (el.isContentEditable || el.tagName === 'TEXTAREA') return true;
    if (el.tagName !== 'INPUT') return false;
    return !/^(checkbox|radio|button|submit|reset|range|color|file|image|hidden)$/i.test(el.type || 'text');
  }
  document.addEventListener('focusin', function (e) { clearTimeout(tm); if (typing(e.target)) root.classList.add('rs-kb'); }, true);
  document.addEventListener('focusout', function () { clearTimeout(tm); tm = setTimeout(function () { if (!typing(document.activeElement)) root.classList.remove('rs-kb'); }, 120); }, true);
})();

/* Logo lange halten (Kopfzeile, Anmeldeseite, überall wo das Rätslio-Logo steht): zeigt Symbol und Versionsnummer. Stile: css/polish.css (#rs-ver). */
(function () {
  var SEL = '.headline, .brand-mark, .rs-login-logo', tm = 0, sx = 0, sy = 0, hit = null, swallow = 0, box = null;
  function logoOf(t) { var h = t && t.closest ? t.closest(SEL) : null; return h && (h.closest('.headline') || h); }
  function show(h) {
    var mark = h.querySelector('.brand-mark') || (h.classList.contains('brand-mark') ? h : null);
    if (box) box.remove();
    box = document.createElement('div'); box.id = 'rs-ver'; box.setAttribute('role', 'status');
    var ic = document.createElement('div'); ic.className = 'rs-ver-ic';
    var mj = parseInt(window.RS_VERSION, 10) || 0, im = document.createElement('img'); im.alt = ''; im.width = 72; im.height = 72; im.src = '/beta/icons/version-' + mj + '.svg';
    im.onerror = function () { im.remove(); if (mark) ic.appendChild(mark.cloneNode(true)); }; /* ohne Jahres-Symbol: normales Logo */
    ic.appendChild(im);
    var tx = document.createElement('div'); tx.className = 'rs-ver-tx';
    var mj0 = parseInt(window.RS_VERSION, 10) || 0; tx.innerHTML = (mj0 ? '<div class="rs-ver-n">Rätslio ' + mj0 + '</div>' : '') + '<div>Version ' + (window.RS_VERSION || '?') + (document.documentElement.classList.contains('rs-beta') ? ' (Beta)' : '') + '</div>';
    var x = document.createElement('button'); x.type = 'button'; x.className = 'rs-ver-x'; x.setAttribute('aria-label', 'Schließen'); x.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>';
    x.onclick = function (ev) { ev.stopPropagation(); if (box) { box.remove(); box = null; } };
    box.appendChild(ic); box.appendChild(tx); box.appendChild(x);
    document.documentElement.appendChild(box);
    try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) {}
  }
  document.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var h = logoOf(e.target); if (!h) return; hit = h; sx = e.clientX; sy = e.clientY;
    clearTimeout(tm); tm = setTimeout(function () { if (hit) { swallow = Date.now() + 700; show(hit); hit = null; } }, 600);
  }, true);
  function cancel() { clearTimeout(tm); hit = null; }
  document.addEventListener('pointermove', function (e) { if (hit && (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10)) cancel(); }, true);
  document.addEventListener('pointerup', cancel, true); document.addEventListener('pointercancel', cancel, true);
  document.addEventListener('scroll', cancel, true);
  /* Nach dem langen Halten kein Klick/Kontextmenü auf dem Logo (sonst Seitenwechsel oder iOS-Menü) */
  document.addEventListener('click', function (e) { if (Date.now() < swallow && logoOf(e.target)) { e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('contextmenu', function (e) { if (logoOf(e.target)) e.preventDefault(); }, true);
})();

/* Höhe der festen Kopfzeile als CSS-Variable (--rs-hdr): Platzhalter im Seitenfluss und Position der Kontoleiste */
(function () {
  var root = document.documentElement;
  function set() { var h = document.querySelector('header.site-header'); if (h && h.offsetHeight) root.style.setProperty('--rs-hdr', h.offsetHeight + 'px'); }
  set(); window.addEventListener('resize', set); window.addEventListener('load', set);
  document.addEventListener('DOMContentLoaded', set);
  try { var h0 = document.querySelector('header.site-header'); if (h0 && window.ResizeObserver) new ResizeObserver(set).observe(h0); } catch (e) {}
})();

/* Zoom: Einstellung pro Gerät (Konto → Profil & Design), Standard: aus.
   Zoom aus: viewport-Angabe + Gesten-Sperre (iOS ignoriert user-scalable=no). Text markieren ist generell gesperrt (css/base.css). */
(function () {
  function get(k) { try { return localStorage.getItem('rs_' + k) === '1'; } catch (e) { return false; } }
  function fontGet() { try { var v = localStorage.getItem('rs_font'); return v === 'classic' ? v : 'sans'; } catch (e) { return 'sans'; } }
  function apply() {
    var zoom = get('zoom'), root = document.documentElement;
    window.__rsZoomOn = zoom;
    root.classList.toggle('rs-zoom', zoom);
    root.classList.toggle('rs-calm', get('calm'));
    root.classList.toggle('rs-vivid', get('vivid'));
    var fnt = fontGet();
    root.classList.toggle('rs-classic', fnt === 'classic');
    var m = document.querySelector('meta[name="viewport"]');
    if (m) { var c = m.getAttribute('content') || '', fit = /viewport-fit=cover/.test(c) ? ', viewport-fit=cover' : ''; m.setAttribute('content', 'width=device-width, initial-scale=1.0' + (zoom ? '' : ', maximum-scale=1.0, user-scalable=no') + fit); }
  }
  window.rsViewPrefs = { get: get, apply: apply, getFont: fontGet, setFont: function (v) { try { localStorage.setItem('rs_font', v === 'classic' ? v : 'sans'); } catch (e) {} apply(); }, set: function (k, on) { try { localStorage.setItem('rs_' + k, on ? '1' : '0'); } catch (e) {} apply(); } };
  apply();
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (ev) { document.addEventListener(ev, function (e) { if (!window.__rsZoomOn) e.preventDefault(); }, { passive: false }); });
  var last = 0;
  document.addEventListener('touchend', function (e) { var n = Date.now(); if (!window.__rsZoomOn && n - last < 300 && !e.target.closest('input,textarea,select')) e.preventDefault(); last = n; }, { passive: false });
})();

/* Wisch-Auswahl: Finger auf einen Eintrag legen und über die Liste ziehen, die Glaslinse folgt, beim Loslassen wird geöffnet.
   hold > 0: erst nach kurzem Halten (Liste bleibt sonst scrollbar). hold = 0: sofort beim Ziehen (kleine Fenster ohne Scrollen).
   Loslassen außerhalb von area bricht ab (o.onCancel). Rätsel-Funktionen bleiben unberührt. */
(function () {
  'use strict';
  var reduce = function () { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || document.documentElement.classList.contains('rs-calm'); };
  var buzz = function (ms) { try { if (!reduce() && navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };
  window.rsSwipeSelect = function (o) {
    var host = o.host, area = o.area || host, hi = document.createElement('span');
    hi.className = 'rs-sw-hi'; hi.setAttribute('aria-hidden', 'true'); host.classList.add('rs-sw-host'); host.appendChild(hi);
    var S = null, timer = 0, raf = 0, hold = o.hold == null ? 0 : o.hold;
    var itemAt = function (el) { var l = o.items(); for (var i = 0; i < l.length; i++) if (l[i] === el || l[i].contains(el)) return l[i]; return null; };
    var nearest = function (y) {
      var l = o.items(), best = null, d = 1e9;
      l.forEach(function (b) { var r = b.getBoundingClientRect(); if (!r.height) return; var k = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0; if (k < d) { d = k; best = b; } });
      return best;
    };
    var outside = function (x, y) { var r = area.getBoundingClientRect(); return x < r.left - 36 || x > r.right + 36 || y < r.top - 70 || y > r.bottom + 70; };
    var place = function (b, instant) {
      var r = b.getBoundingClientRect(), h = host.getBoundingClientRect(), cs = getComputedStyle(b);
      hi.style.borderRadius = cs.borderRadius; hi.style.width = r.width + 'px'; hi.style.height = r.height + 'px';
      hi.style.transform = 'translate(' + (r.left - h.left).toFixed(1) + 'px,' + (r.top - h.top).toFixed(1) + 'px)';
      if (instant) { host.classList.add('rs-sw-first'); void hi.offsetWidth; host.classList.remove('rs-sw-first'); }
    };
    var setCur = function (b, instant) {
      if (b === S.cur && !instant) return;
      if (S.cur) S.cur.classList.remove('rs-sw-on');
      S.cur = b; if (!b) return; b.classList.add('rs-sw-on'); place(b, instant); if (!instant) buzz(8);
    };
    var update = function () { if (!S || !S.live) return; if (S.out) { setCur(null); hi.style.opacity = '0'; return; } hi.style.opacity = ''; setCur(nearest(S.y)); };
    var loop = function () {
      raf = 0; if (!S || !S.live) return;
      var sc = o.scroller;
      if (sc) { var r = sc.getBoundingClientRect(), v = 0; if (S.y < r.top + 46) v = -Math.min(14, (r.top + 46 - S.y) / 4); else if (S.y > r.bottom - 46) v = Math.min(14, (S.y - (r.bottom - 46)) / 4); if (v) { sc.scrollTop += v; update(); if (S.cur) place(S.cur, true); } }
      raf = requestAnimationFrame(loop);
    };
    var enter = function () {
      timer = 0; if (!S) return; S.live = true; window.__rsSel = true; buzz(14);
      host.classList.add('rs-sw-live'); S.out = false; setCur(null); S.cur = null;
      var b = itemAt(S.el) || nearest(S.y); if (b) setCur(b, true);
      if (o.scroller && !raf) raf = requestAnimationFrame(loop);
    };
    var clear = function () {
      if (timer) { clearTimeout(timer); timer = 0; } if (raf) { cancelAnimationFrame(raf); raf = 0; }
      if (S && S.cur) S.cur.classList.remove('rs-sw-on');
      host.classList.remove('rs-sw-live'); S = null; setTimeout(function () { window.__rsSel = false; }, 0);
    };
    area.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) { clear(); return; }
      var t = e.touches[0], el = itemAt(e.target); if (!el) return;
      if (o.enabled && !o.enabled()) return;
      S = { x: t.clientX, y: t.clientY, sx: t.clientX, sy: t.clientY, el: el, live: false, cur: null, out: false };
      if (hold > 0) timer = setTimeout(enter, hold);
    }, { passive: true });
    area.addEventListener('touchmove', function (e) {
      if (!S) return; var t = e.touches[0]; S.x = t.clientX; S.y = t.clientY;
      if (!S.live) {
        var d = Math.hypot(S.x - S.sx, S.y - S.sy);
        if (hold > 0) { if (d > 9) { clearTimeout(timer); timer = 0; S = null; } return; }
        if (d > 7) { if (o.abort && o.abort(S.x - S.sx, S.y - S.sy)) { S = null; return; } enter(); } else return;
      }
      if (e.cancelable) e.preventDefault();
      S.out = outside(S.x, S.y); update();
    }, { passive: false });
    area.addEventListener('touchend', function (e) {
      if (!S) return; if (!S.live) { clear(); return; }
      if (e.cancelable) e.preventDefault();
      var pick = S.out ? null : S.cur, out = S.out;
      var b = pick; hi.style.opacity = ''; clear();
      if (b) { buzz(12); b.click(); } else if (out && o.onCancel) o.onCancel();
    }, { passive: false });
    area.addEventListener('touchcancel', function () { clear(); }, { passive: true });
    area.addEventListener('contextmenu', function (e) { if (S && S.live) e.preventDefault(); });
  };

  /* Seitenmenü links: Eintrag halten und ziehen */
  var drawer = document.getElementById('rs-drawer'), nav = drawer && drawer.querySelector('.nav-tabs');
  if (drawer && nav) {
    window.rsSwipeSelect({
      host: nav, area: drawer, abort: function (dx, dy) { return dx < 0 && Math.abs(dx) > Math.abs(dy); }, scroller: drawer.querySelector('.rs-drawer-scroll'), hold: 0,
      items: function () { return Array.prototype.slice.call(nav.querySelectorAll('.nav-tab')); }
    });
  }
})();
