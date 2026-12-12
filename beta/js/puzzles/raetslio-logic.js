/* ======================================================================
   Rätslio (Zwillingsweg): Logik
   Erzeugen, Lösen (Eindeutigkeit zählen) und Prüfen. Keine Oberfläche in dieser Datei.

   Das Feld ist 2n Spalten breit und n Zeilen hoch: links die Hälfte des Spielers, rechts die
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

/* Feld des Zwillings zu einer Feldnummer des Spielers (−1: außerhalb des Felds) */
function rlTwinMap(d) {
  var W = d.w, H = d.h, dr = d.s2[0] - d.s1[0], tw = new Int32Array(W * H);
  for (var i = 0; i < W * H; i++) {
    var r = Math.floor(i / W), c = i % W, tr = r + dr, tc = d.s2[1] - (c - d.s1[1]);
    tw[i] = (tr < 0 || tr >= H || tc < 0 || tc >= W) ? -1 : tr * W + tc;
  }
  return tw;
}

/* Zählt alle gültigen Wege (höchstens limit). Rückgabe: { count, aborted, path } */
function rlSolve(d, limit, budget) {
  var W = d.w, H = d.h, N = W * H, wall = new Uint8Array(N), occ = new Uint8Array(N), tw = rlTwinMap(d), i, r, c;
  for (r = 0; r < H; r++) for (c = 0; c < W; c++) wall[r * W + c] = d.wall[r][c] ? 1 : 0;
  var s = d.s1[0] * W + d.s1[1], g = d.g1[0] * W + d.g1[1], ts = tw[s];
  var res = { count: 0, aborted: false, path: null }, nodes = 0, stack = [s];
  if (ts < 0 || ts === s || wall[s] || wall[ts]) return res;
  occ[s] = 1; occ[ts] = 1;
  var seen = new Int32Array(N), stamp = 0, q = new Int32Array(N);
  function reach(from) { /* ist das Ziel noch erreichbar (ohne die Regel des Zwillings)? */
    stamp++; var h = 0, t = 0; q[t++] = from; seen[from] = stamp;
    while (h < t) {
      var cur = q[h++], cr = Math.floor(cur / W), cc = cur % W;
      if (cur === g) return true;
      var nb = [cr > 0 ? cur - W : -1, cr < H - 1 ? cur + W : -1, cc > 0 ? cur - 1 : -1, cc < W - 1 ? cur + 1 : -1];
      for (var k = 0; k < 4; k++) { var x = nb[k]; if (x >= 0 && seen[x] !== stamp && !wall[x] && (!occ[x] || x === g)) { seen[x] = stamp; q[t++] = x; } }
    }
    return false;
  }
  function dfs(cur) {
    if (res.count >= limit || res.aborted) return;
    var cr = Math.floor(cur / W), cc = cur % W, nb = [cr > 0 ? cur - W : -1, cr < H - 1 ? cur + W : -1, cc > 0 ? cur - 1 : -1, cc < W - 1 ? cur + 1 : -1];
    for (var k = 0; k < 4; k++) {
      var x = nb[k]; if (x < 0 || wall[x] || occ[x]) continue;
      var t = tw[x]; if (t < 0 || t === x || wall[t] || occ[t]) continue;
      if (x === g) { res.count++; if (!res.path) res.path = stack.concat([x]); if (res.count >= limit) return; continue; }
      if (++nodes > budget) { res.aborted = true; return; }
      occ[x] = 1; occ[t] = 1; stack.push(x);
      if (reach(x)) dfs(x);
      stack.pop(); occ[x] = 0; occ[t] = 0;
      if (res.count >= limit || res.aborted) return;
    }
  }
  dfs(s);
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

/* Baut den Datensatz aus der Menge nutzbarer Felder U (linke Hälfte, Feldnummern der Hälfte).
   sides[x]: 0 = Hindernis nur links, 1 = nur rechts, 2 = auf beiden Seiten (für Felder außerhalb von U) */
function rlBuild(n, U, sides, s1, g1, path) {
  var W = 2 * n, wall = [], r, c;
  for (r = 0; r < n; r++) { wall.push(new Array(W).fill(0)); }
  for (r = 0; r < n; r++) for (c = 0; c < n; c++) {
    var x = r * n + c; if (U[x]) continue;
    var m = sides ? sides[x] : 2;
    if (m === 0 || m === 2) wall[r][c] = 1;
    if (m === 1 || m === 2) wall[r][W - 1 - c] = 1;
  }
  return { n: n, w: W, h: n, wall: wall, s1: [Math.floor(s1 / n), s1 % n], g1: [Math.floor(g1 / n), g1 % n],
    s2: [Math.floor(s1 / n), W - 1 - (s1 % n)], g2: [Math.floor(g1 / n), W - 1 - (g1 % n)],
    solution: path.map(function (x) { return Math.floor(x / n) * W + (x % n); }) };
}

function rlCreate(n, diff) {
  var best = null, t0 = Date.now(), W = 2 * n, tmax = 800 + n * 80, budget = n > 12 ? 7000 : 30000;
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
      var cnt = rlSolve(rlBuild(n, U, null, s, g, path), 2, budget);
      if (cnt.count === 1 && !cnt.aborted) used++; else { U[pick] = 0; bad[pick] = 1; }
    }
    var sides = new Uint8Array(n * n); for (var y = 0; y < n * n; y++) sides[y] = [0, 1, 2, 2][rnd(4)];
    var d = rlBuild(n, U, sides, s, g, path), differ = 0;
    for (var rr = 0; rr < n; rr++) for (var cc = 0; cc < n; cc++) if (d.wall[rr][cc] !== d.wall[rr][W - 1 - cc]) differ++;
    if (differ < Math.max(2, Math.round(n * n * 0.12))) continue;
    var chk = rlSolve(d, 2, 400000); if (chk.count !== 1 || chk.aborted) continue;
    if (used >= target || Date.now() - t0 > tmax || attempt > 40) return d;
    if (!best || used > best.used) best = { used: used, d: d };
  }
  return best ? best.d : null;
}

/* Prüft einen Weg (Feldnummern, beginnt beim Start). conf: Felder mit Regelverstoß */
function rlAnalyze(d, path) {
  var W = d.w, tw = rlTwinMap(d), conf = {}, inP = {}, i, nc = 0;
  path.forEach(function (x) { inP[x] = true; });
  path.forEach(function (x) {
    var r = Math.floor(x / W), c = x % W, q = tw[x];
    if (d.wall[r][c]) conf[x] = true;
    if (q < 0) conf[x] = true;
    else {
      var qr = Math.floor(q / W), qc = q % W;
      if (d.wall[qr][qc]) { conf[x] = true; conf[q] = true; }
      if (inP[q]) { conf[x] = true; conf[q] = true; }
    }
  });
  for (i in conf) nc++;
  var g = d.g1[0] * W + d.g1[1], s = d.s1[0] * W + d.s1[1];
  return { conf: conf, nConf: nc, tw: tw, len: path.length - 1, solved: path.length > 1 && path[0] === s && path[path.length - 1] === g && nc === 0 };
}
