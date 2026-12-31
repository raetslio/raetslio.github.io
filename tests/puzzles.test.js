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
/* Mehrere Loesungen sind erlaubt: jede gueltige Loesung zaehlt, die Pruefung nutzt die Regeln, nicht die gespeicherte Loesung */
test('Raetslio: erzeugte Raetsel sind loesbar (alle Stufen, mit und ohne Zusatzregeln)', () => {
  const combos = [{}, { vflip: true }, { must: true }, { vflip: true, must: true }];
  for (const o of combos) for (const n of [5, 8]) for (let df = 0; df < 4; df++) {
    const d = ctx.rlCreate(n, df, o);
    assert.ok(d, `Raetslio ${n} (Stufe ${df}, ${JSON.stringify(o)}) konnte nicht erzeugt werden`);
    assert.equal(d.k, 2);
    assert.ok(ctx.rlAnalyze(d, d.solution).solved, 'gespeicherte Loesung wird von der Pruefung nicht akzeptiert');
    const sv = ctx.rlSolve(d, 50, 400000);
    assert.ok(sv.count >= 1 && !sv.aborted, 'Loeser findet keine Loesung');
    assert.ok(ctx.rlAnalyze(d, sv.path).solved, 'vom Loeser gefundener Weg wird nicht akzeptiert');
    if (o.must) {
      assert.ok(d.must.length >= 1, 'keine Pflichtfelder');
      d.must.forEach((m) => assert.ok(d.solution.includes(m) && m !== d.solution[0] && m !== d.solution[d.solution.length - 1]));
      const missing = d.solution.filter((x) => !d.must.includes(x) && x !== d.solution[0] && x !== d.solution[d.solution.length - 1]);
      if (missing.length) assert.ok(!ctx.rlAnalyze({ ...d, must: [] }, d.solution).mustMiss);
    } else assert.equal(d.must.length, 0);
    /* Hindernisse unterscheiden sich zwischen den Haelften */
    let diff = 0; for (let r = 0; r < d.h; r++) for (let c = 0; c < d.n; c++) if (d.wall[r][c] !== d.wall[r][d.w - 1 - c]) diff++;
    assert.ok(diff > 0, 'Hindernisse links und rechts sind gleich');
  }
});
test('Raetslio: Pflichtfeld fehlt -> nicht geloest; Tipp-Fortsetzung und altes Format', () => {
  const d = ctx.rlCreate(6, 1, { must: true });
  const skipped = d.solution.slice(1, -1).find((x) => !d.must.includes(x));
  if (skipped !== undefined) { const alt = { ...d, must: d.must.concat([-1]) }; assert.ok(ctx.rlAnalyze(alt, d.solution).missing.includes(-1), 'fehlendes Pflichtfeld wird nicht gemeldet'); }
  assert.ok(ctx.rlAnalyze(d, d.solution).solved);
  const part = ctx.rlSolve(d, 1, 200000, d.solution.slice(0, 3));
  assert.ok(part.count === 1 && ctx.rlAnalyze(d, part.path).solved, 'Fortsetzung eines Weganfangs klappt nicht');
  const old = ctx.rlCreate(5, 1); const legacy = { n: old.n, w: old.w, h: old.h, wall: old.wall, s1: old.s1, g1: old.g1, s2: old.s2, g2: old.g2, solution: old.solution };
  assert.ok(ctx.rlAnalyze(legacy, legacy.solution).solved, 'Rätsel im alten Format werden nicht mehr erkannt');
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

/* ---------- Suchsel ---------- */
test('Suchsel: jedes Wort ist in allen 8 Richtungen nur auf einer Linie lesbar', () => {
  Object.assign(ctx, { appState: { ws: {} }, showWsFeedback() {}, hideWsFeedback() {} });
  require('node:vm').runInContext('renderWsAll = function () {}; showWsFeedback = hideWsFeedback = function () {};', ctx);
  const words = 'ROSE,ROSEN,LAGER,REGAL,OTTO,EI,AB,TOR,ROT,ANNA,NEST,EIS';
  for (let i = 0; i < 200; i++) {
    const ws = ctx.appState.ws = { size: 8 + (i % 5), wordsRaw: words, umlautDirect: false, dirs: { h: true, v: i % 2 === 0, d: i % 3 === 0, r: i % 4 === 0 } };
    ctx.generateWordSearch();
    const n = ws.size;
    for (const p of ws.placements) {
      const lines = new Set();
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) for (const dr of [-1, 0, 1]) for (const dc of [-1, 0, 1]) {
        if (!dr && !dc) continue;
        const cells = [];
        for (let k = 0; k < p.word.length && (ws.grid[r + dr * k] || [])[c + dc * k] === p.word[k]; k++) cells.push((r + dr * k) * n + c + dc * k);
        if (cells.length === p.word.length) lines.add(cells.sort((a, b) => a - b).join());
      }
      assert.equal(lines.size, 1, `${p.word} steht ${lines.size}-mal im Gitter`);
    }
  }
});
