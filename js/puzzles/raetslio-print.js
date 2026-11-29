/* ======================================================================
   Rätslio (Zwillingsweg): Zeichnen für den Druck
   Arbeitsblatt und Lösung als SVG (Millimeter), für Druckfenster, Heft und Verlauf.
   ====================================================================== */
'use strict';

function rlDraw(x, y, w, h, d, sol, only) {
  var W = d.w, H = d.h, n = d.n, cs = Math.min(w / W, (h - 6) / H), gw = cs * W, gh = cs * H, gx = x + (w - gw) / 2, o = [], tw = rlTwinMap(d);
  function ctr(i) { return [gx + (i % W) * cs + cs / 2, y + Math.floor(i / W) * cs + cs / 2]; }
  function line(cells, dash) {
    var pts = cells.map(function (i) { var q = ctr(i); return fnum(q[0]) + ',' + fnum(q[1]); });
    return pts.length > 1 ? '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + SOLINK + '" stroke-width="' + fnum(Math.max(0.5, cs * 0.17)) + '" stroke-linecap="round" stroke-linejoin="round"' + (dash ? ' stroke-dasharray="' + fnum(cs * 0.28) + ' ' + fnum(cs * 0.3) + '"' : '') + '/>' : '';
  }
  if (!only) {
    for (var r = 0; r < H; r++) for (var c = 0; c < W; c++) if (d.wall[r][c]) o.push('<rect x="' + fnum(gx + c * cs) + '" y="' + fnum(y + r * cs) + '" width="' + fnum(cs) + '" height="' + fnum(cs) + '" fill="#3a3f42"/>');
    for (var i = 1; i < W; i++) o.push('<path d="M' + fnum(gx + i * cs) + ' ' + fnum(y) + 'v' + fnum(gh) + '" stroke="#b9c2bd" stroke-width="0.18"/>');
    for (var j = 1; j < H; j++) o.push('<path d="M' + fnum(gx) + ' ' + fnum(y + j * cs) + 'h' + fnum(gw) + '" stroke="#b9c2bd" stroke-width="0.18"/>');
    o.push('<rect x="' + fnum(gx) + '" y="' + fnum(y) + '" width="' + fnum(gw) + '" height="' + fnum(gh) + '" fill="none" stroke="' + INK + '" stroke-width="0.5"/>');
    o.push('<path d="M' + fnum(gx + gw / 2) + ' ' + fnum(y - 0.8) + 'v' + fnum(gh + 1.6) + '" stroke="' + INK + '" stroke-width="0.45" stroke-dasharray="1.2 0.8"/>');
  }
  if (sol) {
    var P = d.solution, Q = []; P.forEach(function (k) { if (tw[k] >= 0) Q.push(tw[k]); });
    o.push(line(P, false), line(Q, true));
  }
  if (!only) {
    var fs = cs * 0.4, rr = cs * 0.33;
    [[d.s1, 'S', 0], [d.g1, 'Z', 0], [d.s2, 'S′', 1], [d.g2, 'Z′', 1]].forEach(function (m) {
      var q = ctr(m[0][0] * W + m[0][1]);
      o.push('<circle cx="' + fnum(q[0]) + '" cy="' + fnum(q[1]) + '" r="' + fnum(rr) + '" fill="' + (m[2] ? '#dfe3e1' : '#fff') + '" stroke="' + INK + '" stroke-width="0.4"' + (m[2] ? ' stroke-dasharray="0.8 0.5"' : '') + '/>');
      o.push(T(q[0], q[1] + fs * 0.35, m[1], fs, { a: 'middle', w: 700 }));
    });
    o.push(T(gx + gw / 2, y + gh + 4.6, 'Du: S → Z · Zwilling (spiegelverkehrt): S′ → Z′', 2.6, { a: 'middle', fill: MUTED }));
  }
  return o.join('');
}
