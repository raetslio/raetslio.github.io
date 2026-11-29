/* Eindeutigkeit der erzeugten Raetsel (kleine Groessen, schnell). Die Raetsel werden mit dem echten
   Generator der Seite erzeugt und mit unabhaengig geschriebenen Loesern nachgezaehlt. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { assertUnique, ctx, G, countSudoku, countBx, countHitori, countMagic, countWall } = require('./lib/puzzle-lib.js');
/* ---------- Sudoku ---------- */
test('Sudoku: jedes erzeugte Raetsel hat genau eine Loesung (alle Stufen, Groessen 4, 6, 9, 12)', () => {
  const diffs = Object.keys(G('DIFF_CONFIG'));
  const sizes = [[4, 2, 2, 3], [6, 2, 3, 3], [9, 3, 3, 3], [12, 3, 4, 1]];
  for (const [n, sr, sc, times] of sizes) for (const d of diffs) for (let i = 0; i < times; i++) {
    const p = ctx.createSudokuPuzzleData(n, sr, sc, d);
    assertUnique(assert, countSudoku(p.givens, n, sr, sc, 2), `Sudoku ${n}x${n} (${d}) ist nicht eindeutig`);
    assert.ok(ctx.sudokuRulesOk(p.solution, n, sr, sc), 'gespeicherte Loesung verletzt die Regeln');
  }
});
test('Sudoku: Regelpruefung akzeptiert jede gueltige Loesung, lehnt Fehler ab', () => {
  const p = ctx.createSudokuPuzzleData(4, 2, 2, Object.keys(G('DIFF_CONFIG'))[0]);
  assert.ok(ctx.sudokuRulesOk(p.solution, 4, 2, 2));
  const bad = p.solution.map((r) => r.slice()); bad[0][0] = bad[0][1];
  assert.ok(!ctx.sudokuRulesOk(bad, 4, 2, 2));
  const holes = p.solution.map((r) => r.slice()); holes[2][2] = 0;
  assert.ok(!ctx.sudokuRulesOk(holes, 4, 2, 2));
});

/* ---------- Binoxxo ---------- */
test('Binoxxo: jedes erzeugte Raetsel hat genau eine Loesung (alle Stufen, Groessen 6, 8, 10)', () => {
  for (const n of [6, 8, 10]) for (let d = 0; d < 4; d++) for (let i = 0; i < 2; i++) {
    const p = ctx.bxCreate(n, d);
    assert.ok(p, `Binoxxo ${n} konnte nicht erzeugt werden`);
    assertUnique(assert, countBx(p.givens, n, 2), `Binoxxo ${n} (Stufe ${d}) ist nicht eindeutig`);
    assert.ok(ctx.bxValidFull(p.solution, n));
  }
});
test('Binoxxo: Regelpruefung', () => {
  const p = ctx.bxCreate(6, 0);
  assert.ok(ctx.bxValidFull(p.solution, 6));
  const bad = p.solution.map((r) => r.slice()); bad[0][0] = 1 - bad[0][0];
  assert.ok(!ctx.bxValidFull(bad, 6));
  assert.ok(!ctx.bxValidFull(p.givens, 6) || p.givens.every((r) => r.every((x) => x >= 0)));
});

/* ---------- Hitori ---------- */
test('Hitori: jedes erzeugte Raetsel hat genau eine Loesung', () => {
  for (const [n, d] of [[5, 0], [5, 2], [6, 1], [6, 3]]) {
    const p = ctx.htCreate(n, d);
    assertUnique(assert, countHitori(p.grid, n, 2), `Hitori ${n}x${n} (Stufe ${d}) ist nicht eindeutig`);
    const st = p.solution.map((r) => r.map((x) => (x ? 1 : 0)));
    assert.ok(ctx.htAnalyze(p.grid, st, n).solved, 'gespeicherte Loesung wird von der Pruefung nicht akzeptiert');
  }
});

/* ---------- Magisches Quadrat ---------- */
test('Magisches Quadrat: jedes erzeugte Raetsel hat genau eine Loesung (3x3, 4x4)', () => {
  for (const n of [3, 4]) for (let d = 0; d < 4; d++) {
    const p = ctx.mgCreate(n, d);
    assertUnique(assert, countMagic(p.givens, n, 2), `Magisches Quadrat ${n}x${n} (Stufe ${d}) ist nicht eindeutig`);
    assert.ok(ctx.mgAnalyze(p.solution, n).solved);
  }
});

/* ---------- Zahlenmauer ---------- */
test('Zahlenmauer: jedes erzeugte Raetsel hat genau eine Loesung (alle Rechenarten)', () => {
  for (const op of ['plus', 'minus', 'mal', 'geteilt']) for (let d = 0; d < 4; d++) {
    const p = ctx.mwCreate(4, d, op);
    assertUnique(assert, countWall(op, p.cells, p.given, 2), `Zahlenmauer (${op}, Stufe ${d}) ist nicht eindeutig`);
    const e = p.cells.map((r, i) => r.map((v) => v));
    assert.ok(ctx.mwAnalyze(op, e).solved);
  }
});

/* ---------- Raetslio (Zwillingsweg) ---------- */
/* Unabhaengiger Zaehler: gleiche Regeln, aber Koordinaten statt Feldnummern und ohne Abkuerzungen/Pruning */
function countRaetslio(d, limit) {
  const { h, w, wall } = d, dr = d.s2[0] - d.s1[0];
  const twin = ([r, c]) => [r + dr, d.s2[1] - (c - d.s1[1])];
  const key = ([r, c]) => r * w + c, ok = ([r, c]) => r >= 0 && r < h && c >= 0 && c < w && !wall[r][c];
  const used = new Set([key(d.s1), key(d.s2)]);
  let count = 0;
  (function go(cur) {
    if (count >= limit) return;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const p = [cur[0] + a, cur[1] + b], q = twin(p);
      if (!ok(p) || !ok(q) || used.has(key(p)) || used.has(key(q)) || key(p) === key(q)) continue;
      if (p[0] === d.g1[0] && p[1] === d.g1[1]) { count++; continue; }
      used.add(key(p)); used.add(key(q)); go(p); used.delete(key(p)); used.delete(key(q));
    }
  })(d.s1);
  return count;
}
test('Raetslio: jedes erzeugte Raetsel hat genau eine Loesung (alle Groessen und Stufen)', () => {
  for (const n of [4, 5, 6, 7, 8]) for (let df = 0; df < 4; df++) {
    const d = ctx.rlCreate(n, df);
    assert.ok(d, `Raetslio ${n} (Stufe ${df}) konnte nicht erzeugt werden`);
    assert.equal(countRaetslio(d, 2), 1, `Raetslio ${n}x${n} (Stufe ${df}) ist nicht eindeutig`);
    assert.ok(ctx.rlAnalyze(d, d.solution).solved, 'gespeicherte Loesung wird von der Pruefung nicht akzeptiert');
    /* beide Haelften haben verschiedene Hindernisse */
    let diff = 0; for (let r = 0; r < d.h; r++) for (let c = 0; c < d.n; c++) if (d.wall[r][c] !== d.wall[r][d.w - 1 - c]) diff++;
    assert.ok(diff > 0, 'Hindernisse links und rechts sind gleich');
  }
});
test('Raetslio: Pruefung erkennt Hindernis, Kreuzung und fehlendes Ziel', () => {
  const d = ctx.rlCreate(5, 1), W = d.w, sol = d.solution;
  assert.ok(!ctx.rlAnalyze(d, sol.slice(0, -1)).solved, 'unvollstaendiger Weg gilt als geloest');
  const mid = { ...d, wall: d.wall.map((r) => r.slice()) };
  let wallCell = -1; for (let i = 0; i < d.h * W && wallCell < 0; i++) if (d.wall[Math.floor(i / W)][i % W] && i % W < d.n) wallCell = i;
  assert.ok(ctx.rlAnalyze(mid, sol.concat([wallCell])).nConf > 0, 'Hindernis wird nicht erkannt');
  const r0 = Math.floor(sol[0] / W), cross = [sol[0], r0 * W + d.n - 1, r0 * W + d.n];
  assert.ok(ctx.rlAnalyze(d, cross).nConf > 0, 'Ueberschreiten der Mittellinie (Kreuzung) wird nicht erkannt');
});
