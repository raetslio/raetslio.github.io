/* ======================================================================
   Lösungs-Link auf dem Rätselblatt: QR-Code (grau), Kurzcode, Ablaufdatum.
   Blatt 1 bekommt den Block unten, Blatt 2 reserviert denselben Platz (gleiche Lage des Rätsels).
   Beim Drucken/Speichern werden nur die kompakten Rätseldaten (wie im Druckverlauf) in Supabase abgelegt (supabase/loesungen.sql);
   die Lösungsseite zeichnet das Lösungsblatt daraus im Browser. So bleibt der Speicherbedarf klein.
   ====================================================================== */
'use strict';
(function () {
  var ALPHA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz', ctx = null, BASE = 'https://raetslio.github.io/loesen/';
  var LIM = 256 - (256 % ALPHA.length); /* gleichmäßig verteilt, nie außerhalb des Alphabets */
  function rnd(n) {
    var s = '';
    while (s.length < n) { var a = new Uint8Array(16); crypto.getRandomValues(a); for (var i = 0; i < a.length && s.length < n; i++) if (a[i] < LIM) s += ALPHA.charAt(a[i] % ALPHA.length); }
    return s;
  }
  function plusYear(d) { var x = new Date(d.getFullYear() + 1, d.getMonth(), d.getDate()); if (x.getMonth() !== d.getMonth()) x = new Date(d.getFullYear() + 1, d.getMonth() + 1, 0); return x; } /* 12 Monate; 29.02. -> 28.02. */
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function dmy(d) { return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.' + d.getFullYear(); }
  function cur() { if (!ctx || Date.now() - ctx.t > 6 * 3600 * 1000) ctx = { id: rnd(8), ablauf: plusYear(new Date()), t: Date.now() }; return ctx; }
  function shortOf(id) { return id.slice(0, 4) + '-' + id.slice(4); }
  function qrSvg(x, y, size, text) {
    var q = window.qrcode(0, 'M'); q.addData(text); q.make();
    var n = q.getModuleCount(), cs = size / (n + 2), d = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (x + (c + 1) * cs).toFixed(3) + ' ' + (y + (r + 1) * cs).toFixed(3) + 'h' + cs.toFixed(3) + 'v' + cs.toFixed(3) + 'h-' + cs.toFixed(3) + 'z';
    return '<rect x="' + x + '" y="' + y + '" width="' + size + '" height="' + size + '" fill="#fff"/><path d="' + d + '" fill="#555555" shape-rendering="crispEdges"/>';
  }
  var realN = 0;
  function on() { return window.appState.print.showLoesen !== false; }
  function real(fn) { realN++; try { return fn(); } finally { realN--; } }
  window.rsQrReserve = function () { return on() ? 26 : (link() ? 18 : 0); };
  /* Text neben dem QR-Code, Trennlinie, Logo (tintensparend) mit Link darunter */
  /* Der ganze Block (QR-Code, Text, evtl. Trennlinie und Logo) steht waagerecht mittig auf dem Blatt */
  var TXT_W = 46, GAP = 9, LOGO_W = 22, QR_S = 19;
  function x0() { var w = QR_S + 4 + TXT_W + (link() ? GAP + GAP + LOGO_W : 0); return (210 - w) / 2; }
  function link() { return window.appState.print.showLink !== false; }
  /* Logo (tintensparend: graues Raster, schwarzes Fragezeichen) mit Link darunter; Mitte bei cx, Oberkante y0 */
  function logo(cx, y0, size) {
    var k = size / 340;
    return '<g transform="translate(' + (cx - size / 2 - 86 * k).toFixed(3) + ' ' + (y0 - 86 * k).toFixed(3) + ') scale(' + k.toFixed(5) + ')"><g fill="none" stroke="#bdbdbd" stroke-width="6" stroke-linecap="round"><rect x="86" y="86" width="340" height="340" rx="26"/><path d="M199.3 86v340M312.7 86v340M86 199.3h340M86 312.7h340"/></g><path d="M190 204C190 150 226 120 262 120C300 120 330 146 330 184C330 226 288 240 270 264C262 276 262 290 262 308" fill="none" stroke="#000" stroke-width="42" stroke-linecap="round" stroke-linejoin="round"/><circle cx="262" cy="376" r="30" fill="#3d3d3d"/></g>'
      + '<text x="' + cx + '" y="' + (y0 + size + 4.2).toFixed(2) + '" font-family="Hanken Grotesk, sans-serif" font-size="2.7" fill="#555555" text-anchor="middle">raetslio.github.io</text>';
  }
  /* Text neben dem QR-Code; wenn der Link eingeschaltet ist: Trennlinie, Logo und Link rechts daneben */
  function side(m, y0, S, c, ph) {
    var L = ['Lösungen: QR-Code mit dem', 'Handy scannen.', 'Klappt das nicht? Kurzcode auf', 'raetslio.github.io/loesen eingeben', '(Anmeldung nötig).', 'Lösungen abrufbar bis ' + (ph ? 'Datum' : dmy(c.ablauf)) + '.'];
    var x = m + S + 4, sx = x + TXT_W + GAP, o = [];
    o.push('<g font-family="Hanken Grotesk, sans-serif" font-size="2.7" fill="#555555">' + L.map(function (l, i) { return '<text x="' + x + '" y="' + (y0 + 3.2 + i * 3.7).toFixed(2) + '">' + l + '</text>'; }).join('') + '</g>');
    if (link()) {
      o.push('<line x1="' + sx + '" y1="' + y0 + '" x2="' + sx + '" y2="' + (y0 + S + 3) + '" stroke="#bdbdbd" stroke-width="0.3"/>');
      o.push(logo(sx + GAP + LOGO_W / 2, y0, 16));
    }
    return o.join('');
  }
  /* Vorschau: Platzhalter statt QR-Code, denn die Lösung wird erst beim Drucken/Speichern abgelegt */
  function placeholder(c) {
    var m = x0(), y0 = 297 - window.appState.print.marginMm - 26, S = 19, t = ['<g id="rs-loesen-block">'];
    t.push('<rect x="' + m + '" y="' + y0 + '" width="' + S + '" height="' + S + '" fill="none" stroke="#999" stroke-width="0.35" stroke-dasharray="1.2,0.9"/>');
    t.push('<g font-family="Hanken Grotesk, sans-serif" font-size="2.1" fill="#777" text-anchor="middle">' + ['Hier steht nach', 'dem Speichern', 'der QR-Code'].map(function (l, i) { return '<text x="' + (m + S / 2) + '" y="' + (y0 + 7.5 + i * 2.8).toFixed(2) + '">' + l + '</text>'; }).join('') + '</g>');
    t.push('<text x="' + (m + S / 2) + '" y="' + (y0 + S + 3.2) + '" font-family="Outfit, sans-serif" font-size="3.2" font-weight="600" fill="#999" text-anchor="middle">Code</text>');
    t.push(side(m, y0, S, c, true) + '</g>');
    return t.join('');
  }
  function block(c) {
    var m = x0(), y0 = 297 - window.appState.print.marginMm - 26, S = 19, t = [];
    var url = BASE + 'ID-' + shortOf(c.id);
    t.push('<g id="rs-loesen-block">' + qrSvg(m, y0, S, url));
    t.push('<text x="' + (m + S / 2) + '" y="' + (y0 + S + 3.2) + '" font-family="Outfit, sans-serif" font-size="3.2" font-weight="600" letter-spacing="0.2" fill="#555555" text-anchor="middle">' + shortOf(c.id) + '</text>');
    t.push(side(m, y0, S, c) + '</g>');
    return t.join('');
  }
  var inner = window.buildA4SvgString;
  window.buildA4SvgString = function (sheetType, ghost) {
    var s = inner(sheetType, ghost);
    if (sheetType === 'sheet1') {
      var add = '';
      if (on() && window.qrcode) add = realN ? block(cur()) : placeholder(cur());
      else if (link()) add = '<g id="rs-logo-block">' + logo(105, 297 - window.appState.print.marginMm - 18, 13) + '</g>'; /* nur Logo und Link, mittig unten */
      if (add) s = s.replace(/<\/svg>\s*$/, function () { return add + '</svg>'; });
    }
    return s;
  };
  /* Lösung speichern; danach bekommt das nächste Blatt eine neue ID */
  function retire(c) { if (ctx === c) ctx = null; }
  /* Rätseldaten des aktuellen Rätsels (gleiches Format wie im Druckverlauf) */
  function snap() {
    try {
      var e = window.hvSnapshot(); if (!e) return null;
      var A = window.appState.print;
      return { type: e.type, size: e.size, diff: e.diff, print: Object.assign({}, e.print, { showLoesen: A.showLoesen, showLink: A.showLink }), data: e.data };
    } catch (x) { return null; }
  }
  function save(c, daten, say) {
    if (!daten) { if (say) say('Die Lösung zum QR-Code konnte nicht gespeichert werden (Rätsel nicht erkannt).', 'error'); return Promise.resolve(false); }
    var A = window.RSAUTH;
    if (!A || !A.rpc) { if (say) say('Die Lösung konnte nicht gespeichert werden (nicht angemeldet).', 'warning'); return Promise.resolve(false); }
    if (!/^[2-9A-HJ-NP-Za-km-z]{8}$/.test(c.id)) { if (say) say('Interner Fehler: ungültige Blatt-ID (' + c.id + ').', 'error'); return Promise.resolve(false); }
    function once() {
      return Promise.resolve(A.rpc('loesung_speichern', { p_id: c.id, p_daten: daten, p_ablauf: ymd(c.ablauf) })).then(function (r) { if (r && r.error) throw r.error; return true; });
    }
    return once().catch(function () { return new Promise(function (ok) { setTimeout(ok, 1500); }).then(once); }).then(function () {
      if (typeof window.renderPrintPreview === 'function') { try { window.renderPrintPreview(); } catch (e) {} }
      return true;
    }).catch(function (e) {
      try { console.error('loesung_speichern', e); } catch (x) {}
      var d = e ? ' (' + [e.code, e.message || e.details || e.hint, e.status].filter(Boolean).join(' / ').slice(0, 160) + ')' : ' (unbekannt)';
      if (say) say('Die Lösung zum QR-Code konnte nicht gespeichert werden' + d + '. Bitte prüfe die Verbindung und drucke das Blatt erneut.', 'error');
      return false;
    });
  }
  function say(t, k) { if (typeof window.showPrintExportStatus === 'function') window.showPrintExportStatus(t, k); }
  var oExec = window.executePdfPrint;
  window.executePdfPrint = function (mode) {
    var a = arguments, c = cur(), sol = snap();
    if (on()) save(c, sol, say); /* Speichern startet schon vor dem Druckdialog */
    var r = real(function () { return oExec.apply(this, a); }.bind(this)); retire(c); return r;
  };
  var oPng = window.downloadSheetPng;
  window.downloadSheetPng = function (t) {
    if (t !== 'sheet1') return oPng.apply(this, arguments);
    var a = arguments, c = cur(), sol = snap();
    if (on()) save(c, sol, say);
    var r = real(function () { return oPng.apply(this, a); }.bind(this)); retire(c); return r;
  };
  var oPrev = window.renderPrintPreview;
  window.renderPrintPreview = function () { var r = oPrev.apply(this, arguments), el = document.getElementById('loesen-ablauf'); if (el) el.textContent = dmy(cur().ablauf); return r; };
  window.RSLOESEN = { snap: snap, retire: retire, real: real, on: on, cur: cur, save: save, shortOf: shortOf, ymd: ymd, dmy: dmy };
})();
