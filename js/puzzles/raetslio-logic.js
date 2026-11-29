/* ======================================================================
   Rätslio (Wippe): Logik
   Jede Zeile ist eine Wippe mit einem Drehpunkt (unter einer Zelle oder zwischen zwei Zellen).
   Regeln: Zahlen von 1 bis n+1, in jeder Zeile und Spalte höchstens einmal (je Zeile und Spalte fehlt also genau eine Zahl).
   Jede Zeile muss im Gleichgewicht sein: Summe aus Zahl × Abstand zum Drehpunkt links = rechts.
   Drehpunkt f wird in halben Zellen gezählt (0 = Mitte der ersten Zelle, 1 = zwischen Zelle 1 und 2, 2 = Mitte der zweiten Zelle …).
   Drehmoment einer Zeile: Summe über c von (2c − f) · Zahl = 0.
   ====================================================================== */
'use strict';

var RL_SIZES = [4, 5, 6, 7];
var RL_FILL = [0.62, 0.5, 0.4, 0.32];
var rlCache = {};
/* Alle geordneten Auswahlen von n verschiedenen Zahlen aus 1..n+1, nach Drehpunkt sortiert (nur Zeilen, die im Gleichgewicht sein können) */
function rlBuckets(n) {
  if (rlCache[n]) return rlCache[n];
  var m = n + 1, buckets = {}, a = [], used = [];
  for (var i = 0; i <= m; i++) used.push(false);
  (function rec(sum, tot) {
    if (a.length === n) {
      if (tot && (2 * sum) % tot === 0) { var f = (2 * sum) / tot; (buckets[f] = buckets[f] || []).push(a.slice()); }
      return;
    }
    for (var v = 1; v <= m; v++) if (!used[v]) { used[v] = true; a.push(v); rec(sum + (a.length - 1) * v, tot + v); a.pop(); used[v] = false; }
  })(0, 0);
  rlCache[n] = buckets; return buckets;
}
function rlTorque(row, f) { var t = 0; for (var c = 0; c < row.length; c++) t += (2 * c - f) * row[c]; return t; }
/* Zählt Lösungen (höchstens limit). giv: Matrix mit 0 = leer. fr: Drehpunkte je Zeile. */
function rlCount(n, giv, fr, limit) {
  var B = rlBuckets(n), cand = [], r, c;
  for (r = 0; r < n; r++) {
    var list = (B[fr[r]] || []).filter(function (p) { for (var q = 0; q < n; q++) if (giv[r][q] && giv[r][q] !== p[q]) return false; return true; });
    if (!list.length) return 0;
    cand.push(list);
  }
  var order = nRange(n).sort(function (x, y) { return cand[x].length - cand[y].length; }), used = [], count = 0, steps = 0;
  for (c = 0; c < n; c++) used.push(0);
  (function rec(k) {
    if (count >= limit || steps > 4e6) return;
    if (k === n) { count++; return; }
    var list = cand[order[k]];
    for (var i = 0; i < list.length; i++) {
      var p = list[i], ok = true; steps++;
      for (var q = 0; q < n; q++) if (used[q] & (1 << p[q])) { ok = false; break; }
      if (!ok) continue;
      for (q = 0; q < n; q++) used[q] |= 1 << p[q];
      rec(k + 1);
      for (q = 0; q < n; q++) used[q] &= ~(1 << p[q]);
      if (count >= limit) return;
    }
  })(0);
  return count;
}
function rlCreate(n, diff) {
  var B = rlBuckets(n), keys = Object.keys(B), all = [], sol, fr, tries = 0, r, c;
  keys.forEach(function (k) { B[k].forEach(function (p) { all.push([p, +k]); }); });
  /* Lösung: Zeilen so wählen, dass jede Zahl in jeder Spalte höchstens einmal vorkommt */
  for (;;) {
    sol = []; fr = []; var used = []; for (c = 0; c < n; c++) used.push(0);
    for (r = 0; r < n; r++) {
      var ok = false;
      for (var t = 0; t < 1500 && !ok; t++) {
        var e = all[rnd(all.length)], p = e[0], good = true;
        for (c = 0; c < n; c++) if (used[c] & (1 << p[c])) { good = false; break; }
        if (good) { for (c = 0; c < n; c++) used[c] |= 1 << p[c]; sol.push(p.slice()); fr.push(e[1]); ok = true; }
      }
      if (!ok) break;
    }
    if (sol.length === n) break;
    if (++tries > 5000) throw new Error('rl');
  }
  var N2 = n * n, target = Math.max(n, Math.round(N2 * RL_FILL[Math.min(3, diff)])), giv = copyM(sol), order = shuf(nRange(N2)), keep = N2;
  for (var k = 0; k < order.length && keep > target; k++) {
    var rr = Math.floor(order[k] / n), cc = order[k] % n, v = giv[rr][cc];
    giv[rr][cc] = 0;
    if (rlCount(n, giv, fr, 2) === 1) keep--; else giv[rr][cc] = v;
  }
  return { n: n, solution: sol, fulcrum: fr, givens: giv };
}
/* vals: Matrix (0 = leer). Ergebnis: Konflikte, Zeilenmomente, gelöst? */
function rlAnalyze(vals, fr, n) {
  var conf = {}, rowT = [], empty = 0, bad = 0, r, c, seen;
  for (r = 0; r < n; r++) {
    seen = {};
    for (c = 0; c < n; c++) {
      var v = vals[r][c];
      if (!v) { empty++; continue; }
      if (v < 1 || v > n + 1) conf[r + ',' + c] = 1;
      if (seen[v] !== undefined) { conf[r + ',' + c] = 1; conf[r + ',' + seen[v]] = 1; } else seen[v] = c;
    }
  }
  for (c = 0; c < n; c++) {
    seen = {};
    for (r = 0; r < n; r++) {
      var w = vals[r][c];
      if (!w) continue;
      if (seen[w] !== undefined) { conf[r + ',' + c] = 1; conf[seen[w] + ',' + c] = 1; } else seen[w] = r;
    }
  }
  for (r = 0; r < n; r++) {
    var full = true; for (c = 0; c < n; c++) if (!vals[r][c]) full = false;
    var t = full ? rlTorque(vals[r], fr[r]) : null;
    rowT.push(t); if (full && t !== 0) bad++;
  }
  return { conf: conf, nConf: Object.keys(conf).length, rowT: rowT, empty: empty, badRows: bad, solved: !empty && !Object.keys(conf).length && !bad };
}
