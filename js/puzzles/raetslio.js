/* ======================================================================
   Rätslio (Wippe): Bedienung am Bildschirm, Zeichnen für den Druck und Eintrag im Register NXT
   Logik steht in raetslio-logic.js. Diese Datei wird nach new-puzzles-registry.js geladen.
   ====================================================================== */
'use strict';

var rl = { n: 5, diff: 1, data: null, entries: [], revealed: false, extras: [], els: [] };
function rlVals() { return rl.revealed ? rl.data.solution : rl.entries; }
function rlHalf(f) { return (f / 2 + 0.5); } /* Lage des Drehpunkts in Zellbreiten ab dem linken Rand */

window.RL = {
  init: function () { nxSizes('rl-sizes', RL_SIZES, 'RL.setSize'); nxDiffs('rl-diffs', 'RL.setDiff'); RL.newPuzzle(); nxPad('rl', 'rl-grid', function () { return rl.n + 1; }); },
  setSize: function (s) { rl.n = s; RL.newPuzzle(); },
  setDiff: function (d) { rl.diff = d; RL.newPuzzle(); },
  newPuzzle: function () {
    rl.data = rlCreate(rl.n, rl.diff); rl.extras = []; rl.entries = copyM(rl.data.givens); rl.revealed = false; banner($('rl-feedback'), ''); RL.build();
  },
  build: function () {
    var n = rl.n, g = $('rl-grid'), vals = rlVals(); g.style.setProperty('--nxn', n); g.innerHTML = ''; rl.els = []; rl.beams = [];
    for (var r = 0; r < n; r++) {
      rl.els.push([]);
      for (var c = 0; c < n; c++) {
        var d = document.createElement('div'), given = rl.data.givens[r][c] > 0; d.className = 'nx-cell' + (given ? ' given' : ''); d.dataset.r = r; d.dataset.c = c;
        if (given || rl.revealed) { d.textContent = vals[r][c]; if (rl.revealed && !given) d.classList.add('rev'); }
        else {
          var inp = document.createElement('input'); inp.type = 'text'; inp.inputMode = NX_IM; inp.maxLength = 1; inp.autocomplete = 'off'; inp.setAttribute('aria-label', 'Zeile ' + (r + 1) + ' Spalte ' + (c + 1));
          if (rl.entries[r][c]) inp.value = rl.entries[r][c];
          (function (rr, cc, el) {
            el.addEventListener('input', function () { var t = el.value.replace(/\D/g, '').slice(0, 1); el.value = t; rl.entries[rr][cc] = t ? +t : 0; RL.refresh(true); nxPersist(); });
            el.addEventListener('keydown', function (e) { var mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]; if (!mv) return; var tr = Math.max(0, Math.min(rl.n - 1, rr + mv[0])), tc = Math.max(0, Math.min(rl.n - 1, cc + mv[1])), t2 = rl.els[tr][tc]; if (t2) { var i2 = t2.querySelector('input'); if (i2) { e.preventDefault(); i2.focus(); i2.select(); } } });
          })(r, c, inp);
          d.appendChild(inp);
        }
        g.appendChild(d); rl.els[r].push(d);
      }
      var s = document.createElement('div'), x = (rlHalf(rl.data.fulcrum[r]) / n * 100).toFixed(3) + '%';
      s.className = 'rl-strip'; s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Wippe von Zeile ' + (r + 1) + ', Drehpunkt unter Spalte ' + (rl.data.fulcrum[r] / 2 + 1));
      s.innerHTML = '<span class="rl-beam" style="transform-origin:' + x + ' 50%"></span><span class="rl-pivot" style="left:' + x + '"></span>';
      g.appendChild(s); rl.beams.push(s);
    }
    $('rl-badge').textContent = n + '×' + n + ' · ' + DIFFS[rl.diff];
    nxChips('rl-sizes', 'data-v', n); nxChips('rl-diffs', 'data-v', rl.diff); RL.refresh(false); nxPersist();
  },
  refresh: function (announce) {
    var n = rl.n, a = rlAnalyze(rlVals(), rl.data.fulcrum, n);
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) rl.els[r][c].classList.toggle('conflict', !rl.revealed && !!a.conf[r + ',' + c]);
      var t = a.rowT[r], s = rl.beams[r], b = s.firstChild;
      /* t > 0: rechts schwerer, die Wippe senkt sich rechts */
      b.style.transform = t === null || t === 0 ? 'rotate(0deg)' : 'rotate(' + (t > 0 ? 3 : -3) + 'deg)';
      s.className = 'rl-strip' + (t === null ? '' : t === 0 ? ' ok' : ' bad');
      s.title = t === null ? '' : t === 0 ? 'Im Gleichgewicht' : (t > 0 ? 'Rechts zu schwer' : 'Links zu schwer');
    }
    var empty = a.empty;
    $('rl-info').innerHTML = 'Zahlen <b>1–' + (n + 1) + '</b> · in jeder Zeile und Spalte fehlt genau eine Zahl';
    if (announce) banner($('rl-feedback'), a.solved ? 'Alle Wippen sind im Gleichgewicht. Das Rätsel ist gelöst!' : '', 'success');
    var f = 0, em = 0; for (r = 0; r < n; r++) for (c = 0; c < n; c++) if (!rl.data.givens[r][c]) { em++; if (rl.entries[r][c]) f++; }
    var ps = $('rl-progress-stat'); if (ps) ps.textContent = (em ? Math.round(f / em * 100) : 100) + ' %'; void empty;
  },
  check: function () {
    if (rl.revealed) return; var a = rlAnalyze(rl.entries, rl.data.fulcrum, rl.n);
    rsCheck('rl-feedback', a.nConf || a.badRows, a.empty, a.solved, null, a.nConf ? 'Eine Zahl kommt doppelt in einer Zeile oder Spalte vor, oder sie ist größer als ' + (rl.n + 1) + '.' : 'Mindestens eine Wippe kippt: Zahl × Abstand zum Drehpunkt muss links und rechts gleich sein.');
  },
  hint: function () {
    if (rl.revealed) return; var opts = [];
    for (var r = 0; r < rl.n; r++) for (var c = 0; c < rl.n; c++) if (!rl.data.givens[r][c] && rl.entries[r][c] !== rl.data.solution[r][c]) opts.push([r, c]);
    if (!opts.length) { RL.check(); return; }
    var p = opts[rnd(opts.length)]; rl.entries[p[0]][p[1]] = rl.data.solution[p[0]][p[1]];
    var inp = rl.els[p[0]][p[1]].querySelector('input'); if (inp) inp.value = rl.entries[p[0]][p[1]];
    RL.refresh(true); nxPersist(); banner($('rl-feedback'), 'Tipp: Zeile ' + (p[0] + 1) + ', Spalte ' + (p[1] + 1) + ' wurde ausgefüllt.', 'info');
  },
  reveal: function () { rl.revealed = !rl.revealed; RL.build(); banner($('rl-feedback'), rl.revealed ? 'Lösung wird angezeigt.' : '', 'info'); },
  clear: function () { rl.entries = copyM(rl.data.givens); rl.revealed = false; banner($('rl-feedback'), ''); RL.build(); }
};

/* ===== Druck: Wippen als SVG ===== */
function rlDraw(x, y, w, h, d, sol, only) {
  var n = d.n, o = [], stF = 0.3, cs = Math.min(w / n, (h - 6) / (n * (1 + stF))), st = cs * stF, gw = cs * n, gx = x + (w - gw) / 2, fs = cs * 0.5;
  for (var r = 0; r < n; r++) {
    var ry = y + r * (cs + st);
    for (var c = 0; c < n; c++) {
      var px = gx + c * cs, g = d.givens[r][c] > 0;
      if (g && !only) o.push('<rect x="' + fnum(px) + '" y="' + fnum(ry) + '" width="' + fnum(cs) + '" height="' + fnum(cs) + '" fill="#eceeed"/>');
      if (only ? (!g && sol) : (g || sol)) o.push(T(px + cs / 2, ry + cs / 2 + fs * 0.35, String(d.solution[r][c]), fs, { a: 'middle', w: 600, fill: g ? INK : SOLINK }));
    }
    if (only) continue;
    var fx = gx + rlHalf(d.fulcrum[r]) * cs, by = ry + cs + st * 0.38;
    o.push('<path d="M' + fnum(gx) + ' ' + fnum(by) + 'H' + fnum(gx + gw) + '" stroke="' + INK + '" stroke-width="0.5" stroke-linecap="round"/>');
    o.push('<path d="M' + fnum(fx) + ' ' + fnum(by + 0.3) + 'l' + fnum(-st * 0.38) + ' ' + fnum(st * 0.6) + 'h' + fnum(st * 0.76) + 'z" fill="' + INK + '"/>');
  }
  if (only) return o.join('');
  for (var i = 0; i <= n; i++) o.push('<path d="M' + fnum(gx + i * cs) + ' ' + y + 'V' + fnum(y + n * (cs + st) - st) + '" stroke="#9aa3a8" stroke-width="0.25"/>');
  for (r = 0; r <= n; r++) { if (r === n) break; var yy = y + r * (cs + st); o.push('<path d="M' + fnum(gx) + ' ' + fnum(yy) + 'h' + fnum(gw) + 'M' + fnum(gx) + ' ' + fnum(yy + cs) + 'h' + fnum(gw) + '" stroke="#9aa3a8" stroke-width="0.25"/>'); }
  return o.join('');
}

/* ===== Register ===== */
NXT.rl = {
  label: 'Rätslio', sizes: RL_SIZES, defSize: 5, draw: rlDraw,
  create: function (n, diff) { return rlCreate(n, diff); },
  current: function () { return rl.data ? { data: rl.data, diff: rl.diff } : null; },
  sheetInfo: function () { return { title: 'Rätslio ' + rl.n + '×' + rl.n, diff: rl.diff }; },
  prefix: function () { return 'raetslio_' + rl.n + 'x' + rl.n; },
  extras: function (multi) { return nxExtras(rl, multi, function () { return rlCreate(rl.n, rl.diff); }); },
  hvSnap: function (multi) { if (!rl.data) return null; NXT.rl.extras(multi); return { size: rl.n, diff: rl.diff, key: JSON.stringify(rl.data.givens) + JSON.stringify(rl.data.fulcrum), data: { n: rl.n, diff: rl.diff, data: rl.data, extras: rl.extras.slice(0, multi - 1) } }; },
  hvApply: function (d) { rl.n = d.n; rl.diff = d.diff; rl.data = d.data; rl.extras = d.extras || []; },
  gvSnap: function () {
    if (!rl.data || !rl.entries.length) return null; var f = 0, em = 0, a = rlAnalyze(rl.entries, rl.data.fulcrum, rl.n);
    for (var r = 0; r < rl.n; r++) for (var c = 0; c < rl.n; c++) if (!rl.data.givens[r][c]) { em++; if (rl.entries[r][c]) f++; }
    return nxGv('rl', rl, rl.entries, f, em, a.solved);
  },
  fresh: function (dd) { return copyM(dd.givens); },
  gvOpen: function (d, st) { rl.n = d.n; rl.diff = d.diff; rl.data = d.data; rl.entries = st.entries; rl.revealed = false; rl.extras = []; banner($('rl-feedback'), ''); RL.build(); }
};
