/* ======================================================================
   Rätslio (Zwillingsweg): Logik
   Erzeugen, Lösen (Eindeutigkeit zählen) und Prüfen. Keine Oberfläche in dieser Datei.

   Das Feld ist 2n Spalten breit (mit der Option „Drei Zwillinge“ 3n) und n Zeilen hoch: links die Hälfte des Spielers, rechts die
   gespiegelte Hälfte des Zwillings. Der Spieler zeichnet einen Weg von S (Start) nach Z (Ziel).
   Der Zwilling läuft jeden Schritt gleichzeitig mit vertauschten Richtungen (links ↔ rechts,
   oben und unten bleiben): Zeichnet der Spieler einen Schritt nach rechts, geht der Zwilling nach links.
   Regeln: Kein Feld des Wegs darf ein Hindernis sein (für den Spieler links, für den Zwilling rechts),
   beide Wege bleiben im Feld, kein Feld darf von beiden Wegen belegt sein (sie kreuzen sich nicht)
   und kein Weg läuft über sich selbst. Die Hindernisse beider Hälften sind verschieden.
   Datensatz: { n, w, h, wall[h][w] (1 = Hindernis), s1, g1, s2, g2 ([Zeile, Spalte]), solution[Feldnummern] }
   Feldnummer = Zeile * w + Spalte.
   ====================================================================== */
'use strict';

var RL_SIZES = [5, 6, 8, 10, 12, 15, 18];
var RL_FRAC = [0.3, 0.55, 0.8, 1]; /* Anteil der nutzbaren Felder je Schwierigkeit */

/* Optionen (alle freiwillig, in den Rätsel-Einstellungen):
   vflip  = Zwilling 1 spiegelt auch oben/unten (Punktspiegelung)
   must   = Pflichtfelder (★) müssen auf dem Weg des Spielers liegen
   triple = dritte Hälfte mit zweitem Zwilling (hoch ↔ runter vertauscht, links/rechts wie der Spieler)
   Es gibt immer mehrere mögliche Lösungen, jeder gültige Weg gilt. */

/* Ältere gespeicherte Rätsel (nur ein Zwilling, ohne Optionen) auf das neue Format bringen */
function rlNorm(d) {
  if (d.twins) return d;
  d.k = 2; d.twins = [{ sx: -1, sy: 1, s: d.s2, g: d.g2 }];
  d.opts = d.opts || { vflip: false, must: false, triple: false }; d.must = d.must || [];
  return d;
}

/* Felder der Zwillinge zu jedem Feld des Spielers (−1: außerhalb des Felds). Ein Eintrag je Zwilling. */
function rlTwinMaps(d) {
  rlNorm(d);
  var W = d.w, H = d.h, out = [];
  d.twins.forEach(function (t) {
    var m = new Int32Array(W * H);
    for (var i = 0; i < W * H; i++) {
      var r = Math.floor(i / W), c = i % W, tr = t.s[0] + t.sy * (r - d.s1[0]), tc = t.s[1] + t.sx * (c - d.s1[1]);
      m[i] = (tr < 0 || tr >= H || tc < 0 || tc >= W) ? -1 : tr * W + tc;
    }
    out.push(m);
  });
  return out;
}
function rlTwinMap(d) { return rlTwinMaps(d)[0]; }

/* Zählt gültige Wege (höchstens limit). Mit prefix: nur Wege, die so beginnen (für Tipps).
   Rückgabe: { count, aborted, path } */
function rlSolve(d, limit, budget, prefix) {
  rlNorm(d);
  var W = d.w, H = d.h, N = W * H, K = d.twins.length, wall = new Uint8Array(N), occ = new Uint8Array(N), pv = new Uint8Array(N), tms = rlTwinMaps(d), i, r, c;
  for (r = 0; r < H; r++) for (c = 0; c < W; c++) wall[r * W + c] = d.wall[r][c] ? 1 : 0;
  var s = d.s1[0] * W + d.s1[1], g = d.g1[0] * W + d.g1[1], must = d.must || [], isMust = new Uint8Array(N), mustN = must.length, got = 0;
  must.forEach(function (x) { isMust[x] = 1; });
  var res = { count: 0, aborted: false, path: null }, nodes = 0, stack = [s];
  function place(x) { /* Felder, die der Schritt auf x belegt (Spieler + Zwillinge), oder null */
    if (wall[x] || occ[x]) return null;
    var cells = [x], j, k;
    for (j = 0; j < K; j++) {
      var t = tms[j][x]; if (t < 0 || wall[t] || occ[t]) return null;
      for (k = 0; k < cells.length; k++) if (cells[k] === t) return null;
      cells.push(t);
    }
    return cells;
  }
  var cs = place(s); if (!cs) return res;
  cs.forEach(function (x) { occ[x] = 1; }); pv[s] = 1; if (isMust[s]) got++;
  if (prefix && prefix.length > 1) {
    for (i = 1; i < prefix.length; i++) {
      var pc = place(prefix[i]); if (!pc) return res;
      pc.forEach(function (x) { occ[x] = 1; }); pv[prefix[i]] = 1; stack.push(prefix[i]); if (isMust[prefix[i]]) got++;
    }
  }
  var last = stack[stack.length - 1];
  if (last === g) { if (got === mustN) { res.count = 1; res.path = stack.slice(); } return res; }
  var seen = new Int32Array(N), stamp = 0, q = new Int32Array(N);
  function reach(from) { /* Ziel und alle noch offenen Pflichtfelder erreichbar (ohne die Zwillingsregel)? */
    stamp++; var h = 0, t = 0; q[t++] = from; seen[from] = stamp;
    while (h < t) {
      var cur = q[h++], cr = Math.floor(cur / W), cc = cur % W;
      if (cur === g) continue;
      var nb = [cr > 0 ? cur - W : -1, cr < H - 1 ? cur + W : -1, cc > 0 ? cur - 1 : -1, cc < W - 1 ? cur + 1 : -1];
      for (var k = 0; k < 4; k++) { var x = nb[k]; if (x >= 0 && seen[x] !== stamp && !wall[x] && (!occ[x] || x === g)) { seen[x] = stamp; q[t++] = x; } }
    }
    if (seen[g] !== stamp) return false;
    for (var m = 0; m < mustN; m++) if (!pv[must[m]] && seen[must[m]] !== stamp) return false;
    return true;
  }
  function dfs(cur) {
    if (res.count >= limit || res.aborted) return;
    var cr = Math.floor(cur / W), cc = cur % W, nb = [cr > 0 ? cur - W : -1, cr < H - 1 ? cur + W : -1, cc > 0 ? cur - 1 : -1, cc < W - 1 ? cur + 1 : -1];
    for (var k = 0; k < 4; k++) {
      var x = nb[k]; if (x < 0) continue;
      var cells = place(x); if (!cells) continue;
      if (x === g) { if (got === mustN) { res.count++; if (!res.path) res.path = stack.concat([x]); if (res.count >= limit) return; } continue; }
      if (++nodes > budget) { res.aborted = true; return; }
      cells.forEach(function (y) { occ[y] = 1; }); stack.push(x); pv[x] = 1; if (isMust[x]) got++;
      if (reach(x)) dfs(x);
      stack.pop(); pv[x] = 0; if (isMust[x]) got--; cells.forEach(function (y) { occ[y] = 0; });
      if (res.count >= limit || res.aborted) return;
    }
  }
  if (reach(last)) dfs(last);
  return res;
}

/* Zufälliger Weg in der linken Hälfte von s nach g (Zufalls-Tiefensuche), ohne Abkürzungen */
function rlRandomPath(n, s, g, minLen, maxLen) {
  var vis = new Uint8Array(n * n), path = [s], steps = 0, cap = 4000 + n * n * 60;
  vis[s] = 1;
  function go(cur) {
    if (++steps > cap) return false;
    if (cur === g) return path.length >= minLen && path.length <= maxLen;
    var r = Math.floor(cur / n), c = cur % n, nb = shuf([[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]);
    for (var k = 0; k < 4; k++) {
      var rr = nb[k][0], cc = nb[k][1]; if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
      var x = rr * n + cc; if (vis[x]) continue;
      /* kein Feld darf ein früheres Wegfeld außer dem Vorgänger berühren (sonst gäbe es eine Abkürzung) */
      var touch = 0; if (rr > 0 && vis[x - n]) touch++; if (rr < n - 1 && vis[x + n]) touch++; if (cc > 0 && vis[x - 1]) touch++; if (cc < n - 1 && vis[x + 1]) touch++;
      if (touch > 1) continue;
      vis[x] = 1; path.push(x);
      if (go(x)) return true;
      path.pop(); vis[x] = 0;
      if (steps > cap) return false;
    }
    return false;
  }
  return go(s) ? path.slice() : null;
}

/* Baut den Datensatz aus der Menge nutzbarer Felder U (Hälfte des Spielers, Feldnummern der Hälfte).
   cfg: Zwillinge [{sx, sy}] (sx/sy = −1: diese Richtung ist vertauscht). Der Zwilling j liegt in Hälfte j+1.
   masks[x] (nur Felder außerhalb von U): Bit 0 = Hindernis beim Spieler, Bit j+1 = beim Zwilling j; ohne masks überall. */
function rlBuild(n, cfg, U, masks, s1, g1, path) {
  var K = cfg.length + 1, W = K * n, wall = [], r, c, j, full = (1 << K) - 1;
  for (r = 0; r < n; r++) wall.push(new Array(W).fill(0));
  function img(x, j) { var rr = Math.floor(x / n), cc = x % n, t = cfg[j]; return [t.sy < 0 ? n - 1 - rr : rr, (j + 1) * n + (t.sx < 0 ? n - 1 - cc : cc)]; }
  for (r = 0; r < n; r++) for (c = 0; c < n; c++) {
    var x = r * n + c; if (U[x]) continue;
    var m = masks ? masks[x] : full;
    if (m & 1) wall[r][c] = 1;
    for (j = 0; j < cfg.length; j++) if (m & (2 << j)) { var qq = img(x, j); wall[qq[0]][qq[1]] = 1; }
  }
  var twins = cfg.map(function (t, j) { return { sx: t.sx, sy: t.sy, s: img(s1, j), g: img(g1, j) }; });
  return { n: n, w: W, h: n, k: K, wall: wall, s1: [Math.floor(s1 / n), s1 % n], g1: [Math.floor(g1 / n), g1 % n],
    s2: twins[0].s, g2: twins[0].g, twins: twins, must: [], opts: { vflip: false, must: false, triple: false },
    solution: path.map(function (x) { return Math.floor(x / n) * W + (x % n); }) };
}

function rlCreate(n, diff, opts) {
  opts = opts || {};
  var o = { vflip: !!opts.vflip, must: !!opts.must, triple: !!opts.triple };
  var cfg = [{ sx: -1, sy: o.vflip ? -1 : 1 }]; if (o.triple) cfg.push({ sx: 1, sy: -1 });
  var K = cfg.length + 1, full = (1 << K) - 1, pFull = K === 2 ? 0.5 : 0.3, cap = o.must ? 12 : 3;
  var best = null, t0 = Date.now(), tmax = 800 + n * 80 * (K - 1), budget = n > 12 ? 7000 : 30000;
  for (var attempt = 0; attempt < 200 && (!best || Date.now() - t0 < tmax); attempt++) {
    var s = rnd(n * n), g = rnd(n * n);
    if (Math.abs(Math.floor(s / n) - Math.floor(g / n)) + Math.abs(s % n - g % n) < n - 1) continue;
    var minLen = Math.max(n, Math.min(2 * n - 1 + diff * n, Math.floor(n * n * 0.35)) - Math.floor(attempt / 6)), path = rlRandomPath(n, s, g, minLen, Math.floor(n * n * 0.7)); if (!path) continue;
    var U = new Uint8Array(n * n); path.forEach(function (x) { U[x] = 1; });
    var target = Math.max(path.length, Math.round(RL_FRAC[diff] * n * n)), used = path.length, bad = new Uint8Array(n * n), guard = 0;
    while (used < target && guard++ < n * n * 3 && Date.now() - t0 < tmax) {
      var cand = [];
      for (var x = 0; x < n * n; x++) {
        if (U[x] || bad[x]) continue; var r = Math.floor(x / n), c = x % n;
        if ((r > 0 && U[x - n]) || (r < n - 1 && U[x + n]) || (c > 0 && U[x - 1]) || (c < n - 1 && U[x + 1])) cand.push(x);
      }
      if (!cand.length) break;
      var pick = cand[rnd(cand.length)]; U[pick] = 1;
      /* Mehrere Lösungen sind erlaubt, aber nicht beliebig viele (sonst gäbe es kaum Hindernisse) */
      var cnt = rlSolve(rlBuild(n, cfg, U, null, s, g, path), cap + 1, budget);
      if (cnt.count >= 1 && cnt.count <= cap && !cnt.aborted) used++; else { U[pick] = 0; bad[pick] = 1; }
    }
    var masks = new Uint8Array(n * n), differ = 0;
    for (var y = 0; y < n * n; y++) if (!U[y]) { masks[y] = Math.random() < pFull ? full : rnd(full - 1) + 1; if (masks[y] !== full) differ++; }
    if (differ < Math.max(2, Math.round(n * n * 0.12))) continue;
    var d = rlBuild(n, cfg, U, masks, s, g, path); d.opts = o;
    var chk = rlSolve(d, cap + 1, K === 2 ? (n > 12 ? 80000 : 400000) : 250000); if (chk.count < 1 || chk.count > cap || chk.aborted) continue;
    if (!rlAnalyze(d, d.solution).solved) continue;
    if (o.must) { /* Pflichtfelder: Felder der gespeicherten Lösung (ohne Start und Ziel), so bleibt das Rätsel lösbar */
      var cd = d.solution.slice(1, -1).map(function (v, i) { return [Math.random(), v]; }).sort(function (a, b) { return a[0] - b[0]; });
      var mc = Math.min(cd.length, Math.max(1 + diff, Math.round(n * (diff + 1) / 5)));
      d.must = cd.slice(0, mc).map(function (e) { return e[1]; }).sort(function (a, b) { return a - b; });
    }
    if (used >= target || Date.now() - t0 > tmax || attempt > 40) return d;
    if (!best || used > best.used) best = { used: used, d: d };
  }
  return best ? best.d : null;
}

/* Prüft einen Weg (Feldnummern, beginnt beim Start). conf: Felder mit Regelverstoß */
function rlAnalyze(d, path) {
  rlNorm(d);
  var W = d.w, tms = rlTwinMaps(d), conf = {}, occ = {}, inP = {}, i, nc = 0;
  path.forEach(function (x) { inP[x] = true; });
  path.forEach(function (x) {
    var cells = [x]; tms.forEach(function (m) { cells.push(m[x]); });
    cells.forEach(function (cell, j) {
      if (cell < 0) { conf[x] = true; return; }
      if (d.wall[Math.floor(cell / W)][cell % W]) { conf[cell] = true; conf[x] = true; }
      if (occ[cell] !== undefined && occ[cell] !== j) { conf[cell] = true; conf[x] = true; }
      occ[cell] = j;
    });
  });
  for (i in conf) nc++;
  var g = d.g1[0] * W + d.g1[1], s = d.s1[0] * W + d.s1[1], miss = (d.must || []).filter(function (m) { return !inP[m]; }).length;
  var atGoal = path.length > 1 && path[0] === s && path[path.length - 1] === g;
  return { conf: conf, nConf: nc, tw: tms[0], tms: tms, len: path.length - 1, atGoal: atGoal, mustMiss: miss, solved: atGoal && nc === 0 && miss === 0 };
}
