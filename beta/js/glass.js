/* Beweglicher Glasrand: dünner Rand um Karten, Buttons, Eingabefelder, Menüs und Fenster. Nur im Dunkelmodus.
   Ein heller, weich auslaufender Lichtstrich gleicher Länge wandert mit der Neigung des Geräts um den Rand (nur der Rand bewegt sich).
   Ein globaler Sensor-Listener, die Werte werden geglättet, per requestAnimationFrame gedrosselt und nur als CSS-Variablen auf :root gesetzt
   (--glass-angle in Grad, --glass-pos in Prozent des Umfangs). Ohne Sensor oder Berechtigung gibt es keinen Strich, nur den ruhigen Rand.
   Einstellung: localStorage rs_glass ('1'/'0', nur auf diesem Gerät). Merker: rs_glass_ask (Dialog schon gezeigt), rs_glass_ok (Berechtigung wurde erteilt).
   Farben: CSS-Variablen --glass-line und --glass-peak in css/tokens.css. */
(function () {
  if (window.RSGlass) return;
  var root = document.documentElement, NS = 'http://www.w3.org/2000/svg';
  var CARD = '.panel,.st-tile,.acct-sec,.modal-card,.rs-appmore,.feedback-banner,.radio-card,.upd-hero,.acct-nav-card,.rsnav-hpop';
  var CTRL = '.btn,.chip-btn,.rs-icon-btn,.st-resume-btn,.st-profile-btn,.upd-btn,.acct-nav-btn,.input-control,.select-control';
  var PICK = '.segmented,.rs-appnav,.rs-am-seg,.rs-am-pill';
  var ENTRY = '.segmented .seg-btn,.rs-am-seg button,.rs-appnav button';
  var VOID = 'INPUT,SELECT,TEXTAREA';
  var SKIP = '.sudoku-cell,.nx-cell,.key-btn,.a4-sheet-box,.print-only,#print-area,.rs-glass-svg';
  var ALL = CARD + ',' + CTRL + ',' + PICK + ',' + ENTRY;
  var LAYERS = [[1, 'a'], [0.72, 'b'], [0.46, 'c'], [0.22, 'd']];
  var STROKE_PX = 170, MAXPCT = 40;

  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lset(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var needsPerm = typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';
  var coarse = false; try { coarse = window.matchMedia('(pointer:coarse)').matches; } catch (e) {}
  function isDark() { return root.getAttribute('data-theme') === 'dark'; }
  function reduced() { var r = false; try { r = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {} return r || root.classList.contains('rs-calm'); }
  function enabled() { var v = ls('rs_glass'); if (v === null) return !needsPerm; return v === '1'; }

  /* ---------- Stil ---------- */
  var st = document.createElement('style');
  st.textContent =
    '.rs-glass-svg{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;overflow:visible;display:none;z-index:2}' +
    'html[data-theme="dark"] .rs-glass-svg{display:block}' +
    '.rs-glass-svg rect{fill:none;stroke-width:1.5;vector-effect:non-scaling-stroke}' +
    '.rs-glass-svg .gb{stroke:var(--glass-line)}' +
    '.rs-glass-svg .gs{stroke:var(--glass-peak);stroke-linecap:round;opacity:0;transition:opacity .4s}' +
    'html.rs-glass-on .rs-glass-svg .gs{opacity:1}' +
    '.rs-glass-svg .ga{opacity:.16}.rs-glass-svg .gb2{opacity:.22}.rs-glass-svg .gc{opacity:.34}.rs-glass-svg .gd{opacity:.6}' +
    '.rs-glass-svg .gs{stroke-dasharray:var(--gl) var(--gg);stroke-dashoffset:calc((var(--glass-pos,0) - var(--go,0) - var(--gl) / 2) * -1)}' +
    '.rs-glass-svg .gs.b{--gl:var(--gl2);--gg:var(--gg2)}.rs-glass-svg .gs.c{--gl:var(--gl3);--gg:var(--gg3)}.rs-glass-svg .gs.d{--gl:var(--gl4);--gg:var(--gg4)}' +
    '.rs-glass-entry>.rs-glass-svg{display:none!important}' +
    'html[data-theme="dark"] .rs-glass-entry[aria-pressed="true"]>.rs-glass-svg,html[data-theme="dark"] .rs-glass-entry[aria-current="page"]>.rs-glass-svg{display:block!important}' +
    '.rs-glass-entry>.rs-glass-svg rect.gb{stroke:var(--glass-peak);opacity:.5}' +
    '@media print{.rs-glass-svg{display:none!important}}';
  (document.head || root).appendChild(st);

  /* ---------- Rand an Elemente hängen ---------- */
  var tracked = [], ro = null;
  function radiusOf(el, w, h) {
    var v = getComputedStyle(el).borderTopLeftRadius || '0', n = parseFloat(v) || 0;
    if (v.indexOf('%') > -1) n = n / 100 * Math.min(w, h);
    return Math.max(0, Math.min(n, Math.min(w, h) / 2));
  }
  function geom(t) {
    var el = t[0], svg = t[1], host = t[2], w = el.offsetWidth, h = el.offsetHeight;
    if (w < 8 || h < 8) { svg.style.display = 'none'; return; }
    svg.style.display = '';
    if (host !== el) {
      var a = el.getBoundingClientRect(), b = host.getBoundingClientRect();
      svg.style.left = (a.left - b.left - host.clientLeft + host.scrollLeft) + 'px'; svg.style.top = (a.top - b.top - host.clientTop + host.scrollTop) + 'px';
      svg.style.width = w + 'px'; svg.style.height = h + 'px';
    }
    var r = radiusOf(el, w, h), per = 2 * (w + h - 4 * r) + 2 * Math.PI * r;
    var L = Math.min(MAXPCT, STROKE_PX / per * 100);
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    var rects = svg.querySelectorAll('rect');
    for (var i = 0; i < rects.length; i++) {
      rects[i].setAttribute('x', .75); rects[i].setAttribute('y', .75);
      rects[i].setAttribute('width', Math.max(0, w - 1.5)); rects[i].setAttribute('height', Math.max(0, h - 1.5));
      rects[i].setAttribute('rx', Math.max(0, r - .75));
    }
    var s = svg.style;
    for (var j = 0; j < LAYERS.length; j++) { var l = L * LAYERS[j][0]; s.setProperty('--gl' + (j + 1), l.toFixed(3)); s.setProperty('--gg' + (j + 1), (100 - l).toFixed(3)); }
    s.setProperty('--gl', L.toFixed(3)); s.setProperty('--gg', (100 - L).toFixed(3));
    s.setProperty('--go', (((w / 2 - r) / per) * 100).toFixed(3));
  }
  function mk(cls) {
    var e = document.createElementNS(NS, 'rect'); e.setAttribute('class', cls); e.setAttribute('pathLength', 100); return e;
  }
  function attach(el) {
    if (el.__rsg) return; el.__rsg = true;
    var host = VOID.indexOf(el.tagName) > -1 ? el.parentElement : el;
    if (!host) return;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'rs-glass-svg'); svg.setAttribute('aria-hidden', 'true');
    svg.appendChild(mk('gb')); svg.appendChild(mk('gs a ga')); svg.appendChild(mk('gs b gb2')); svg.appendChild(mk('gs c gc')); svg.appendChild(mk('gs d gd'));
    host.appendChild(svg);
    if (el.matches(ENTRY)) el.classList.add('rs-glass-entry');
    var t = [el, svg, host]; tracked.push(t);
    geom(t);
    if (ro) { ro.observe(el); if (host !== el) ro.observe(host); }
  }
  function wanted(el) {
    if (el.closest(SKIP)) return false;
    if (el.matches(ENTRY)) return true;
    if (el.matches(PICK)) return !el.parentElement || !el.parentElement.closest(PICK);
    if (el.closest(PICK)) return false; /* Einträge in Wählern: kein eigener Rand */
    if (el.matches(CARD)) { var p = el.parentElement; return !(p && p.closest(CARD)); } /* nur äußere Karte */
    return true;
  }
  var scanning = false;
  function scan() {
    scanning = false; if (!isDark()) return;
    var list = document.querySelectorAll(ALL);
    for (var i = 0; i < list.length; i++) { try { if (wanted(list[i])) attach(list[i]); } catch (e) {} }
  }
  function plan() { if (!scanning) { scanning = true; requestAnimationFrame(scan); } }
  if (window.ResizeObserver) ro = new ResizeObserver(function (es) {
    for (var i = 0; i < es.length; i++) for (var j = 0; j < tracked.length; j++) if (tracked[j][0] === es[i].target || tracked[j][2] === es[i].target) geom(tracked[j]);
  });

  /* ---------- Winkel ---------- */
  var tx = 0, ty = 0, rx = 0, ry = 0, angle = 30, lastSet = -999, raf = 0, evSeen = false, mode = 'none', vis = !document.hidden;
  function setAngle(a) {
    if (Math.abs(a - lastSet) < 0.25) return; lastSet = a;
    root.style.setProperty('--glass-angle', a.toFixed(1) + 'deg');
    root.style.setProperty('--glass-pos', (a / 360 * 100).toFixed(2));
  }
  function frame() {
    raf = 0; if (!vis) return;
    rx += (tx - rx) * .18; ry += (ty - ry) * .18;
    if (Math.abs(tx - rx) > .01 || Math.abs(ty - ry) > .01) raf = requestAnimationFrame(frame);
    if (Math.sqrt(rx * rx + ry * ry) > 1.5) { var a = Math.atan2(rx, -ry) * 180 / Math.PI; if (a < 0) a += 360; setAngle(a); }
  }
  function kick() { if (!raf && vis) raf = requestAnimationFrame(frame); }
  function onOrient(e) {
    if (e.gamma === null || e.gamma === undefined) return;
    evSeen = true; refresh();
    tx = Math.max(-60, Math.min(60, e.gamma)); ty = Math.max(-60, Math.min(60, (e.beta || 0) - 45));
    kick();
  }
  function onMouse(e) {
    tx = e.clientX - innerWidth / 2; ty = e.clientY - innerHeight / 2;
    var m = Math.max(1, Math.sqrt(tx * tx + ty * ty)); tx = tx / m * 30; ty = ty / m * 30; kick();
  }
  var orientOn = false, mouseOn = false;
  function listen() {
    var want = enabled() && isDark() && !reduced();
    if (want && !orientOn && typeof DeviceOrientationEvent !== 'undefined' && (!needsPerm || ls('rs_glass_ok') === '1' || evSeen)) { window.addEventListener('deviceorientation', onOrient, true); orientOn = true; }
    if (!want && orientOn) { window.removeEventListener('deviceorientation', onOrient, true); orientOn = false; }
    var wantMouse = want && !coarse && !needsPerm;
    if (wantMouse && !mouseOn) { window.addEventListener('mousemove', onMouse, { passive: true }); mouseOn = true; mode = 'mouse'; }
    if (!wantMouse && mouseOn) { window.removeEventListener('mousemove', onMouse); mouseOn = false; }
  }
  /* Strich sichtbar: nur wenn der Effekt an ist und ein Sensor (oder auf dem Desktop die Maus) Werte liefert */
  function refresh() {
    var on = enabled() && isDark() && (evSeen || mouseOn);
    if (enabled() && isDark() && reduced()) { setAngle(30); on = true; }
    root.classList.toggle('rs-glass-on', !!on);
  }

  /* ---------- Berechtigung (iOS) ---------- */
  function ask() {
    if (!needsPerm) return Promise.resolve(typeof DeviceOrientationEvent !== 'undefined');
    return DeviceOrientationEvent.requestPermission().then(function (s) { return s === 'granted'; }, function () { return false; });
  }
  function hint() { var m = 'Zugriff auf Bewegung und Ausrichtung ist nicht erlaubt. Du kannst ihn in den Safari-Einstellungen unter „Bewegung und Ausrichtung“ erlauben.'; if (window.rsTopToast) rsTopToast(m, 'error'); else alert(m); }
  /* Wird vom Schalter in den Einstellungen aufgerufen (der Tipp ist die nötige Berührung). Ergebnis: true = an */
  function setEnabled(on) {
    if (!on) { lset('rs_glass', '0'); lset('rs_glass_ask', '1'); apply(); return Promise.resolve(false); }
    return ask().then(function (ok) {
      if (!ok) { lset('rs_glass', '0'); hint(); apply(); return false; }
      lset('rs_glass', '1'); lset('rs_glass_ok', '1'); lset('rs_glass_ask', '1'); apply(); return true;
    });
  }

  /* ---------- Dialog beim ersten Besuch (nur iOS 13+) ---------- */
  var dlg = null;
  function close() { if (dlg) { dlg.remove(); dlg = null; } }
  function maybeAsk() {
    if (!needsPerm || ls('rs_glass_ask') === '1' || dlg || !isDark() || document.body.classList.contains('rs-login')) return;
    dlg = document.createElement('div'); dlg.id = 'rs-glass-ask'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true');
    dlg.style.cssText = 'position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.5)';
    dlg.innerHTML = '<div class="modal-card panel" style="max-width:340px;width:100%;padding:20px;text-align:center;background:var(--surface-container-high);color:var(--on-surface);border-radius:20px">' +
      '<h2 style="margin:0 0 8px;font-size:1.1rem">Beweglicher Rand aktivieren?</h2>' +
      '<p class="muted-note" style="margin:0 0 16px">Der Rand reagiert auf die Neigung deines Geräts.</p>' +
      '<div style="display:flex;flex-direction:column;gap:8px"><button type="button" class="btn btn-primary" id="rs-glass-yes">Aktivieren</button><button type="button" class="btn" id="rs-glass-no">Nicht jetzt</button></div></div>';
    document.body.appendChild(dlg);
    document.getElementById('rs-glass-yes').onclick = function () { lset('rs_glass_ask', '1'); close(); setEnabled(true); };
    document.getElementById('rs-glass-no').onclick = function () { lset('rs_glass_ask', '1'); lset('rs_glass', '0'); close(); apply(); };
    plan();
  }
  /* Schon erlaubt, aber die Sitzung ist neu: bei der ersten Berührung still erneut anfragen */
  function rearm() {
    if (!needsPerm || ls('rs_glass_ok') !== '1' || !enabled()) return;
    var once = function () { document.removeEventListener('pointerup', once, true); if (!evSeen) ask().then(function (ok) { if (ok && !orientOn) { evSeen = false; window.addEventListener('deviceorientation', onOrient, true); orientOn = true; } }); };
    document.addEventListener('pointerup', once, true);
  }

  function apply() { listen(); refresh(); if (isDark()) plan(); }
  document.addEventListener('visibilitychange', function () { vis = !document.hidden; if (vis) kick(); });
  var mo = new MutationObserver(plan);
  new MutationObserver(function () { apply(); setTimeout(maybeAsk, 400); }).observe(root, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  function start() {
    apply(); rearm();
    mo.observe(document.body, { childList: true, subtree: true });
    setTimeout(maybeAsk, 1200);
    setTimeout(refresh, 2500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  window.RSGlass = { enabled: enabled, setEnabled: setEnabled, needsPermission: needsPerm };
})();
