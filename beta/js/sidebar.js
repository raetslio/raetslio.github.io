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

/* Tastatur offen: iOS schiebt feste Leisten am unteren Rand mit hoch. Solange ein sichtbares Eingabefeld Fokus hat, ist die untere Leiste ausgeblendet (Klasse rs-kb, css/polish.css).
   Nicht allein auf focusout verlassen: Wird das Feld entfernt oder versteckt, kommt das Ereignis nicht immer (Safari), und die Leiste bliebe weg. */
(function () {
  var root = document.documentElement, tm = 0, watch = 0;
  function typing(el) {
    if (!el || !el.tagName || el.readOnly || el.disabled) return false;
    if (!(el.isContentEditable || el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|range|color|file|image|hidden)$/i.test(el.type || 'text')))) return false;
    return el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  }
  function sync() {
    var on = typing(document.activeElement);
    root.classList.toggle('rs-kb', on);
    textBar(on ? document.activeElement : null);
    if (on && !watch) watch = setInterval(sync, 400);
    else if (!on && watch) { clearInterval(watch); watch = 0; }
  }
  /* Eigene Leiste über der Texttastatur (Löschen links, Einfügen rechts); Apples Leiste lässt sich nicht ändern. Nur Touch-Geräte, nicht bei Zahlentastaturen. */
  var bar = null, field = null;
  function isText(el) {
    var im = (el.getAttribute('inputmode') || '').toLowerCase();
    return !/^(numeric|decimal|tel|none)$/.test(im) && !/^(number|tel|date|time|datetime-local|month|week)$/i.test(el.getAttribute('type') || '');
  }
  function place() {
    var v = window.visualViewport; if (!bar || bar.hidden || !v) return;
    /* iOS 26: Apples schwebende Leiste liegt über dem unteren Seitenrand, deshalb höher setzen */
    var lift = window.CSS && CSS.supports('-webkit-touch-callout', 'none') && CSS.supports('anchor-name', '--a') ? 60 : 8;
    bar.style.top = (v.offsetTop + v.height - bar.offsetHeight - lift) + 'px';
  }
  function put(text, all) {
    var el = field; if (!el) return;
    if (el.isContentEditable) { if (all) el.textContent = ''; else document.execCommand('insertText', false, text); }
    else {
      var s = null, e = null; try { s = el.selectionStart; e = el.selectionEnd; } catch (x) {}
      var v = all ? '' : s == null ? el.value + text : el.value.slice(0, s) + text + el.value.slice(e);
      if (el.maxLength > 0) v = v.slice(0, el.maxLength);
      el.value = v;
      if (s != null) { var c = all ? 0 : Math.min(s + text.length, v.length); el.setSelectionRange(c, c); }
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function button(label, fn) {
    var b = document.createElement('button'); b.type = 'button'; b.textContent = label;
    b.style.cssText = 'border:0;background:none;color:inherit;font:600 1rem/1 inherit;padding:12px 18px;';
    /* Fokus im Feld lassen, sonst schließt die Tastatur */
    ['pointerdown', 'mousedown'].forEach(function (n) { b.addEventListener(n, function (ev) { ev.preventDefault(); }); });
    b.addEventListener('click', function (ev) { ev.stopPropagation(); fn(); });
    return b;
  }
  function textBar(el) {
    if (!el || !isText(el) || !window.matchMedia || !matchMedia('(pointer: coarse)').matches) { if (bar) bar.hidden = true; field = null; return; }
    field = el;
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'rs-kbbar';
      bar.style.cssText = 'position:fixed;left:10px;right:10px;z-index:2147483000;justify-content:space-between;border-radius:999px;background:var(--surface-container-low,#eee);color:var(--on-surface,#222);box-shadow:0 4px 16px rgba(0,0,0,.25);';
      bar.appendChild(button('Löschen', function () { put('', true); }));
      bar.appendChild(button('Einfügen', function () {
        if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (t) { if (t) put(t, false); }).catch(function () {});
      }));
      /* am html-Element: auf der Kontoseite blendet CSS fremde Kinder von body aus */
      root.appendChild(bar);
    }
    /* offene Dialoge (top layer) verdecken alles außerhalb, deshalb dort einhängen */
    var host = el.closest('dialog') || root; if (bar.parentNode !== host) host.appendChild(bar);
    bar.hidden = false; bar.style.display = 'flex'; place();
  }
  var hideStyle = document.createElement('style'); hideStyle.textContent = '#rs-kbbar[hidden]{display:none!important}@media print{#rs-kbbar{display:none!important}}'; document.head.appendChild(hideStyle);
  if (window.visualViewport) ['resize', 'scroll'].forEach(function (n) { visualViewport.addEventListener(n, place); });
  document.addEventListener('focusin', function () { clearTimeout(tm); sync(); }, true);
  document.addEventListener('focusout', function () { clearTimeout(tm); tm = setTimeout(sync, 120); }, true);
  window.addEventListener('pageshow', sync);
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
