/* ======================================================================
   Rätslio (Zwillingsweg): Online spielen
   Spielfeld als SVG: Weg per Ziehen (Maus, Finger) oder Pfeiltasten zeichnen, der Zwilling läuft live mit.
   ====================================================================== */
'use strict';

var rl = { n: 5, diff: 1, data: null, path: [], revealed: false, extras: [] };
var RL_C = 10; /* Kantenlänge eines Felds in SVG-Einheiten */

window.RL = {
  init: function () {
    nxSizes('rl-sizes', RL_SIZES, 'RL.setSize'); nxDiffs('rl-diffs', 'RL.setDiff');
    var box = $('rl-board'), drag = false;
    function cellAt(e) {
      var svg = box.querySelector('svg'); if (!svg || !rl.data) return -1;
      var b = svg.getBoundingClientRect(), W = rl.data.w, H = rl.data.h, vw = W * RL_C + 1, vh = H * RL_C + 1;
      var x = (e.clientX - b.left) / b.width * vw - 0.5, y = (e.clientY - b.top) / b.height * vh - 0.5;
      var c = Math.floor(x / RL_C), r = Math.floor(y / RL_C);
      return (c < 0 || c >= W || r < 0 || r >= H) ? -1 : r * W + c;
    }
    box.addEventListener('pointerdown', function (e) {
      if (e.button) return; var i = cellAt(e); if (i < 0) return;
      drag = true; try { box.setPointerCapture(e.pointerId); } catch (x) {}
      e.preventDefault(); RL.at(i);
    });
    box.addEventListener('pointermove', function (e) { if (!drag) return; var i = cellAt(e); if (i >= 0) RL.at(i); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) { box.addEventListener(ev, function () { drag = false; }); });
    box.addEventListener('keydown', function (e) {
      if (!rl.data || rl.revealed) return;
      var mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
      if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); RL.undo(); return; }
      if (!mv) return; e.preventDefault();
      var W = rl.data.w, head = rl.path[rl.path.length - 1], r = Math.floor(head / W) + mv[0], c = head % W + mv[1];
      if (r >= 0 && r < rl.data.h && c >= 0 && c < W) RL.at(r * W + c);
    });
    RL.newPuzzle();
  },
  setSize: function (s) { rl.n = s; RL.newPuzzle(); },
  setDiff: function (d) { rl.diff = d; RL.newPuzzle(); },
  newPuzzle: function () {
    var d = rlCreate(rl.n, rl.diff); if (!d) { banner($('rl-feedback'), 'Es konnte gerade kein Rätsel erzeugt werden – bitte noch einmal versuchen.', 'error'); return; }
    rl.data = d; rl.extras = []; rl.path = [d.s1[0] * d.w + d.s1[1]]; rl.revealed = false;
    banner($('rl-feedback'), ''); RL.render();
  },
  /* Feld i antippen oder überfahren: zurück zu einem Wegfeld kürzt den Weg, ein Feld in gerader Linie verlängert ihn */
  at: function (i) {
    if (rl.revealed || !rl.data) return;
    var d = rl.data, W = d.w, p = rl.path, k = p.indexOf(i), g = d.g1[0] * W + d.g1[1], changed = false;
    if (k >= 0) { if (k < p.length - 1) { p.length = k + 1; changed = true; } }
    else {
      var head = p[p.length - 1], hr = Math.floor(head / W), hc = head % W, ir = Math.floor(i / W), ic = i % W;
      if (hr !== ir && hc !== ic) return;
      var dr = Math.sign(ir - hr), dc = Math.sign(ic - hc), cur = head;
      while (cur !== i && cur !== g) {
        var nx = cur + dr * W + dc; if (p.indexOf(nx) >= 0) break;
        p.push(nx); cur = nx; changed = true;
      }
    }
    if (!changed) return;
    RL.render();
    var a = rlAnalyze(d, p);
    banner($('rl-feedback'), a.solved ? 'Geschafft! Beide Wege sind frei und erreichen ihr Ziel. Das Rätsel ist gelöst!' : '', 'success');
  },
  undo: function () { if (rl.revealed || rl.path.length < 2) return; rl.path.pop(); banner($('rl-feedback'), ''); RL.render(); },
  render: function () {
    var d = rl.data; if (!d) return;
    var W = d.w, H = d.h, C = RL_C, n = d.n, path = rl.revealed ? d.solution : rl.path, an = rlAnalyze(d, path), tw = an.tw, h = '';
    function ctr(i) { return [(i % W) * C + C / 2, Math.floor(i / W) * C + C / 2]; }
    var s = d.s1[0] * W + d.s1[1], g = d.g1[0] * W + d.g1[1], s2 = d.s2[0] * W + d.s2[1], g2 = d.g2[0] * W + d.g2[1];
    for (var i = 0; i < W * H; i++) {
      var r = Math.floor(i / W), c = i % W, wl = d.wall[r][c];
      h += '<rect class="rl-cell ' + (c < n ? 'rl-l' : 'rl-r') + (wl ? ' rl-wall' : '') + '" x="' + c * C + '" y="' + r * C + '" width="' + C + '" height="' + C + '"/>';
      if (wl) h += '<path class="rl-x" d="M' + (c * C + 2.6) + ' ' + (r * C + 2.6) + 'l' + (C - 5.2) + ' ' + (C - 5.2) + 'M' + (c * C + C - 2.6) + ' ' + (r * C + 2.6) + 'l' + (-(C - 5.2)) + ' ' + (C - 5.2) + '"/>';
    }
    for (var k = 0; k < path.length; k++) if (an.conf[path[k]] || (tw[path[k]] >= 0 && an.conf[tw[path[k]]])) {
      var pc = an.conf[path[k]] ? path[k] : -1, tc = tw[path[k]] >= 0 && an.conf[tw[path[k]]] ? tw[path[k]] : -1;
      [pc, tc].forEach(function (x) { if (x >= 0) h += '<rect class="rl-bad" x="' + (x % W) * C + '" y="' + Math.floor(x / W) * C + '" width="' + C + '" height="' + C + '"/>'; });
    }
    h += '<line class="rl-axis" x1="' + n * C + '" y1="0" x2="' + n * C + '" y2="' + H * C + '"/>';
    function line(cls, cells) { var pts = cells.map(function (x) { var q = ctr(x); return q[0] + ',' + q[1]; }); return pts.length > 1 ? '<polyline class="' + cls + '" points="' + pts.join(' ') + '"/>' : ''; }
    h += line('rl-line rl-pl', path);
    var tq = []; path.forEach(function (x) { if (tw[x] >= 0) tq.push(tw[x]); });
    h += line('rl-line rl-ql', tq);
    function mark(i, txt, cls) { var q = ctr(i); return '<circle class="rl-m ' + cls + '" cx="' + q[0] + '" cy="' + q[1] + '" r="3.7"/><text class="rl-mt" x="' + q[0] + '" y="' + (q[1] + 1.5) + '" text-anchor="middle">' + txt + '</text>'; }
    h += mark(s, 'S', 'rl-mp') + mark(g, 'Z', 'rl-mp') + mark(s2, 'S′', 'rl-mq') + mark(g2, 'Z′', 'rl-mq');
    var head = path[path.length - 1], hp = ctr(head);
    if (!rl.revealed && !an.solved) h += '<circle class="rl-head" cx="' + hp[0] + '" cy="' + hp[1] + '" r="2.1"/>';
    $('rl-board').innerHTML = '<svg class="rl-svg" viewBox="-0.5 -0.5 ' + (W * C + 1) + ' ' + (H * C + 1) + '" role="application" tabindex="0" aria-label="Rätslio-Spielfeld, ' + W + ' Spalten, ' + H + ' Zeilen. Mit den Pfeiltasten den Weg verlängern, mit der Rücktaste zurückgehen.">' + h + '</svg>';
    $('rl-badge').textContent = n + '×' + n + ' je Hälfte · ' + DIFFS[rl.diff];
    nxChips('rl-sizes', 'data-v', n); nxChips('rl-diffs', 'data-v', rl.diff); nxPersist();
  },
  check: function () {
    if (rl.revealed) return; var a = rlAnalyze(rl.data, rl.path);
    rsCheck('rl-feedback', a.nConf, 0, a.solved, 'Bisher kein Fehler – der Weg erreicht das Ziel Z aber noch nicht.', a.nConf ? 'Hindernis getroffen, Zwilling aus dem Feld gelaufen oder die Wege kreuzen sich.' : '');
  },
  hint: function () {
    if (rl.revealed) return; var sol = rl.data.solution, p = rl.path, m = 0;
    while (m < p.length && m < sol.length && p[m] === sol[m]) m++;
    if (p.length > m) { p.length = Math.max(1, m); RL.render(); banner($('rl-feedback'), 'Tipp: Ab Schritt ' + m + ' war der Weg falsch – er wurde bis hierhin gekürzt.', 'info'); return; }
    if (m >= sol.length) { RL.check(); return; }
    p.push(sol[m]); RL.render(); banner($('rl-feedback'), 'Tipp: Ein richtiger Schritt wurde ergänzt.', 'info');
  },
  reveal: function () { rl.revealed = !rl.revealed; RL.render(); banner($('rl-feedback'), rl.revealed ? 'Die einzige Lösung wird angezeigt.' : '', 'info'); },
  clear: function () { rl.path = [rl.data.s1[0] * rl.data.w + rl.data.s1[1]]; rl.revealed = false; banner($('rl-feedback'), ''); RL.render(); }
};
