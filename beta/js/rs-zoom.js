/* ======================================================================
   Raster-Zoom für alle Rätselarten (oben über dem Spielfeld)
   Sudoku und Suchsel haben dieselbe Bedienung (js/puzzles/sudoku.js, wortsuche.js); hier bekommen Binoxxo, Labyrinth,
   Hitori, Magisches Quadrat, Zahlenmauer und Rätslio denselben Regler: 60 bis 200 %, je Rätselart gemerkt,
   Doppelklick auf die Prozentzahl = 100 %.
   100 % ist die normale Größe (Bildschirmbreite, höchstens die Maximalbreite des Rätsels). Gezoomt wird über die
   Breite des Spielfelds (nicht mehr über CSS „zoom“): Raster, Schrift und Antippen bleiben exakt, und ein Rahmen scrollt bei Bedarf.
   ====================================================================== */
'use strict';
(function () {
  var VIEWS = { binoxxo: '.bx-wrap', labyrinth: '#mz-wrap', hitori: '.nx-wrap', magic: '.nx-wrap', mauer: '#mw-wrap', raetslio: '#rl-board' };
  function load(k) { try { var v = +localStorage.getItem('rs_zoom_' + k); return v >= 60 && v <= 200 ? v : 100; } catch (e) { return 100; } }
  function save(k, v) { try { localStorage.setItem('rs_zoom_' + k, String(v)); } catch (e) {} }
  Object.keys(VIEWS).forEach(function (k) {
    var view = document.getElementById('view-' + k); if (!view) return;
    var board = view.querySelector(VIEWS[k]), top = view.querySelector('.board-topbar'); if (!board || !top) return;
    var mwS = getComputedStyle(board).maxWidth, maxW = /px$/.test(mwS) ? parseFloat(mwS) : 0; if (!(maxW > 0)) maxW = 640; /* „100%“ ist keine Pixelzahl (sonst wäre 100 % = 100 px) */
    var box = document.createElement('div'); box.className = 'rs-zoomscroll'; board.parentNode.insertBefore(box, board); box.appendChild(board);
    var bar = document.createElement('div'); bar.className = 'zoom-bar rs-zoombar';
    var id = 'zoom-' + k;
    bar.innerHTML = '<label for="' + id + '">Raster-Zoom:</label><input id="' + id + '" type="range" min="60" max="200" step="10" value="100"><span class="stat-pill" id="' + id + '-val">100 %</span>';
    top.parentNode.insertBefore(bar, top.nextSibling);
    if (k === 'labyrinth' || k === 'raetslio') {
      /* „Bewegen“: Spielfeld ignoriert Berührungen, damit man den gezoomten Ausschnitt verschieben kann, ohne etwas zu markieren oder zu zeichnen */
      var mv = document.createElement('button'); mv.type = 'button'; mv.className = 'btn rs-movebtn'; mv.textContent = 'Bewegen'; mv.setAttribute('aria-pressed', 'false');
      mv.title = 'An: Wischen verschiebt den Ausschnitt, nichts wird markiert';
      mv.addEventListener('click', function () { var on = !box.classList.contains('rs-pan'); box.classList.toggle('rs-pan', on); mv.classList.toggle('active', on); mv.setAttribute('aria-pressed', String(on)); mv.textContent = on ? 'Bewegen: an' : 'Bewegen'; });
      bar.appendChild(mv);
    }
    var sl = bar.querySelector('input'), val = bar.querySelector('span'), cur = load(k);
    function layout() {
      var avail = box.getBoundingClientRect().width;
      if (!(avail > 0)) return;
      var base = Math.min(avail, maxW);
      /* Binoxxo: das Raster ist im Normalzustand höchstens n × 60 px breit (css/extensions.css); diese Größe ist 100 % */
      if (k === 'binoxxo') { var g = board.querySelector('.bx-grid'), n = g ? parseInt(getComputedStyle(g).getPropertyValue('--bxn'), 10) : 0; if (n > 0) base = Math.min(base, n * 60); }
      box.classList.toggle('rs-zoomed', cur !== 100);
      if (cur === 100) { board.style.width = ''; board.style.maxWidth = ''; board.style.overflow = ''; return; }
      board.style.maxWidth = 'none'; board.style.overflow = 'visible';
      board.style.width = Math.round(base * cur / 100) + 'px';
    }
    function apply(v) { cur = v; val.textContent = v + ' %'; sl.value = String(v); layout(); }
    sl.addEventListener('input', function () { var v = +sl.value; apply(v); save(k, v); });
    val.title = 'Zurück auf 100 %'; val.addEventListener('dblclick', function () { apply(100); save(k, 100); });
    if (window.ResizeObserver) new ResizeObserver(layout).observe(box); else window.addEventListener('resize', layout);
    /* Neues Rätsel mit anderer Rastergröße: Zoom neu berechnen */
    if (k === 'binoxxo' && window.MutationObserver) { var bg = board.querySelector('.bx-grid'); if (bg) new MutationObserver(layout).observe(bg, { attributes: true, attributeFilter: ['style'] }); }
    apply(cur);
  });
})();

/* Anpassung an schmale Bildschirme (nur Darstellung): Sudoku und Suchsel haben feste Zellgrößen in Pixeln.
   Ist das Raster bei 100 % oder weniger breiter als der verfügbare Platz, wird es per CSS „zoom“ verkleinert,
   damit nichts abgeschnitten wird. Zellgröße, Zoom-Regler, Spiellogik und Speicherung bleiben unberührt. */
(function () {
  var PAIRS = [['sudoku-viewport', 'sudoku-grid', 'sudoku-zoom-slider'], ['ws-viewport', 'ws-stage', 'ws-zoom-slider']];
  PAIRS.forEach(function (p) {
    var vp = document.getElementById(p[0]), el = document.getElementById(p[1]);
    if (!vp || !el || !('zoom' in document.documentElement.style)) return;
    var busy = false;
    function fit() {
      if (busy) return; busy = true;
      try {
        var sl = document.getElementById(p[2]), pct = sl ? +sl.value : 100;
        el.style.zoom = '';
        if (!(vp.clientWidth > 0) || pct > 100) return;
        var cs = getComputedStyle(vp), avail = vp.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0) - 2;
        var w = el.offsetWidth;
        if (w > avail && avail > 120) el.style.zoom = String(Math.max(0.4, avail / w));
      } finally { busy = false; }
    }
    if (window.ResizeObserver) new ResizeObserver(fit).observe(vp); else window.addEventListener('resize', fit);
    if (window.MutationObserver) new MutationObserver(function () { if (!busy) fit(); }).observe(el, { childList: true });
    var sl0 = document.getElementById(p[2]); if (sl0) sl0.addEventListener('input', function () { setTimeout(fit, 0); });
    fit();
  });
})();

/* Zoomen mit zwei Fingern im Rätselkasten: bedient den vorhandenen Regler „Raster-Zoom“ (gleiche Grenzen und Speicherung),
   die übrige Seite bleibt unverändert. Zwei Finger verschieben dabei auch den Ausschnitt. */
(function () {
  /* Labyrinth und Rätslio zeichnen schon mit dem ersten Finger: Stand merken, damit ihn die Zwei-Finger-Geste zurücksetzen kann */
  var SNAP = {
    labyrinth: function () {
      if (typeof mz === 'undefined' || !mz.data) return null;
      var t = mz.trail.slice(), p = mz.pos, s = mz.steps, w = mz.won;
      return function () { if (mz.pos === p && mz.steps === s) return; mz.trail = t; mz.pos = p; mz.steps = s; mz.won = w; if (!w) banner($('mz-feedback'), ''); MZ.draw(); };
    },
    raetslio: function () {
      if (typeof rl === 'undefined' || !rl.data) return null;
      var p = rl.path.slice();
      return function () { if (rl.path.join() === p.join()) return; rl.path = p; banner($('rl-feedback'), ''); RL.render(); };
    }
  };
  function setup(box, sl, snap) {
    if (!box || !sl) return;
    var start = null, locked = false, undo = null, t0 = 0;
    box.addEventListener('pointerdown', function (e) { if (snap && !locked && e.pointerType === 'touch' && e.isPrimary) { undo = snap(); t0 = Date.now(); } }, true);
    box.style.touchAction = 'pan-x pan-y';
    function fingers(e) { return Array.prototype.filter.call(e.touches, function (t) { return box.contains(t.target); }); }
    function geo(f) {
      var r = box.getBoundingClientRect();
      return { d: Math.hypot(f[0].clientX - f[1].clientX, f[0].clientY - f[1].clientY), x: (f[0].clientX + f[1].clientX) / 2 - r.left, y: (f[0].clientY + f[1].clientY) / 2 - r.top };
    }
    box.addEventListener('touchstart', function (e) {
      var f = fingers(e); if (f.length !== 2) return;
      e.preventDefault(); locked = true;
      if (undo && Date.now() - t0 < 400) undo();
      undo = null;
      var g = geo(f);
      start = { d: g.d || 1, v: +sl.value, fx: (box.scrollLeft + g.x) / (box.scrollWidth || 1), fy: (box.scrollTop + g.y) / (box.scrollHeight || 1) };
    }, { passive: false });
    box.addEventListener('touchmove', function (e) {
      if (!locked) return;
      e.preventDefault();
      var f = fingers(e); if (!start || f.length < 2) return;
      var g = geo(f), v = Math.max(+sl.min, Math.min(+sl.max, Math.round(start.v * g.d / start.d / 10) * 10));
      if (v !== +sl.value) { sl.value = String(v); sl.dispatchEvent(new Event('input', { bubbles: true })); }
      var left = start.fx * box.scrollWidth - g.x, top = start.fy * box.scrollHeight - g.y;
      box.scrollLeft = left; box.scrollTop = top;
      /* Wie bei „Bewegen“: Was der Kasten nicht mehr verschieben kann, verschiebt die Seite */
      var restY = top - box.scrollTop;
      if (Math.abs(restY) > 1) window.scrollBy(0, restY);
    }, { passive: false });
    function end(e) { var n = fingers(e).length; if (n < 2) start = null; if (!n) setTimeout(function () { if (!start) locked = false; }, 50); }
    box.addEventListener('touchend', end); box.addEventListener('touchcancel', end);
    /* Während der Geste nichts markieren oder zeichnen (zweiter Finger, Wischen im Labyrinth und bei Rätslio) */
    ['pointerdown', 'pointermove', 'click'].forEach(function (n) {
      box.addEventListener(n, function (e) { if (locked || (n === 'pointerdown' && e.pointerType === 'touch' && !e.isPrimary)) { e.stopPropagation(); if (n === 'click') e.preventDefault(); } }, true);
    });
    ['gesturestart', 'gesturechange'].forEach(function (n) { box.addEventListener(n, function (e) { e.preventDefault(); e.stopPropagation(); }, { passive: false }); });
  }
  setup(document.getElementById('sudoku-viewport'), document.getElementById('sudoku-zoom-slider'));
  setup(document.getElementById('ws-viewport'), document.getElementById('ws-zoom-slider'));
  ['binoxxo', 'labyrinth', 'hitori', 'magic', 'mauer', 'raetslio'].forEach(function (k) {
    var view = document.getElementById('view-' + k);
    if (view) setup(view.querySelector('.rs-zoomscroll'), document.getElementById('zoom-' + k), SNAP[k]);
  });
})();
