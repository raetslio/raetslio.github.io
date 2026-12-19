/* ======================================================================
   Rätselheft: Lösungen per QR-Code und Kurzcode
   Statt der Lösungsseiten druckt das Heft (Standard) eine Seite mit QR-Code und Kurzcode. Beim Drucken, Speichern als PDF oder HTML
   legt dieses Modul die Heftlösungen (kompakte Rätseldaten) in Supabase ab (supabase/loesungen.sql, 12 Monate gültig).
   Die Seite /loesen (js/loesen.js) zeichnet daraus über rsHeftSolutions() die Lösungsseiten im Browser.
   Nutzt die ID/Ablauf-Verwaltung und das Speichern von js/print/solution-link.js (window.RSLOESEN).
   ====================================================================== */
'use strict';
(function () {
  var BASE = 'https://raetslio.github.io/loesen/';
  function L() { return window.RSLOESEN; }
  function qrOn() { return !!bk.opts.solutions && bk.opts.solMode !== 'print'; }
  function qrSvg(x, y, size, text) {
    var q = window.qrcode(0, 'M'); q.addData(text); q.make();
    var n = q.getModuleCount(), cs = size / (n + 2), d = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (x + (c + 1) * cs).toFixed(3) + ' ' + (y + (r + 1) * cs).toFixed(3) + 'h' + cs.toFixed(3) + 'v' + cs.toFixed(3) + 'h-' + cs.toFixed(3) + 'z';
    return '<rect x="' + x + '" y="' + y + '" width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + d + '" fill="#000000" shape-rendering="crispEdges"/>';
  }
  /* Der Block unten auf der letzten Seite. real = echter QR-Code (Drucken/Speichern), sonst Platzhalter in der Vorschau. */
  window.rsHeftQrBlock = function (q, real) {
    var l = L(), c = l ? l.cur() : null; if (!c) return '';
    var S = 24, x = 15, y = 254, code = l.shortOf(c.id), n = q.count || 0, F = 'Outfit, Arial, sans-serif';
    var o = '<rect x="0" y="250" width="210" height="35" fill="#fff"/><line x1="15" y1="251" x2="195" y2="251" stroke="#000000" stroke-width="0.2" stroke-dasharray="1.5 1.5"/>';
    if (real) o += qrSvg(x, y, S, BASE + 'ID-' + code);
    else o += '<rect x="' + x + '" y="' + y + '" width="' + S + '" height="' + S + '" fill="none" stroke="#000000" stroke-width="0.35" stroke-dasharray="1.2,0.9"/>' + T(x + S / 2, y + 10.5, 'QR-Code', 2.6, { fill: '#000000', a: 'middle' }) + T(x + S / 2, y + 14, 'nach dem Druck', 2.2, { fill: '#000000', a: 'middle' });
    o += T(x + S / 2, y + S + 4.2, real ? code : 'XXXX-XXXX', 3.8, { w: 700, fill: '#000000', a: 'middle', ff: F });
    var tx = x + S + 6, L1 = ['Lösungen ' + (n === 1 ? 'des Rätsels' : 'aller ' + n + ' Rätsel') + ' im Heft:', 'QR-Code mit der Handy-Kamera scannen.', 'Klappt das nicht? Kurzcode auf', 'raetslio.github.io/loesen eingeben (Anmeldung nötig).', 'Lösungen abrufbar bis ' + l.dmy(c.ablauf) + '.'];
    L1.forEach(function (t, i) { o += T(tx, y + 4 + i * 4.6, t, 3.4, i === 0 ? { w: 700, fill: '#000000', ff: F } : { fill: '#000000' }); });
    return o;
  };
  /* Kompakte Heftdaten für Supabase: nur, was die Lösungsseiten brauchen */
  function pack() {
    ensureCover();
    var o = bk.opts, cv = (coverSudokuOn() && bk.cover) ? { n: bk.cover.n, subR: bk.cover.subR, subC: bk.cover.subC, solution: bk.cover.solution, givens: bk.cover.givens, diff: bk.cover.diff } : null;
    return {
      heft: 1, title: o.title, accent: o.accent, solPer: +o.solPer || 4, runHeader: !!o.runHeader, pageNumbers: !!o.pageNumbers, pageNumPos: o.pageNumPos, cover: cv,
      items: displayItems().map(function (it) { return { type: it.type, name: it.name, diff: it.diff, big: perOf(it) === 1, data: it.data }; })
    };
  }
  /* Vor dem Drucken/Speichern: Lösungen ablegen (läuft im Hintergrund). Gibt den Kontext zurück oder null (Lösungen im Heft/aus). */
  window.rsHeftBegin = function () {
    var l = L(); if (!l || !window.qrcode || !qrOn()) return null;
    var c = l.cur(); l.save(c, pack(), function (t, k) { bkStatus(t, k); }); return c;
  };
  window.rsHeftEnd = function (c) { if (c && L()) L().retire(c); };
  /* Seite /loesen: Lösungsseiten (SVG) aus den gespeicherten Heftdaten zeichnen */
  window.rsHeftSolutions = function (d) {
    var saved = bk, savedAcc = ACC, savedPw = PW;
    try {
      bk = freshBk(d.title || 'Rätselheft');
      bk.items = (d.items || []).map(function (it, i) { return { id: 's' + i, type: it.type, name: it.name, diff: it.diff, perPage: 'auto', big: !!it.big, data: it.data }; });
      bk.cover = d.cover || null;
      bk.opts = Object.assign(defaultOpts(), { title: d.title || 'Rätselheft', accent: d.accent || '#2f6fed', solPer: d.solPer || 4, runHeader: d.runHeader !== false, pageNumbers: d.pageNumbers !== false, pageNumPos: d.pageNumPos || 'center',
        cover: false, solutions: true, solMode: 'print', solOnly: true, sort: 'manual', format: 'a4' });
      return renderAll(null, false).svgs;
    } finally { bk = saved; ACC = savedAcc; PW = savedPw; }
  };
})();
