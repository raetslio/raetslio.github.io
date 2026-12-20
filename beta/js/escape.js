/* Escape: Escape-Room mit 8 Kapiteln und 20 Rätseln. Nur für Oberadmins (Prüfung über die Funktion „beta“, Aktion „check“).
   Fortschritt: localStorage 'rs_escape_v1' und im Konto (über extGetState/extRestore in modes-init.js). */
(function () {
  'use strict';
  var D = window.ESC_DATA, CH = D.CH, G = D.G, KEY = 'rs_escape_v1', NS = 'http://www.w3.org/2000/svg';
  var $ = function (i) { return document.getElementById(i); };
  var S = { ch: 0, max: 0, solved: {}, hints: {}, g: {}, o: {}, l: {}, gs: {} };
  var cur = null, msg = '', fbT = '', fbC = '', root = null, TOTAL = 0;
  CH.forEach(function (c) { TOTAL += c.puz.length; });

  function h(tag, a, kids) {
    var e = document.createElement(tag);
    if (a) Object.keys(a).forEach(function (k) { if (k === 'text') e.textContent = a[k]; else if (k === 'on') Object.keys(a.on).forEach(function (ev) { e.addEventListener(ev, a.on[ev]); }); else e.setAttribute(k, a[k]); });
    (kids || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  function norm(s) { return String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, ''); }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
    try { if (window.saveStateToHost) window.saveStateToHost(); } catch (e) {}
  }
  function load(o) {
    if (!o || typeof o !== 'object') return;
    ['solved', 'hints', 'g', 'o', 'l', 'gs'].forEach(function (k) { S[k] = (o[k] && typeof o[k] === 'object') ? o[k] : {}; });
    S.ch = Math.max(0, Math.min(CH.length - 1, +o.ch || 0)); S.max = Math.max(S.ch, Math.min(CH.length - 1, +o.max || 0));
    if (root) draw();
  }
  function allP() { var a = []; CH.forEach(function (c) { c.puz.forEach(function (p) { a.push(p); }); }); return a; }
  function chDone(i) { return CH[i].puz.every(function (p) { return S.solved[p.id]; }); }
  function count() { return allP().filter(function (p) { return S.solved[p.id]; }).length; }
  function unlocked(ci, pi) { return pi === 0 || !!S.solved[CH[ci].puz[pi - 1].id]; }

  /* ---------- Gitter-Rätsel ---------- */
  var W = { w3: { rows: [[24], [11, 13], [4, 7, 6]], giv: { '1,0': 1, '2,0': 1, '2,2': 1 }, code: '24' },
            w4: { rows: [[44], [19, 25], [7, 12, 13], [3, 4, 8, 5]], giv: { '1,0': 1, '2,1': 1, '3,0': 1, '3,3': 1 }, code: '44' } };
  var M3 = { sol: [[2, 7, 6], [9, 5, 1], [4, 3, 8]], giv: [[1, 0, 1], [1, 1, 0], [0, 1, 1]], code: '714' };
  function spec(p) {
    var k = p.kind, s;
    if (k[0] === 's') { var n = k === 's4' ? 4 : 6; s = { t: 's', n: n, br: 2, bc: n === 4 ? 2 : 3, pz: G[k].p, sol: G[k].f }; var c = ''; p.marks.forEach(function (m) { c += s.sol[m[0]][m[1]]; }); s.code = c; return s; }
    if (k[0] === 'b') { var m2 = k === 'b4' ? 4 : 6; s = { t: 'b', n: m2, pz: G[k].p, sol: G[k].f }; var cc = ''; s.sol[p.mark].forEach(function (v, i) { if (v === 1) cc += (i + 1); }); s.code = cc; return s; }
    if (k[0] === 'w') return { t: 'w', w: W[k], code: W[k].code };
    return { t: 'm', code: M3.code };
  }
  function gstate(p, sp) {
    var a = S.g[p.id];
    if (a) return a;
    if (sp.t === 's') a = sp.pz.map(function (r) { return r.slice(); });
    else if (sp.t === 'b') a = sp.pz.map(function (r) { return r.map(function (v) { return v === null ? -1 : v; }); });
    else if (sp.t === 'w') a = sp.w.rows.map(function (r, ri) { return r.map(function (v, ci) { return sp.w.giv[ri + ',' + ci] ? v : 0; }); });
    else a = M3.sol.map(function (r, ri) { return r.map(function (v, ci) { return M3.giv[ri][ci] ? v : 0; }); });
    S.g[p.id] = a; return a;
  }
  function dupes(sp, a) {
    var bad = {}, n = sp.n;
    function chk(cells) { var seen = {}; cells.forEach(function (c) { var v = a[c[0]][c[1]]; if (!v) return; (seen[v] = seen[v] || []).push(c); }); Object.keys(seen).forEach(function (v) { if (seen[v].length > 1) seen[v].forEach(function (c) { bad[c[0] + ',' + c[1]] = 1; }); }); }
    for (var i = 0; i < n; i++) { var r = [], c = []; for (var j = 0; j < n; j++) { r.push([i, j]); c.push([j, i]); } chk(r); chk(c); }
    for (var br = 0; br < n; br += sp.br) for (var bc = 0; bc < n; bc += sp.bc) { var b = []; for (var x = 0; x < sp.br; x++) for (var y = 0; y < sp.bc; y++) b.push([br + x, bc + y]); chk(b); }
    return bad;
  }
  function gridSolved(p, sp, a) {
    if (sp.t === 's' || sp.t === 'b') return sp.sol.every(function (r, i) { return r.every(function (v, j) { return a[i][j] === v; }); });
    if (sp.t === 'w') return sp.w.rows.every(function (r, i) { return r.every(function (v, j) { return a[i][j] === v; }); });
    return M3.sol.every(function (r, i) { return r.every(function (v, j) { return a[i][j] === v; }); });
  }

  function gridUI(p, card) {
    var sp = spec(p), a = gstate(p, sp), done = !!S.gs[p.id], fb = h('p', { 'class': 'esc-fb', 'aria-live': 'polite' });
    var wrap = h('div'), cells = [];
    function setfb(t, c) { fb.textContent = t; fb.className = 'esc-fb ' + (c || ''); }
    function mark(r, c) { return sp.t === 's' ? p.marks.some(function (m) { return m[0] === r && m[1] === c; }) : (sp.t === 'b' && r === p.mark); }
    if (sp.t === 's' || sp.t === 'b' || sp.t === 'm') {
      var n = sp.t === 'm' ? 3 : sp.n, g = h('div', { 'class': 'esc-g', style: 'grid-template-columns:repeat(' + n + ',44px)' });
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) (function (r, c) {
        var given = sp.t === 's' ? sp.pz[r][c] !== 0 : sp.t === 'b' ? sp.pz[r][c] !== null : M3.giv[r][c] === 1, cl = 'esc-c' + (given ? ' giv' : '') + (mark(r, c) ? ' mk' : ''), e;
        if (sp.t === 'b') {
          e = h('button', { type: 'button', 'class': cl, 'aria-label': 'Feld ' + (r + 1) + ',' + (c + 1) });
          var paint = function () { e.textContent = a[r][c] === 0 ? 'X' : a[r][c] === 1 ? 'O' : ''; };
          paint(); if (given || done) e.disabled = true;
          e.addEventListener('click', function () { a[r][c] = a[r][c] === -1 ? 0 : a[r][c] === 0 ? 1 : -1; paint(); save(); setfb(''); });
        } else {
          e = h('input', { type: 'text', inputmode: 'numeric', maxlength: 1, 'class': cl, 'aria-label': 'Feld ' + (r + 1) + ',' + (c + 1) });
          e.value = a[r][c] ? a[r][c] : ''; if (given || done) e.readOnly = true;
          e.addEventListener('input', function () { var v = parseInt(e.value, 10); if (isNaN(v) || v < 1 || v > (sp.t === 's' ? sp.n : 9)) { v = 0; e.value = ''; } a[r][c] = v; save(); setfb(''); e.classList.remove('bad'); });
        }
        cells.push([r, c, e]); g.appendChild(e);
      })(r, c);
      wrap.appendChild(g);
    } else {
      var wd = h('div', { 'class': 'esc-wall' });
      sp.w.rows.forEach(function (row, ri) {
        var rr = h('div', { 'class': 'esc-row' });
        row.forEach(function (v, ci) {
          var given = !!sp.w.giv[ri + ',' + ci], e = h('input', { type: 'text', inputmode: 'numeric', maxlength: 2, 'class': 'esc-c' + (given ? ' giv' : '') + (ri === 0 ? ' mk' : ''), 'aria-label': 'Stein ' + (ri + 1) + ',' + (ci + 1) });
          e.value = a[ri][ci] ? a[ri][ci] : ''; if (given || done) e.readOnly = true;
          e.addEventListener('input', function () { var x = parseInt(e.value.replace(/\D/g, ''), 10); a[ri][ci] = isNaN(x) ? 0 : x; if (isNaN(x)) e.value = ''; save(); setfb(''); });
          rr.appendChild(e);
        });
        wd.appendChild(rr);
      });
      wrap.appendChild(wd);
    }
    card.appendChild(wrap); card.appendChild(fb);
    if (!done) {
      card.appendChild(h('div', { 'class': 'esc-row' }, [h('button', { type: 'button', 'class': 'esc-b', text: 'Prüfen', on: { click: function () {
        var empty = sp.t === 'b' ? -1 : 0, filled = a.every(function (r) { return r.every(function (v) { return v !== empty; }); });
        if (!filled) { setfb('Es sind noch Felder frei.', 'bad'); return; }
        if (sp.t === 's') { var bd = dupes(sp, a); cells.forEach(function (x) { x[2].classList.toggle('bad', !!bd[x[0] + ',' + x[1]]); }); }
        if (gridSolved(p, sp, a)) { S.gs[p.id] = 1; save(); msg = 'Gelöst. Jetzt brauchst du nur noch die Zahl für das Schloss.'; draw(); }
        else setfb(sp.t === 's' ? 'Das stimmt noch nicht. Rot markierte Felder widersprechen sich.' : 'Das stimmt noch nicht. Prüfe die Regeln.', 'bad');
      } } })]));
    } else lockUI(p, sp.code, card, sp.t === 'w' ? 'Zahl ganz oben' : sp.t === 'm' ? 'Fehlende Zahlen' : sp.t === 's' ? 'Zahl aus den markierten Feldern' : 'Plätze der O');
  }

  function lockUI(p, code, card, ph) {
    var fb = h('p', { 'class': 'esc-fb', 'aria-live': 'polite' }), inp = h('input', { type: 'text', inputmode: 'numeric', 'class': 'esc-in', placeholder: ph, 'aria-label': 'Code' });
    inp.addEventListener('input', function () { fb.textContent = ''; fb.className = 'esc-fb'; });
    card.appendChild(h('div', { 'class': 'esc-row' }, [inp, h('button', { type: 'button', 'class': 'esc-b', text: 'Öffnen', on: { click: function () {
      var v = inp.value.replace(/\s/g, '');
      if (!v) { fb.textContent = 'Gib zuerst den Code ein.'; fb.className = 'esc-fb bad'; return; }
      if (v === code) complete(p); else { fb.textContent = 'Das Schloss bleibt zu.'; fb.className = 'esc-fb bad'; }
    } } })]));
    card.appendChild(fb);
  }

  /* ---------- Rätsel öffnen und lösen ---------- */
  function complete(p) {
    S.solved[p.id] = 1; msg = p.fund; cur = null; save();
    if (chDone(S.ch) && S.ch < CH.length - 1) { S.max = Math.max(S.max, S.ch + 1); save(); }
    draw();
    try { root.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {}
  }
  function puzzleCard(p, ci) {
    var card = h('div', { 'class': 'esc-card' }), solved = !!S.solved[p.id];
    card.appendChild(h('h3', { text: p.title }));
    card.appendChild(h('div', { text: p.story }));
    if (solved) { card.appendChild(h('div', { 'class': 'esc-hint', text: 'Gelöst. ' + p.fund })); return card; }
    if (p.type === 'code') {
      if (p.mirror) card.appendChild(h('div', {}, [h('span', { 'class': 'esc-mirror', text: p.mirror, 'aria-label': 'Gespiegeltes Wort' })]));
      var fb = h('p', { 'class': 'esc-fb', 'aria-live': 'polite' }), inp = h('input', { type: 'text', 'class': 'esc-in', placeholder: p.ph, autocomplete: 'off', autocapitalize: 'none', 'aria-label': 'Antwort' });
      inp.addEventListener('input', function () { fb.textContent = ''; fb.className = 'esc-fb'; });
      var go = function () {
        var v = norm(inp.value);
        if (!v) { fb.textContent = 'Gib zuerst eine Antwort ein.'; fb.className = 'esc-fb bad'; return; }
        if (p.ans.indexOf(v) >= 0) complete(p); else { fb.textContent = 'Das stimmt noch nicht.'; fb.className = 'esc-fb bad'; }
      };
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
      card.appendChild(h('div', { 'class': 'esc-row' }, [inp, h('button', { type: 'button', 'class': 'esc-b', text: 'Prüfen', on: { click: go } })]));
      card.appendChild(fb);
    } else if (p.type === 'order') {
      var ch = S.o[p.id] = S.o[p.id] || [], n = p.items.length, fb2 = h('p', { 'class': 'esc-fb bad', 'aria-live': 'polite', text: fbT });
      var perm = []; for (var i = 0; i < n; i++) perm.push((i * 3 + 1) % n);
      card.appendChild(h('div', { 'class': 'esc-row' }, perm.map(function (ix) {
        var b = h('button', { type: 'button', 'class': 'esc-b sec', text: p.items[ix][0] + (ch.indexOf(ix) >= 0 ? ' (' + (ch.indexOf(ix) + 1) + ')' : '') });
        if (ch.indexOf(ix) >= 0) b.disabled = true;
        b.addEventListener('click', function () {
          ch.push(ix);
          if (p.ord[ch.length - 1] !== ix) { S.o[p.id] = []; fbT = 'Falsche Reihenfolge. Alles springt zurück.'; save(); draw(); return; }
          fbT = ''; save();
          if (ch.length === n) complete(p); else draw();
        });
        return b;
      })));
      card.appendChild(fb2);
    } else if (p.type === 'lights') {
      var L = S.l[p.id];
      if (!L) { L = S.l[p.id] = [0, 0, 0, 0, 0, 0, 0, 0, 0]; [0, 5, 7].forEach(function (k) { tog(L, k); }); }
      var g = h('div', { 'class': 'esc-g', style: 'grid-template-columns:repeat(3,56px)' });
      L.forEach(function (v, k) {
        var b = h('button', { type: 'button', 'class': 'esc-c' + (v ? ' on' : ''), style: 'width:56px;height:56px', 'aria-label': 'Lampe ' + (k + 1) + (v ? ' an' : ' aus'), text: v ? '☀' : '' });
        b.addEventListener('click', function () { tog(L, k); save(); if (L.every(function (x) { return !x; })) complete(p); else draw(); });
        g.appendChild(b);
      });
      card.appendChild(g);
    } else gridUI(p, card);
    var hn = S.hints[p.id] || 0;
    card.appendChild(h('div', { 'class': 'esc-row' }, [h('button', { type: 'button', 'class': 'esc-b sec', text: hn >= 3 ? 'Keine Hinweise mehr' : 'Hinweis (' + hn + ' von 3)', on: { click: function () { if (hn < 3) { S.hints[p.id] = hn + 1; save(); draw(); } } } })]));
    for (var q = 0; q < hn; q++) card.appendChild(h('div', { 'class': 'esc-hint', text: 'Hinweis ' + (q + 1) + ': ' + p.hints[q] }));
    return card;
  }
  function tog(L, k) { var r = Math.floor(k / 3), c = k % 3; [[r, c], [r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].forEach(function (x) { if (x[0] >= 0 && x[0] < 3 && x[1] >= 0 && x[1] < 3) L[x[0] * 3 + x[1]] ^= 1; }); }

  /* ---------- Szenen ---------- */
  var STARS = [[40, 30], [120, 70], [200, 25], [310, 60], [420, 35], [520, 80], [610, 40], [90, 140], [260, 110], [470, 130], [640, 120]];
  function deco(t, pal) {
    var s = '';
    if (t === 'study') s = '<rect x="285" y="40" width="90" height="110" rx="45" fill="#1c2540" stroke="#8d6b45" stroke-width="5"/><circle cx="342" cy="80" r="16" fill="#f3e9b8"/><circle cx="332" cy="76" r="14" fill="#1c2540"/><rect x="40" y="50" width="170" height="115" fill="#9a7a3c"/><rect x="50" y="60" width="150" height="95" fill="#6fa3b8"/><rect x="50" y="125" width="150" height="30" fill="#5b8a52"/><path d="M70 98l6-8 6 8zM100 96l6-8 6 8zM135 94l6-8 6 8zM168 92l6-8 6 8z" fill="#1d1d1d"/><circle cx="460" cy="100" r="34" fill="#efe3c6" stroke="#8d6b45" stroke-width="5"/><path d="M460 100l-19 11M460 100v-24" stroke="#222" stroke-width="3" stroke-linecap="round"/><rect x="530" y="60" width="125" height="190" fill="#6b4a2f"/><rect x="536" y="66" width="113" height="85" fill="#3a281a"/><rect x="536" y="158" width="113" height="85" fill="#3a281a"/><rect x="542" y="91" width="16" height="60" fill="#b5483f"/><rect x="562" y="71" width="16" height="80" fill="#3f7fb5"/><rect x="582" y="101" width="16" height="50" fill="#d9a441"/><rect x="602" y="61" width="16" height="90" fill="#4f9a6a"/><rect x="622" y="81" width="16" height="70" fill="#8a5aa8"/><rect x="110" y="205" width="220" height="14" fill="#8d6b45"/><rect x="120" y="219" width="12" height="55" fill="#6b4a2f"/><rect x="308" y="219" width="12" height="55" fill="#6b4a2f"/><rect x="215" y="219" width="95" height="30" fill="#7a5a38"/><rect x="560" y="262" width="90" height="60" rx="4" fill="#59606b" stroke="#2f343b" stroke-width="3"/><circle cx="605" cy="292" r="16" fill="#3d434c" stroke="#9aa3b0" stroke-width="3"/>';
    else if (t === 'cellar') { for (var y = 20; y < 250; y += 36) s += '<rect x="0" y="' + y + '" width="680" height="2" fill="#23282e"/>'; for (var x = 30; x < 680; x += 90) s += '<rect x="' + x + '" y="20" width="2" height="230" fill="#23282e"/>'; s += '<ellipse cx="150" cy="215" rx="60" ry="42" fill="#6b4a2f" stroke="#3a281a" stroke-width="4"/><ellipse cx="260" cy="225" rx="50" ry="34" fill="#7a5a38" stroke="#3a281a" stroke-width="4"/><rect x="290" y="130" width="90" height="110" fill="#2f2a26"/><rect x="300" y="140" width="14" height="30" fill="#6e2f3a"/><rect x="322" y="140" width="14" height="30" fill="#3a5f4a"/><rect x="344" y="140" width="14" height="30" fill="#6e2f3a"/><rect x="300" y="190" width="14" height="30" fill="#3a5f4a"/><rect x="322" y="190" width="14" height="30" fill="#6e2f3a"/><rect x="344" y="190" width="14" height="30" fill="#3a5f4a"/><path d="M500 250v-110a45 45 0 0 1 90 0v110z" fill="#1a1d21" stroke="#6d6a66" stroke-width="6"/><circle cx="570" cy="190" r="5" fill="#e0c070"/>'; }
    else if (t === 'green') { for (var gx = 0; gx < 680; gx += 85) s += '<rect x="' + gx + '" y="0" width="3" height="250" fill="#9fd0b0" opacity=".5"/>'; s += '<rect x="0" y="100" width="680" height="3" fill="#9fd0b0" opacity=".5"/><circle cx="560" cy="60" r="26" fill="#f3e9b8" opacity=".85"/>'; [[110, 230, 60], [250, 235, 45], [420, 232, 55], [590, 235, 50]].forEach(function (p) { s += '<rect x="' + (p[0] - 22) + '" y="' + (p[1] - 10) + '" width="44" height="36" rx="4" fill="#a2623f"/><path d="M' + p[0] + ' ' + (p[1] - 10) + 'q-40-' + p[2] + '-50-' + (p[2] + 10) + 'q40 10 50 ' + p[2] + 'q10-' + (p[2] - 5) + ' 45-' + (p[2] + 5) + 'q-30-0-45 ' + (p[2] - 5) + 'z" fill="#4f9a5a"/>'; }); }
    else if (t === 'sky') { STARS.forEach(function (q) { s += '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="2" fill="#fff"/>'; }); s += '<path d="M0 250V150a340 150 0 0 1 680 0v100z" fill="none" stroke="#3a4170" stroke-width="6"/><circle cx="560" cy="60" r="22" fill="#f3e9b8"/><rect x="200" y="140" width="190" height="26" rx="6" fill="#8d96b8" transform="rotate(-28 295 153)"/><rect x="290" y="180" width="14" height="75" fill="#566"/><path d="M270 255l25-20 25 20z" fill="#566"/><rect x="460" y="205" width="140" height="14" fill="#566"/>'; }
    else if (t === 'library') { for (var sx = 10; sx < 680; sx += 170) { s += '<rect x="' + sx + '" y="30" width="150" height="220" fill="#2a1d14"/>'; for (var sr = 0; sr < 4; sr++) { for (var b = 0; b < 8; b++) s += '<rect x="' + (sx + 6 + b * 18) + '" y="' + (40 + sr * 52 + (b % 3) * 4) + '" width="14" height="' + (44 - (b % 3) * 4) + '" fill="' + ['#b5483f', '#3f7fb5', '#d9a441', '#4f9a6a', '#8a5aa8'][(b + sr) % 5] + '"/>'; s += '<rect x="' + sx + '" y="' + (88 + sr * 52) + '" width="150" height="4" fill="#8d6b45"/>'; } } s += '<path d="M340 0v45M300 70h80" stroke="#c0925a" stroke-width="4"/><circle cx="300" cy="78" r="9" fill="#ffe9a8"/><circle cx="340" cy="78" r="9" fill="#ffe9a8"/><circle cx="380" cy="78" r="9" fill="#ffe9a8"/>'; }
    else if (t === 'attic') s = '<path d="M0 250L340 20L680 250" fill="none" stroke="#2a2028" stroke-width="12"/><path d="M170 250L340 130L510 250" fill="none" stroke="#2a2028" stroke-width="8"/><rect x="60" y="180" width="130" height="70" rx="6" fill="#6b4a2f" stroke="#3a281a" stroke-width="4"/><ellipse cx="150" cy="100" rx="42" ry="62" fill="#a8c0cc" stroke="#8d6b45" stroke-width="7"/><rect x="420" y="190" width="150" height="60" rx="6" fill="#7a5a38" stroke="#3a281a" stroke-width="4"/><path d="M0 0q80 10 100 80M0 0q40 30 30 100M0 0q90-10 130 20" stroke="#cfd3d8" stroke-width="1.5" fill="none" opacity=".6"/>';
    else if (t === 'lab') s = '<rect x="0" y="200" width="680" height="12" fill="#6a7e86"/><rect x="40" y="212" width="12" height="40" fill="#4a5b61"/><rect x="620" y="212" width="12" height="40" fill="#4a5b61"/><path d="M130 200l-14-60h12v-28h20v28h12l-14 60z" fill="#e06a8a" opacity=".85"/><path d="M260 200l-24-80h12v-24h24v24h12l-24 80z" fill="#6fd0c0" opacity=".85"/><path d="M420 200l-14-50h12v-30h24v30h12l-14 50z" fill="#e0c070" opacity=".85"/><circle cx="480" cy="110" r="5" fill="#cfe" opacity=".7"/><circle cx="500" cy="85" r="8" fill="#cfe" opacity=".6"/><rect x="540" y="40" width="110" height="90" fill="#16222a" stroke="#6fb7b2" stroke-width="3"/><path d="M552 110l20-40 18 22 22-30 20 30" stroke="#6fb7b2" stroke-width="3" fill="none"/>';
    else s = '<path d="M210 250V110a130 130 0 0 1 260 0v140z" fill="#1e1a30" stroke="#e0c070" stroke-width="8"/><circle cx="340" cy="170" r="34" fill="#3a3158" stroke="#e0c070" stroke-width="6"/><circle cx="340" cy="170" r="14" fill="#e0c070"/><path d="M340 20v40M200 60l30 30M480 60l-30 30" stroke="#e0c070" stroke-width="4" opacity=".6"/>';
    return s;
  }
  function sceneSVG(ci) {
    var c = CH[ci], svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 680 330'); svg.setAttribute('class', 'esc-scene'); svg.setAttribute('role', 'group'); svg.setAttribute('aria-label', 'Szene: ' + c.name);
    svg.innerHTML = '<rect width="680" height="330" fill="' + c.pal[0] + '"/><rect y="250" width="680" height="80" fill="' + c.pal[1] + '"/><rect y="250" width="680" height="5" fill="' + c.pal[2] + '" opacity=".5"/>' + deco(c.deco, c.pal);
    c.puz.forEach(function (p, pi) {
      var st = S.solved[p.id] ? 'done' : unlocked(ci, pi) ? 'open' : 'lock';
      var g = document.createElementNS(NS, 'g');
      g.setAttribute('class', 'esc-pin ' + st + (cur === p.id ? ' sel' : '')); g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button');
      g.setAttribute('aria-label', 'Rätsel ' + (pi + 1) + ': ' + p.title + (st === 'done' ? ', gelöst' : st === 'lock' ? ', gesperrt' : ''));
      g.innerHTML = '<circle class="r" cx="' + p.pin[0] + '" cy="' + p.pin[1] + '" r="15"/><circle class="c" cx="' + p.pin[0] + '" cy="' + p.pin[1] + '" r="15"/><text x="' + p.pin[0] + '" y="' + (p.pin[1] + 5.5) + '">' + (st === 'done' ? '✓' : st === 'lock' ? '·' : pi + 1) + '</text>';
      var act = function () { if (st === 'lock') { msg = 'Dieses Rätsel erreichst du erst, wenn du das vorherige gelöst hast.'; cur = null; } else { cur = p.id; msg = ''; fbT = ''; } draw(); };
      g.addEventListener('click', act); g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
      svg.appendChild(g);
    });
    return svg;
  }

  /* ---------- Seite zeichnen ---------- */
  function draw() {
    if (!root) return;
    var ci = S.ch, c = CH[ci], n = count();
    root.textContent = '';
    var sel = h('select', { 'class': 'esc-in', 'aria-label': 'Kapitel wählen', style: 'width:auto;min-height:40px' });
    CH.forEach(function (x, i) { if (i <= S.max) { var o = h('option', { value: i, text: 'Kapitel ' + (i + 1) + ': ' + x.name }); if (i === ci) o.selected = true; sel.appendChild(o); } });
    sel.addEventListener('change', function () { S.ch = +sel.value; cur = null; msg = ''; save(); draw(); });
    root.appendChild(h('div', { 'class': 'esc-top' }, [h('h2', { text: 'Escape' }), h('span', { 'class': 'esc-badge', text: 'Nur Oberadmins' })]));
    root.appendChild(h('div', { 'class': 'esc-row' }, [sel, h('span', { 'class': 'esc-sub', text: 'Rätsel ' + n + ' von ' + TOTAL })]));
    root.appendChild(h('div', { 'class': 'esc-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': TOTAL, 'aria-valuenow': n }, [h('i', { style: 'width:' + Math.round(n / TOTAL * 100) + '%' })]));
    root.appendChild(sceneSVG(ci));
    var allDone = !!S.solved.p20;
    root.appendChild(h('div', { 'class': 'esc-box', 'aria-live': 'polite', text: msg || (cur ? '' : c.intro) }));
    if (cur) { var pp = null; c.puz.forEach(function (x) { if (x.id === cur) pp = x; }); if (pp) root.appendChild(puzzleCard(pp, ci)); }
    if (allDone) root.appendChild(h('div', { 'class': 'esc-end' }, [h('b', { text: 'Du bist frei!' }), h('div', { text: 'Alle 20 Rätsel gelöst. Genutzte Hinweise: ' + Object.keys(S.hints).reduce(function (a, k) { return a + S.hints[k]; }, 0) + '.' })]));
    else if (chDone(ci) && ci < CH.length - 1) root.appendChild(h('div', { 'class': 'esc-row' }, [h('button', { type: 'button', 'class': 'esc-b', text: 'Weiter zu Kapitel ' + (ci + 2), on: { click: function () { S.ch = ci + 1; S.max = Math.max(S.max, ci + 1); cur = null; msg = ''; save(); draw(); window.scrollTo(0, 0); } } })]));
    /* Notizbuch */
    var items = [], keys = [];
    CH.forEach(function (x, i) { x.puz.forEach(function (p) { if (S.solved[p.id]) { items.push(h('li', {}, [p.key ? h('span', {}, [document.createTextNode('Kapitel ' + (i + 1) + ', Schlüsselwort: '), h('b', { 'class': 'k', text: p.key.charAt(0) }), document.createTextNode(p.key.slice(1))]) : h('span', { text: p.title + ': ' + p.fund })])); } }); });
    var nb = h('details', { 'class': 'esc-nb' }, [h('summary', { text: 'Notizbuch (' + items.length + ')' }), h('ul', { style: 'padding-left:18px;margin:0' }, items.length ? items : [h('li', { text: 'Noch nichts gefunden.' })])]);
    root.appendChild(nb);
    var rs = h('div', { 'class': 'esc-row' });
    var rb = h('button', { type: 'button', 'class': 'esc-b sec', text: 'Neu beginnen' });
    rb.addEventListener('click', function () {
      rs.textContent = ''; rs.appendChild(h('span', { 'class': 'esc-sub', text: 'Wirklich alles zurücksetzen?' }));
      rs.appendChild(h('button', { type: 'button', 'class': 'esc-b', text: 'Ja, zurücksetzen', on: { click: function () { S = { ch: 0, max: 0, solved: {}, hints: {}, g: {}, o: {}, l: {}, gs: {} }; cur = null; msg = ''; save(); draw(); } } }));
      rs.appendChild(h('button', { type: 'button', 'class': 'esc-b sec', text: 'Abbrechen', on: { click: draw } }));
    });
    rs.appendChild(rb); root.appendChild(rs);
  }

  /* ---------- Zugang nur für Oberadmins ---------- */
  var tries = 0;
  function allow() {
    document.documentElement.classList.add('rs-esc-ok');
    var t = $('tab-escape'); if (t) t.classList.remove('hidden');
    var k = document.querySelector('.st-tile[data-key="escape"]'); if (k) k.classList.remove('hidden');
  }
  function deny() {
    document.documentElement.classList.remove('rs-esc-ok');
    if (/^\/beta\/(beta\/)?escape\/?$/.test(location.pathname)) { try { window.switchMode('start'); } catch (e) {} try { history.replaceState(null, '', location.pathname.indexOf('/beta/') === 0 ? '/beta/start/' : '/beta/start/'); } catch (e) {} }
  }
  function gate() {
    tries++;
    if (!window.RSAUTH) { if (tries < 40) setTimeout(gate, 500); else deny(); return; }
    window.RSAUTH.invoke('beta', { action: 'check' }).then(function (r) {
      if (r && r.data && r.data.ok && r.data.role === 'super') { allow(); return; }
      if (tries < 6) setTimeout(gate, 1200); else deny();
    }).catch(function () { if (tries < 40) setTimeout(gate, 1000); else deny(); });
  }

  function init() {
    root = $('esc-root'); if (!root) return;
    try { load(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) {}
    if (window.__rsEscPending) load(window.__rsEscPending);
    draw(); gate();
  }
  window.RSESC = { get: function () { return S; }, load: load, show: function () { if (root) draw(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
