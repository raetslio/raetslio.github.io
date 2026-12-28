/* Escape: Escape-Room mit zufällig erzeugten Rätseln. Schwierigkeit (leicht/mittel/schwer) und Anzahl (5 bis 30) wählbar.
   Jedes Spiel hat einen Startwert (seed); daraus werden alle Rätsel immer gleich neu berechnet, gespeichert werden nur Einstellungen und Fortschritt.
   Fortschritt: localStorage 'rs_escape_v2' und im Konto (über extGetState/extRestore in modes-init.js).
   Hinweis „Weihnachtsgeschenk“: nur auf der Beta-Seite (/beta/) und nur vor dem 24.12.2026 (Europe/Berlin). */
(function () {
  'use strict';
  var KEY = 'rs_escape_v2', NS = 'http://www.w3.org/2000/svg', GIFT_UNTIL = '2026-12-24';
  var $ = function (i) { return document.getElementById(i); };
  var S = { v: 2, pref: { diff: 1, n: 10, adapt: false }, game: null, stats: {} };
  var root = null, giftOk = false, msg = {}, tickT = null, ticks = 0, puzCache = null;

  /* ---------- Zufall (mulberry32) ---------- */
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function RI(r, a, b) { return a + Math.floor(r() * (b - a + 1)); }
  function pick(r, a) { return a[Math.floor(r() * a.length)]; }
  function shuf(r, a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function norm(s) { return String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, ''); }

  function h(tag, a, kids) {
    var e = document.createElement(tag);
    if (a) Object.keys(a).forEach(function (k) { if (k === 'text') e.textContent = a[k]; else if (k === 'on') Object.keys(a.on).forEach(function (ev) { e.addEventListener(ev, a.on[ev]); }); else e.setAttribute(k, a[k]); });
    (kids || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }

  /* ---------- Wörter, Räume ---------- */
  var WORDS = ['LICHT', 'KERZE', 'TRUHE', 'KAMIN', 'BUCH', 'KARTE', 'GEHEIM', 'RAETSEL', 'FENSTER', 'TREPPE', 'KELLER', 'LAMPE', 'SPIEGEL', 'GLOCKE', 'TRESOR', 'MAGIE', 'NEBEL', 'SCHATTEN', 'GEHEIMNIS', 'KOMPASS', 'FERNROHR', 'LABOR', 'FLASCHE', 'PERGAMENT', 'ZAUBERER', 'DRACHE', 'ABENTEUER', 'MONDLICHT', 'UHRWERK', 'ZAHNRAD', 'SCHACH', 'PUZZLE', 'KRISTALL', 'FACKEL', 'MUENZE', 'LATERNE', 'ANKER', 'SEGEL', 'STERN', 'SONNE', 'FLUCHT', 'SCHLOSS', 'RIEGEL', 'WENDEL', 'SPUR', 'KETTE', 'ROSE', 'WOLKE', 'DUNKEL', 'GEWITTER'];
  function words(r, min, max, n) { return shuf(r, WORDS.filter(function (w) { return w.length >= min && w.length <= max; })).slice(0, n || 1); }
  var TH = [
    { n: 'Das Arbeitszimmer', w: ['#4b3a63', '#2a2040'], f: ['#6b4a2e', '#33210f'], glow: '#ffd27a', intro: 'Du wachst im Arbeitszimmer eines Erfinders auf. Die Tür ist verschlossen, auf dem Tisch brennt noch eine Lampe.', finds: ['einen rostigen Schlüssel', 'eine Lupe', 'ein Stück Kreide', 'eine kleine Feder'] },
    { n: 'Die Bibliothek', w: ['#3d4f4a', '#1f2c2a'], f: ['#5a4630', '#2c2013'], glow: '#ffe3a1', intro: 'Hohe Regale reichen bis zur Decke. Zwischen den Büchern versteckt sich der Weg nach draußen.', finds: ['ein Lesezeichen aus Leder', 'einen Brieföffner', 'ein vergilbtes Blatt', 'eine Messingplakette'] },
    { n: 'Der Keller', w: ['#4a4a55', '#23232b'], f: ['#4a4038', '#221c17'], glow: '#ffbf66', intro: 'Es riecht nach feuchtem Stein. Eine nackte Glühbirne schwankt über alten Fässern.', finds: ['einen Zahnradschlüssel', 'eine Taschenlampe', 'ein Stück Draht', 'eine alte Münze'] },
    { n: 'Das Labor', w: ['#2f4a5a', '#16262f'], f: ['#3d4a52', '#1a2227'], glow: '#9be8ff', intro: 'Reagenzgläser blubbern leise. An der Tafel stehen Formeln, die wie ein Wegweiser aussehen.', finds: ['ein Fläschchen mit Säure', 'eine Schutzbrille', 'einen Kristall', 'eine Pinzette'] },
    { n: 'Der Dachboden', w: ['#5a4a3a', '#2d2218'], f: ['#6a5238', '#30230f'], glow: '#c9d8ff', intro: 'Staub tanzt im Mondlicht. Zwischen Kisten und Spinnweben liegt die Luke ins Freie.', finds: ['einen Messingschlüssel', 'ein Stoffband', 'einen Spielzeugvogel', 'ein Medaillon'] },
    { n: 'Das Gewächshaus', w: ['#33583f', '#173120'], f: ['#5a4630', '#2a1f12'], glow: '#fff2a8', intro: 'Hinter beschlagenem Glas wuchert alles. Zwischen Farnen hängt das letzte Schloss.', finds: ['eine Gartenschere', 'einen Samen aus Gold', 'einen Tonscherben', 'ein grünes Band'] }
  ];

  /* ---------- Gitter-Hilfen: Sudoku ---------- */
  function sdOk(g, n, br, bc, r, c, v) {
    for (var i = 0; i < n; i++) { if (g[r][i] === v || g[i][c] === v) return false; }
    var r0 = r - r % br, c0 = c - c % bc;
    for (var a = 0; a < br; a++) for (var b = 0; b < bc; b++) if (g[r0 + a][c0 + b] === v) return false;
    return true;
  }
  function sdCount(g, n, br, bc, lim) {
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (!g[r][c]) {
      var cnt = 0;
      for (var v = 1; v <= n; v++) if (sdOk(g, n, br, bc, r, c, v)) { g[r][c] = v; cnt += sdCount(g, n, br, bc, lim - cnt); g[r][c] = 0; if (cnt >= lim) return cnt; }
      return cnt;
    }
    return 1;
  }
  function sdGen(r, n, keep) {
    var br = 2, bc = n / 2, base = [], i, j;
    var dg = shuf(r, Array.apply(null, Array(n)).map(function (_, k) { return k + 1; }));
    var bands = shuf(r, Array.apply(null, Array(n / br)).map(function (_, k) { return k; })), stacks = shuf(r, Array.apply(null, Array(n / bc)).map(function (_, k) { return k; }));
    function ord(bn, sz, sh) { var o = []; sh.forEach(function (b) { shuf(r, Array.apply(null, Array(sz)).map(function (_, k) { return k; })).forEach(function (k) { o.push(b * sz + k); }); }); return o; }
    var ro = ord(0, br, bands), co = ord(0, bc, stacks);
    for (i = 0; i < n; i++) { base.push([]); for (j = 0; j < n; j++) base[i].push(dg[(bc * (ro[i] % br) + Math.floor(ro[i] / br) + co[j]) % n]); }
    var sol = base.map(function (x) { return x.slice(); }), pz = base.map(function (x) { return x.slice(); });
    var cells = shuf(r, Array.apply(null, Array(n * n)).map(function (_, k) { return k; })), left = n * n;
    for (i = 0; i < cells.length && left > keep; i++) {
      var rr = Math.floor(cells[i] / n), cc = cells[i] % n, old = pz[rr][cc]; pz[rr][cc] = 0;
      if (sdCount(pz.map(function (x) { return x.slice(); }), n, br, bc, 2) !== 1) pz[rr][cc] = old; else left--;
    }
    return { n: n, br: br, bc: bc, pz: pz, sol: sol };
  }

  /* ---------- Rätsel-Erzeuger ---------- */
  var MORSE = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..' };
  function caesar(w, k) { return w.replace(/[A-Z]/g, function (c) { return String.fromCharCode((c.charCodeAt(0) - 65 + k + 26) % 26 + 65); }); }
  function textAns(a) { return { check: function (x) { return norm(x) === norm(a); }, answer: a }; }
  function numAns(a) { return { check: function (x) { return String(x).trim().replace(/\s+/g, '') === String(a); }, answer: String(a) }; }

  var GEN = {
    caesar: function (r, d) {
      var w = words(r, d === 0 ? 4 : 5, d === 0 ? 6 : 9)[0], k = d === 0 ? RI(r, 1, 3) : d === 1 ? RI(r, 3, 7) : RI(r, 4, 12), c = caesar(w, k);
      var pair = 'A wird zu ' + caesar('A', k) + ', B wird zu ' + caesar('B', k) + '.';
      var base = textAns(w);
      return { kind: 'text', ph: 'Das Wort', title: pick(r, ['Die Geheimschrift', 'Der verschobene Zettel', 'Die Chiffre']), icon: 'scroll',
        story: 'Auf einem Zettel steht eine Geheimschrift. ' + (d === 0 ? 'Jeder Buchstabe wurde um ' + k + ' Stelle' + (k > 1 ? 'n' : '') + ' im Alphabet nach vorn geschoben.' : d === 1 ? 'Jeder Buchstabe wurde im Alphabet verschoben. ' + pair : 'Die Buchstaben wurden im Alphabet verschoben. Wie weit, steht nicht dabei.'),
        big: c, check: base.check, answer: w,
        hints: [d === 2 ? 'Es ist ein Caesar-Code: Alle Buchstaben sind gleich weit verschoben. ' + pair : 'Schiebe jeden Buchstaben im Alphabet zurück, nicht vor.', 'Das erste Zeichen ' + c[0] + ' steht für ' + w[0] + '.', 'Das Wort beginnt mit ' + w.slice(0, 2) + '.'] };
    },
    mirror: function (r, d) {
      var w = words(r, d === 0 ? 4 : 5, d === 2 ? 9 : 7)[0], t = w.split('').reverse().join(''), k = d === 2 ? 1 : 0, c = k ? caesar(t, k) : t;
      return { kind: 'text', ph: 'Das Wort', title: pick(r, ['Der Spiegel', 'Die Spiegelschrift', 'Die verkehrte Tafel']), icon: 'mirror',
        story: d === 2 ? 'Die Schrift auf dem Spiegel ist rückwärts geschrieben und jeder Buchstabe um eins im Alphabet nach vorn verschoben.' : 'Im Spiegel steht ein Wort, aber die Reihenfolge der Buchstaben ist vertauscht: Es ist rückwärts geschrieben.',
        big: c, check: textAns(w).check, answer: w,
        hints: d === 2 ? ['Zurückschieben heißt: Aus B wird A, aus C wird B und so weiter.', 'Fang hinten an: Aus dem letzten Zeichen ' + c[c.length - 1] + ' wird der erste Buchstabe ' + w[0] + '.', 'Das Wort beginnt mit ' + w.slice(0, 3) + '.'] : ['Fang beim letzten Buchstaben an und lies nach links.', 'Die ersten beiden Buchstaben sind ' + w.slice(0, 2) + '.', 'Die ersten drei Buchstaben sind ' + w.slice(0, 3) + '.'] };
    },
    a1z26: function (r, d) {
      var w = words(r, d === 0 ? 4 : 5, d === 0 ? 5 : d === 1 ? 7 : 9)[0], off = d === 2 ? RI(r, 1, 5) : 0;
      var nums = w.split('').map(function (c) { return c.charCodeAt(0) - 64 + off; });
      return { kind: 'text', ph: 'Das Wort', title: pick(r, ['Das Zahlenschloss', 'Die Nummernfolge', 'Die Schublade']), icon: 'num',
        story: 'An der Schublade hängt ein Zettel mit Zahlen. A ist 1, B ist 2 und so weiter.' + (off ? ' Auf jede Zahl wurde ' + off + ' addiert.' : ''),
        big: nums.join(' - '), check: textAns(w).check, answer: w,
        hints: [off ? 'Ziehe von jeder Zahl ' + off + ' ab und zähle dann im Alphabet ab.' : 'Zum Abzählen helfen Ankerpunkte: E ist 5, J ist 10, O ist 15, T ist 20, Y ist 25.', 'Die erste Zahl ' + nums[0] + ' steht für ' + w[0] + '.', 'Das Wort beginnt mit ' + w.slice(0, 2) + '.'] };
    },
    morse: function (r, d) {
      var w = words(r, d === 0 ? 3 : d === 1 ? 5 : 6, d === 0 ? 5 : d === 1 ? 6 : 8)[0];
      var big = w.split('').map(function (c) { return MORSE[c].replace(/\./g, '·').replace(/-/g, '–'); }).join('   ');
      return { kind: 'text', ph: 'Das Wort', title: pick(r, ['Das Funkgerät', 'Das Klopfzeichen', 'Der Lichtsignal-Code']), icon: 'dots',
        story: 'Das Funkgerät piept eine Nachricht in Morsecode. Ein Punkt ist kurz, ein Strich lang, größere Lücken trennen die Buchstaben.',
        big: big, morse: true, check: textAns(w).check, answer: w,
        hints: ['Öffne die Morse-Tabelle und übersetze Zeichengruppe für Zeichengruppe.', 'Der erste Buchstabe ist ' + w[0] + '.', 'Das Wort beginnt mit ' + w.slice(0, 2) + ' und endet auf ' + w[w.length - 1] + '.'] };
    },
    sequence: function (r, d) {
      var t = pick(r, d === 0 ? ['add', 'mul'] : d === 1 ? ['add', 'mul', 'sq', 'fib'] : ['mul', 'sq', 'fib', 'alt', 'tri']), s = [], nx, how, i;
      if (t === 'add') { var a = RI(r, 2, 20), k = RI(r, 2, d === 0 ? 5 : 12); for (i = 0; i < 6; i++) s.push(a + k * i); how = 'Der Abstand zwischen den Zahlen ist immer gleich: ' + k + '.'; }
      else if (t === 'mul') { var b = RI(r, 1, 4), m = RI(r, 2, d === 2 ? 4 : 3); for (i = 0; i < 6; i++) s.push(b * Math.pow(m, i)); how = 'Jede Zahl wird mit ' + m + ' malgenommen.'; }
      else if (t === 'sq') { var o = RI(r, 0, 5), st = RI(r, 1, 4); for (i = 0; i < 6; i++) s.push((i + st) * (i + st) + o); how = 'Es sind Quadratzahlen (' + st + '·' + st + ', ' + (st + 1) + '·' + (st + 1) + ' …)' + (o ? ' plus ' + o : '') + '.'; }
      else if (t === 'fib') { s = [RI(r, 1, 5), RI(r, 2, 8)]; for (i = 2; i < 6; i++) s.push(s[i - 1] + s[i - 2]); how = 'Jede Zahl ist die Summe der beiden Zahlen davor.'; }
      else if (t === 'alt') { var x0 = RI(r, 10, 30), p = RI(r, 3, 9), mn = RI(r, 1, 2); s = [x0]; for (i = 1; i < 6; i++) s.push(s[i - 1] + (i % 2 ? p : -mn)); how = 'Es wechseln sich +' + p + ' und -' + mn + ' ab.'; }
      else { for (i = 1; i <= 6; i++) s.push(i * (i + 1) / 2); how = 'Die Abstände sind 2, 3, 4, 5 … (Dreieckszahlen).'; }
      nx = s[5]; s = s.slice(0, 5);
      var step = t === 'add' ? 'Rechne ' + s[4] + ' + ' + k + '.' : t === 'mul' ? 'Rechne ' + s[4] + ' · ' + m + '.' : t === 'sq' ? 'Als Nächstes kommt ' + (st + 5) + '·' + (st + 5) + (o ? ' plus ' + o : '') + '.' : t === 'fib' ? 'Rechne ' + s[3] + ' + ' + s[4] + '.' : t === 'alt' ? 'Jetzt ist wieder +' + p + ' dran: ' + s[4] + ' + ' + p + '.' : 'Der nächste Abstand ist 6: Rechne ' + s[4] + ' + 6.';
      if (t === 'add' || t === 'mul' || t === 'sq' || t === 'tri') { /* s[5] ist schon die nächste Zahl */ }
      if (t === 'fib') { s = s.slice(0, 5); nx = s[3] + s[4]; }
      if (t === 'alt') { nx = s[4] + (5 % 2 ? p : -mn); }
      return { kind: 'text', ph: 'Die nächste Zahl', title: pick(r, ['Die Zahlenreihe', 'Der Zahlenstrahl', 'Das Muster an der Wand']), icon: 'num',
        story: 'An der Wand stehen Zahlen nach einem festen Muster. Welche Zahl kommt als Nächstes?', big: s.join(',   ') + ',   ?', check: numAns(nx).check, answer: String(nx),
        hints: ['Schaue, wie sich zwei Zahlen nebeneinander verändern.', how, step] };
    },
    equation: function (r, d) {
      var x = RI(r, 3, d === 0 ? 12 : 25), a = RI(r, 2, d === 0 ? 3 : 6), b = RI(r, 2, 15), c, text, step;
      if (d < 2) { c = a * x + b; text = 'Ich denke mir eine Zahl, multipliziere sie mit ' + a + ' und addiere ' + b + '. Das Ergebnis ist ' + c + '.'; step = 'Ziehe ' + b + ' von ' + c + ' ab, teile dann durch ' + a + '.'; }
      else { var e2 = RI(r, 2, 9); c = (x + b) * a - e2; text = 'Ich denke mir eine Zahl, addiere ' + b + ', multipliziere mit ' + a + ' und ziehe ' + e2 + ' ab. Das Ergebnis ist ' + c + '.'; step = 'Rechne rückwärts: erst ' + e2 + ' dazu, durch ' + a + ' teilen, dann ' + b + ' abziehen.'; }
      return { kind: 'text', ph: 'Die Zahl', title: pick(r, ['Das Rechenschloss', 'Die Zahl des Alchemisten', 'Das Denkrätsel']), icon: 'calc',
        story: text + ' Welche Zahl habe ich mir gedacht?', check: numAns(x).check, answer: String(x),
        hints: ['Rechne den Weg rückwärts.', step, d < 2 ? 'Nach dem Abziehen bleibt ' + (c - b) + '. Teile das noch durch ' + a + '.' : 'Vor dem letzten Schritt steht die Zahl ' + (x + b) + '. Ziehe davon noch ' + b + ' ab.'] };
    },
    anagram: function (r, d) {
      var w = words(r, d === 0 ? 4 : 5, d === 0 ? 5 : d === 1 ? 7 : 9)[0], s = w, t = 0;
      while (s === w && t++ < 20) s = shuf(r, w.split('')).join('');
      return { kind: 'text', ph: 'Das Wort', title: pick(r, ['Die Buchstabensuppe', 'Das Durcheinander', 'Die Magnettafel']), icon: 'shuffle',
        story: 'Auf der Tafel liegen Magnetbuchstaben durcheinander. Bringe sie in die richtige Reihenfolge.', big: s.split('').join(' '), check: textAns(w).check, answer: w,
        hints: ['Der erste Buchstabe ist ' + w[0] + '.', 'Der letzte Buchstabe ist ' + w[w.length - 1] + '.', 'Das Wort beginnt mit ' + w.slice(0, 3) + '.'] };
    },
    wall: function (r, d) {
      var mx = d === 0 ? 6 : d === 1 ? 10 : 15, b = [RI(r, 1, mx), RI(r, 1, mx), RI(r, 1, mx), RI(r, 1, mx)];
      var s = [b[0] + b[1], b[1] + b[2], b[2] + b[3]], top = s[0] + 2 * s[1] + s[2], t0 = s[0] + s[1], t1 = s[1] + s[2];
      var rows = [[top], [t0, t1], [s[0], s[1], s[2]], [b[0], 0, 0, b[3]]];
      rows[0] = [0]; rows[1] = d === 0 ? [t0, t1] : [t0, 0]; rows[2] = [s[0], d === 2 ? 0 : s[1], s[2]];
      if (d === 2) { rows[1] = [t0, 0]; rows[2] = [0, 0, 0]; rows[3] = [b[0], b[1], 0, b[3]]; }
      return { kind: 'text', ph: 'Zahl oben', title: pick(r, ['Die Zahlenmauer', 'Die Steinpyramide', 'Die Kellermauer']), icon: 'bricks',
        story: 'Jeder Stein der Mauer trägt die Summe der beiden Steine direkt darunter. Welche Zahl gehört in den obersten Stein?', wall: rows, check: numAns(top).check, answer: String(top),
        hints: d === 2 ? ['Beginne unten links: Die beiden bekannten Steine ergeben zusammen den Stein darüber.', 'Den mittleren Stein der dritten Reihe findest du durch Abziehen: ' + t0 + ' minus den linken Stein daneben.', 'Danach ist der fehlende untere Stein der mittlere Stein minus ' + b[1] + '. Rechne dann nach rechts oben weiter.'] : d === 1 ? ['Bevor du die Spitze berechnen kannst, brauchst du den fehlenden Stein direkt darunter.', 'Rechne den fehlenden Stein aus: ' + s[1] + ' + ' + s[2] + '.', 'Für die Spitze rechnest du ' + t0 + ' + (' + s[1] + ' + ' + s[2] + ').'] : ['Du brauchst nur die beiden Steine direkt unter der Spitze.', 'Rechne ' + t0 + ' + ' + t1 + '.', 'Die Zahl oben endet auf die Ziffer ' + (top % 10) + '.'] };
    },
    code: function (r, d) {
      var k = d === 2 ? 4 : 3, i, j, all = [];
      function perms(pre, rest) { if (pre.length === k) { all.push(pre); return; } for (var q = 0; q < rest.length; q++) perms(pre.concat(rest[q]), rest.slice(0, q).concat(rest.slice(q + 1))); }
      perms([], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      function fb(g, c) { var e = 0, m = 0; for (var a = 0; a < k; a++) { if (g[a] === c[a]) e++; else if (c.indexOf(g[a]) >= 0) m++; } return [e, m]; }
      var code = pick(r, all), cl = [], cand = all;
      /* Zettel sammeln, bis nur noch ein Code passt. Ab dem 13. Versuch aus den noch passenden Codes, damit es sicher endet. Die Lösung steht nie auf einem Zettel. */
      for (i = 0; cand.length > 1; i++) {
        var g = pick(r, i < 12 ? all : cand);
        if (g.join('') === code.join('')) continue;
        var f = fb(g, code), nc = cand.filter(function (c) { var x = fb(g, c); return x[0] === f[0] && x[1] === f[1]; });
        if (nc.length < cand.length) { cl.push({ g: g, f: f }); cand = nc; }
      }
      var ans = code.join(''), out = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter(function (z) { return code.indexOf(z) < 0; }).sort(function (a, b) { var f = function (z) { var z0 = cl.some(function (x) { return !x.f[0] && !x.f[1] && x.g.indexOf(z) >= 0; }); return z0 ? 2 : cl.some(function (x) { return x.g.indexOf(z) >= 0; }) ? 0 : 1; }; return f(a) - f(b); })[0];
      return { kind: 'text', ph: k + ' Ziffern', title: pick(r, ['Das Zahlenschloss', 'Der Tresor', 'Das Kombinationsschloss']), icon: 'safe',
        story: 'Am Tresor hängen ' + cl.length + ' Probierzettel eines Vorgängers. Jeder Zettel zeigt einen Versuch und wie viele Ziffern richtig sind. Im Code kommt keine Ziffer doppelt vor.',
        clues: cl, check: numAns(ans).check, answer: ans,
        hints: ['Die Ziffer ' + out + ' kommt im Code nicht vor.', 'Die Ziffer ' + code[1] + ' kommt im Code vor.', 'Die erste Ziffer ist ' + code[0] + '.'] };
    },
    sudoku: function (r, d) {
      var n = d === 2 ? 6 : 4, sd = sdGen(r, n, d === 0 ? 9 : d === 1 ? 6 : 15);
      var free = [];
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (!sd.pz[y][x]) {
        var cnt = 0; for (var v = 1; v <= n; v++) if (sdOk(sd.pz, n, sd.br, sd.bc, y, x, v)) cnt++;
        free.push([y, x, cnt]);
      }
      free.sort(function (a, b) { return a[2] - b[2]; });
      var e1 = free[0], e2 = free[1] || free[0];
      return { kind: 'sudoku', sd: sd, title: pick(r, ['Das Sudoku-Schloss', 'Die Zahlentafel', 'Das Rasterrätsel']), icon: 'grid',
        story: 'Fülle das Raster mit den Zahlen 1 bis ' + n + ' so, dass jede Zahl in jeder Zeile, Spalte und in jedem Kasten (' + sd.br + '×' + sd.bc + ') genau einmal vorkommt.',
        hints: ['Schau dir Zeile ' + (e1[0] + 1) + ', Spalte ' + (e1[1] + 1) + ' an: Welche Zahlen fehlen in Zeile, Spalte und Kasten noch?', 'In Zeile ' + (e1[0] + 1) + ', Spalte ' + (e1[1] + 1) + ' gehört eine ' + sd.sol[e1[0]][e1[1]] + '.', 'In Zeile ' + (e2[0] + 1) + ', Spalte ' + (e2[1] + 1) + ' gehört eine ' + sd.sol[e2[0]][e2[1]] + '.'], answer: 'Das Raster' };
    },
    lights: function (r, d) {
      var n = d === 0 ? 3 : d === 1 ? 4 : 5, st = new Array(n * n).fill(0), pr = [], i, tries = 0;
      function press(s, p) { var x = p % n, y = Math.floor(p / n); [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (o) { var a = x + o[0], b = y + o[1]; if (a >= 0 && a < n && b >= 0 && b < n) s[b * n + a] ^= 1; }); }
      do { st.fill(0); pr = shuf(r, st.map(function (_, k) { return k; })).slice(0, d === 0 ? 3 : d === 1 ? 5 : 7); pr.forEach(function (p) { press(st, p); }); tries++; } while (!st.some(function (x) { return x; }) && tries < 20);
      function at(p) { return 'Zeile ' + (Math.floor(p / n) + 1) + ', Spalte ' + (p % n + 1); }
      return { kind: 'lights', n: n, st: st, title: pick(r, ['Die Lichtschalter', 'Das Lichter-aus-Rätsel', 'Die Lampentafel']), icon: 'bulb',
        story: 'Ein Klick auf eine Lampe schaltet sie und ihre Nachbarn oben, unten, links und rechts um. Schalte alle Lampen aus.',
        hints: ['Die Reihenfolge der Klicks ist egal, und ein Feld musst du nie zweimal klicken.', 'Drücke „Zurücksetzen“ und klicke dann auf ' + at(pr[0]) + '.', 'Vom Anfang aus („Zurücksetzen“) löst du es mit diesen Klicks: ' + pr.slice().sort(function (a, b) { return a - b; }).map(at).join('; ') + '.'], answer: 'Alle Lampen aus' };
    }
  };
  var POOL = [['caesar', 'mirror', 'a1z26', 'morse', 'sequence', 'equation', 'anagram', 'wall', 'sudoku', 'lights', 'code'],
              ['caesar', 'mirror', 'a1z26', 'morse', 'sequence', 'equation', 'anagram', 'wall', 'sudoku', 'lights', 'code'],
              ['caesar', 'a1z26', 'morse', 'sequence', 'equation', 'anagram', 'wall', 'sudoku', 'lights', 'code', 'mirror']];
  var ICONS = {
    scroll: 'M6 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4zM9 9h7M9 13h7M9 16h4', mirror: 'M12 3c4 0 6 3 6 8s-2 8-6 8-6-3-6-8 2-8 6-8zM10 8c-1 1-1.5 2-1.5 3.5M12 20v2', num: 'M10 4L8 20M16 4l-2 16M5 9h15M4 15h15',
    dots: 'M4 12h.01M8 12h4M15 12h.01M19 12h.01M4 17h6M13 17h.01', calc: 'M6 4h12v16H6zM9 8h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01', shuffle: 'M4 7h4l8 10h4M4 17h4l3-4M13 11l3-4h4M18 5l2 2-2 2M18 15l2 2-2 2',
    bricks: 'M3 5h18v14H3zM3 10h18M3 15h18M9 5v5M15 10v5M9 15v4', safe: 'M4 4h16v16H4zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 12l2-2M20 9v2M20 14v2', grid: 'M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16', bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z'
  };
  function svgIcon(path, cls) { var s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', cls || 'icon-svg'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true'); var p = document.createElementNS(NS, 'path'); p.setAttribute('d', path); s.appendChild(p); return s; }
  var LOCK = 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5zM12 15v2.5';

  /* ---------- Spiel erzeugen ---------- */
  function build(game) {
    var r = rng(game.seed), pool = [], out = [], i, last = '';
    while (out.length < game.n) {
      if (!pool.length) {
        var base = POOL[game.diff];
        if (game.w) base = base.reduce(function (a, t) { for (var k = Math.max(1, Math.min(3, +game.w[t] || 1)); k > 0; k--) a.push(t); return a; }, []);
        pool = shuf(r, base); if (!game.w && pool[0] === last) pool.push(pool.shift());
      }
      var at0 = 0; if (game.w) while (at0 < pool.length - 1 && pool[at0] === last) at0++;
      last = pool.splice(at0, 1)[0];
      var p = GEN[last](rng(game.seed * 31 + out.length * 977 + 7), game.diff); p.type = last; p.id = out.length; out.push(p);
    }
    return out;
  }
  function puz() { var g = S.game; if (!g) return []; if (!puzCache || puzCache.key !== pkey(g)) puzCache = { key: pkey(g), list: build(g) }; return puzCache.list; }
  function pkey(g) { return g.seed + ':' + g.n + ':' + g.diff + ':' + JSON.stringify(g.w || 0); }
  /* Gewichte aus den eigenen Werten: je Rätselart +1 bei überdurchschnittlicher Zeit und +1 bei häufigen Hinweisen */
  function weights() {
    var keys = Object.keys(S.stats).filter(function (t) { return GEN[t] && S.stats[t].c > 0; }), w = {}, any = false;
    if (!keys.length) return null;
    var avg = keys.reduce(function (a, t) { return a + S.stats[t].s / S.stats[t].c; }, 0) / keys.length;
    keys.forEach(function (t) {
      var x = S.stats[t], v = 1 + (x.s / x.c > avg * 1.2 ? 1 : 0) + (x.h / x.c >= 0.5 ? 1 : 0);
      if (v > 1) { w[t] = v; any = true; }
    });
    return any ? w : null;
  }
  /* Werte je Rätselart merken; ab 10 Rätseln wird halbiert, damit neuere Ergebnisse mehr zählen */
  function note(p) {
    var g = S.game, x = S.stats[p.type] || { c: 0, s: 0, h: 0 };
    if (x.c >= 10) x = { c: x.c / 2, s: x.s / 2, h: x.h / 2 };
    S.stats[p.type] = { c: x.c + 1, s: x.s + (g.t[p.id] || 0), h: x.h + (g.hints[p.id] || 0) };
  }
  function newGame(diff, n) {
    var adapt = !!S.pref.adapt, w = adapt ? weights() : null;
    S.pref = { diff: diff, n: n, adapt: adapt };
    S.game = { seed: 1 + Math.floor(Math.random() * 2000000000), diff: diff, n: n, idx: 0, solved: {}, hints: {}, g: {}, el: 0, done: false, skipped: 0, t: {}, adapt: adapt };
    if (w) S.game.w = w;
    puzCache = null; msg = {}; save(); draw();
  }

  /* ---------- Speichern ---------- */
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
    try { if (window.saveStateToHost) window.saveStateToHost(); } catch (e) {}
  }
  function load(o) {
    if (!o || typeof o !== 'object' || o.v !== 2) return;
    var p = o.pref || {}; S.pref = { diff: Math.max(0, Math.min(2, +p.diff || 0)), n: Math.max(5, Math.min(30, +p.n || 10)), adapt: !!p.adapt };
    if (o.stats && typeof o.stats === 'object') S.stats = o.stats;
    var g = o.game;
    if (g && typeof g === 'object' && g.seed && g.n >= 5 && g.n <= 30) {
      S.game = { seed: +g.seed, diff: Math.max(0, Math.min(2, +g.diff || 0)), n: +g.n, idx: Math.max(0, Math.min(+g.n - 1, +g.idx || 0)), solved: g.solved && typeof g.solved === 'object' ? g.solved : {}, hints: g.hints && typeof g.hints === 'object' ? g.hints : {}, g: g.g && typeof g.g === 'object' ? g.g : {}, el: +g.el || 0, done: !!g.done, skipped: +g.skipped || 0, t: g.t && typeof g.t === 'object' ? g.t : {}, adapt: !!g.adapt };
      if (g.w && typeof g.w === 'object') S.game.w = g.w;
    } else S.game = null;
    puzCache = null; if (root) draw();
  }

  /* ---------- Bilder: Räume als SVG ---------- */
  function books(r, x, y, w, hgt, cols) { var s = '', cx = x; while (cx < x + w - 6) { var bw = 6 + Math.floor(r() * 8), bh = hgt - Math.floor(r() * 12); if (cx + bw > x + w) break; s += '<rect x="' + cx + '" y="' + (y + hgt - bh) + '" width="' + bw + '" height="' + bh + '" rx="1" fill="' + pick(r, cols) + '"/><rect x="' + cx + '" y="' + (y + hgt - bh + 4) + '" width="' + bw + '" height="2" fill="#ffffff" opacity=".25"/>'; cx += bw + 1; } return s; }
  var BC = ['#8c3b3b', '#3b5f8c', '#4d7a4d', '#a8803a', '#6b4a8c', '#9c5a2c', '#2f6f6f'];
  function sh(x, w) { return '<ellipse cx="' + x + '" cy="207" rx="' + w + '" ry="6" fill="#000" opacity=".28"/>'; }
  function win(x, y, w, hh, sky, moon) {
    var s = '<rect x="' + (x - 6) + '" y="' + (y - 6) + '" width="' + (w + 12) + '" height="' + (hh + 12) + '" rx="3" fill="#2a1a0c"/><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + hh + '" fill="' + sky + '"/>';
    if (moon) s += '<circle cx="' + (x + w * .7) + '" cy="' + (y + hh * .3) + '" r="12" fill="#f6f0d0"/><circle cx="' + (x + w * .7 + 5) + '" cy="' + (y + hh * .3 - 3) + '" r="10" fill="' + sky + '"/><circle cx="' + (x + 14) + '" cy="' + (y + 16) + '" r="1.6" fill="#fff"/><circle cx="' + (x + 30) + '" cy="' + (y + 40) + '" r="1.3" fill="#fff"/><circle cx="' + (x + w * .45) + '" cy="' + (y + 12) + '" r="1.3" fill="#fff"/>';
    return s + '<path d="M' + (x + w / 2) + ' ' + y + 'v' + hh + 'M' + x + ' ' + (y + hh / 2) + 'h' + w + '" stroke="#2a1a0c" stroke-width="4"/><rect x="' + (x - 10) + '" y="' + (y + hh + 6) + '" width="' + (w + 20) + '" height="6" rx="2" fill="#5a3b20"/>';
  }
  var PROPS = [
    function (r) { /* Arbeitszimmer */
      return '<ellipse cx="290" cy="238" rx="190" ry="26" fill="#7a2f3a" opacity=".55"/><ellipse cx="290" cy="238" rx="160" ry="19" fill="none" stroke="#e0b24a" stroke-width="2" opacity=".6"/>' +
        win(410, 36, 100, 60, '#1a2550', true) + '<path d="M392 30q-4 40 6 74l22-4q-8-32-2-70zM522 30q4 40-6 74l-22-4q8-32 2-70z" fill="#8a2f3f" opacity=".92"/>' +
        '<rect x="22" y="42" width="140" height="164" fill="#3b2818" stroke="#24170c" stroke-width="3"/>' + [0, 1, 2].map(function (i) { return '<rect x="28" y="' + (48 + i * 52) + '" width="128" height="46" fill="#241608"/>' + books(r, 30, 52 + i * 52, 124, 40, BC) + '<rect x="26" y="' + (94 + i * 52) + '" width="136" height="5" fill="#5a3b20"/>'; }).join('') + sh(92, 78) +
        '<rect x="196" y="56" width="92" height="66" rx="3" fill="#2a1a0c" stroke="#c9a15a" stroke-width="4"/><rect x="204" y="64" width="76" height="50" fill="#6a8fa8"/><path d="M204 114l22-30 16 18 12-14 26 26z" fill="#4d7a5a"/><circle cx="262" cy="78" r="6" fill="#f4d98a"/>' +
        '<circle cx="325" cy="86" r="26" fill="#e9dfc6" stroke="#6b4a2a" stroke-width="5"/><path d="M325 86V69M325 86l11 6M325 63v4M325 105v4M304 86h4M342 86h4" stroke="#2a1a0c" stroke-width="3" stroke-linecap="round"/>' +
        '<rect x="188" y="152" width="236" height="14" rx="3" fill="#8a6038"/><rect x="198" y="166" width="12" height="40" fill="#5a3b20"/><rect x="402" y="166" width="12" height="40" fill="#5a3b20"/><rect x="222" y="166" width="156" height="34" fill="#6b4a2a" stroke="#4a2f18" stroke-width="2"/><rect x="232" y="172" width="64" height="22" rx="2" fill="#7a5530" stroke="#4a2f18" stroke-width="2"/><circle cx="264" cy="183" r="3" fill="#e0b24a"/><rect x="304" y="172" width="64" height="22" rx="2" fill="#7a5530" stroke="#4a2f18" stroke-width="2"/><circle cx="336" cy="183" r="3" fill="#e0b24a"/>' +
        '<path d="M214 152l4-12h34l4 12zM216 140l36-3" fill="#e8dcc0" stroke="#a89870" stroke-width="1.5"/><rect x="270" y="142" width="40" height="10" fill="#c9503f"/><rect x="272" y="134" width="36" height="8" fill="#3b7a9c"/><rect x="274" y="127" width="32" height="7" fill="#e0b24a"/>' +
        '<path d="M320 152l2-18h16l2 18z" fill="#c9774a" stroke="#6b3a1a" stroke-width="1.5"/><path d="M340 138q8 0 8 7t-8 7" stroke="#6b3a1a" stroke-width="2.5" fill="none"/><path d="M326 130q-4-8 2-14M334 130q-4-8 2-14" stroke="#fff" stroke-width="2" fill="none" opacity=".6"/>' +
        '<ellipse cx="378" cy="151" rx="17" ry="4" fill="#8a6a2a" stroke="#5a4210" stroke-width="1.5"/><rect x="375" y="126" width="6" height="25" fill="#c9a15a"/><path d="M360 128q18-30 36 0z" fill="#2f6f4f" stroke="#1b4030" stroke-width="2"/><path d="M358 128h40" stroke="#1b4030" stroke-width="3" stroke-linecap="round"/><path d="M362 131h32l14 21h-60z" fill="#ffe9a8" opacity=".28"/><ellipse cx="378" cy="140" rx="46" ry="22" fill="url(#g)"/>' +
        '<rect x="252" y="176" width="72" height="30" rx="6" fill="#4a2f18" opacity=".0"/>' + sh(300, 120);
    },
    function (r) { /* Bibliothek */
      var s = ''; [[16, 172], [196, 172]].forEach(function (b) { s += '<rect x="' + b[0] + '" y="26" width="' + b[1] + '" height="180" fill="#2d1f12" stroke="#1b1208" stroke-width="3"/><path d="M' + b[0] + ' 26q' + b[1] / 2 + ' -16 ' + b[1] + ' 0" fill="#3d2a18" stroke="#1b1208" stroke-width="3"/>'; for (var i = 0; i < 5; i++) s += books(r, b[0] + 6, 32 + i * 35, b[1] - 12, 30, BC) + '<rect x="' + (b[0] + 3) + '" y="' + (62 + i * 35) + '" width="' + (b[1] - 6) + '" height="4" fill="#5a3b20"/>'; });
      s += '<path d="M372 22l12 186M386 22l12 186" stroke="#b08a50" stroke-width="5"/>' + [0, 1, 2, 3, 4, 5].map(function (i) { return '<path d="M' + (373 + i * 2) + ' ' + (50 + i * 26) + 'h13" stroke="#b08a50" stroke-width="4"/>'; }).join('');
      s += '<rect x="414" y="50" width="96" height="62" rx="3" fill="#2a1a0c" stroke="#c9a15a" stroke-width="4"/><rect x="422" y="58" width="80" height="46" fill="#7a6a4a"/><path d="M422 104q20-30 40-10t40-20v30z" fill="#4d5a3a"/><circle cx="480" cy="72" r="6" fill="#e8dcc0"/>';
      s += '<path d="M424 206v-52q0-26 26-26h26q26 0 26 26v52z" fill="#7a2f3a" stroke="#3d1218" stroke-width="3"/><rect x="418" y="160" width="22" height="46" rx="8" fill="#8a3a46" stroke="#3d1218" stroke-width="2"/><rect x="474" y="160" width="22" height="46" rx="8" fill="#8a3a46" stroke="#3d1218" stroke-width="2"/><rect x="432" y="150" width="56" height="34" rx="6" fill="#9a4a56"/><rect x="432" y="200" width="6" height="8" fill="#3b2818"/><rect x="482" y="200" width="6" height="8" fill="#3b2818"/>';
      s += '<path d="M512 206V116" stroke="#3b2818" stroke-width="4"/><path d="M500 116h24l-6-20h-12z" fill="#f4d98a" stroke="#a8803a" stroke-width="2"/><ellipse cx="470" cy="108" rx="64" ry="48" fill="url(#g)"/>';
      return s + sh(104, 90) + sh(284, 90) + sh(460, 50);
    },
    function (r) { /* Keller */
      var s = ''; for (var y = 0; y < 8; y++) for (var x = 0; x < 11; x++) { var ox = y % 2 ? 0 : 30; s += '<rect x="' + (x * 60 - ox + 2) + '" y="' + (y * 27 + 2) + '" width="56" height="23" rx="2" fill="' + pick(r, ['#585a66', '#4f515d', '#62646f', '#484a55']) + '" opacity=".75"/>'; }
      s += '<path d="M0 14h520" stroke="#6a5a4a" stroke-width="9"/><path d="M0 11h520" stroke="#8a7a6a" stroke-width="2"/><path d="M200 14v32" stroke="#222" stroke-width="3"/><path d="M190 54h20l-4-8h-12z" fill="#555"/><circle cx="200" cy="64" r="12" fill="#ffe3a0" stroke="#aa8a40" stroke-width="2"/><ellipse cx="200" cy="100" rx="140" ry="100" fill="url(#g)"/>';
      s += '<path d="M468 14v12" stroke="#7aaad0" stroke-width="2"/><circle cx="468" cy="34" r="3" fill="#7aaad0"/>';
      s += '<rect x="22" y="74" width="130" height="7" fill="#5a3b20"/><rect x="28" y="81" width="6" height="14" fill="#5a3b20"/><rect x="140" y="81" width="6" height="14" fill="#5a3b20"/>' + [['#7ac86f', 38], ['#e85a5a', 70], ['#e8c85a', 102], ['#5ab0e8', 128]].map(function (j) { return '<rect x="' + j[1] + '" y="52" width="22" height="22" rx="4" fill="' + j[0] + '" opacity=".85" stroke="#2a2a30" stroke-width="2"/><rect x="' + (j[1] + 3) + '" y="46" width="16" height="6" rx="2" fill="#8a6a3a"/>'; }).join('');
      s += [[62, 160], [150, 166]].map(function (b) { return '<path d="M' + (b[0] - 32) + ' ' + b[1] + 'q-6 26 0 44h64q6-18 0-44z" fill="#6b4524"/><ellipse cx="' + b[0] + '" cy="' + b[1] + '" rx="32" ry="10" fill="#8a6038" stroke="#3b2818" stroke-width="2"/><path d="M' + (b[0] - 33) + ' ' + (b[1] + 10) + 'q33 12 66 0M' + (b[0] - 34) + ' ' + (b[1] + 32) + 'q34 12 68 0" stroke="#9a9aa8" stroke-width="4" fill="none"/>'; }).join('');
      s += '<rect x="186" y="164" width="76" height="42" fill="#7a5530" stroke="#3b2818" stroke-width="3"/><path d="M186 178h76M224 164v42" stroke="#3b2818" stroke-width="3"/><rect x="196" y="122" width="62" height="42" fill="#8a6038" stroke="#3b2818" stroke-width="3"/><path d="M196 136h62M227 122v42" stroke="#3b2818" stroke-width="3"/><rect x="298" y="132" width="76" height="74" fill="#5a3b20" stroke="#3b2818" stroke-width="3"/>'+[0,1,2].map(function(i){return [0,1,2].map(function(j){return '<circle cx="'+(317+j*20)+'" cy="'+(152+i*22)+'" r="8" fill="#2a1a0c"/><circle cx="'+(317+j*20)+'" cy="'+(152+i*22)+'" r="5" fill="'+['#3b6a3b','#6a2a3a','#3b6a3b'][(i+j)%3]+'"/>';}).join('');}).join('')+'<rect x="396" y="56" width="104" height="66" rx="4" fill="#12121a" stroke="#888" stroke-width="5"/><path d="M414 56v66M432 56v66M450 56v66M468 56v66M486 56v66" stroke="#888" stroke-width="3"/><path d="M0 0q40 4 60 40M0 0q10 26 18 56M0 0q34 16 40 36" stroke="#fff" stroke-width="1" fill="none" opacity=".5"/><ellipse cx="420" cy="203" rx="46" ry="6" fill="#7aaad0" opacity=".3"/>';
      return s + sh(104, 80) + sh(224, 50) + sh(306, 22);
    },
    function (r) { /* Labor */
      var fl = [['#e85a5a', 70], ['#5ae88a', 126], ['#5ab0e8', 190], ['#e8c85a', 252]], s = '<rect x="22" y="160" width="300" height="12" rx="3" fill="#a8b6be" stroke="#5a6870" stroke-width="2"/><rect x="34" y="172" width="12" height="34" fill="#667680"/><rect x="298" y="172" width="12" height="34" fill="#667680"/><rect x="34" y="176" width="276" height="26" fill="#4a5860" opacity=".6"/>';
      fl.forEach(function (f, i) { var x = f[1]; s += i % 2 ? '<rect x="' + (x - 11) + '" y="118" width="22" height="42" rx="5" fill="#ffffff" opacity=".2" stroke="#cfe" stroke-width="2"/><rect x="' + (x - 9) + '" y="136" width="18" height="22" rx="4" fill="' + f[0] + '" opacity=".9"/>' : '<path d="M' + (x - 8) + ' 104h16v22l18 34h-52l18-34z" fill="#ffffff" opacity=".2" stroke="#cfe" stroke-width="2"/><path d="M' + (x - 16) + ' 146l8-12h16l8 12 8 14h-48z" fill="' + f[0] + '" opacity=".9"/>'; s += '<circle cx="' + (x + 2) + '" cy="' + (98 - i * 3) + '" r="3" fill="' + f[0] + '" opacity=".7"/><circle cx="' + (x - 4) + '" cy="' + (90 - i * 3) + '" r="2" fill="' + f[0] + '" opacity=".5"/>'; });
      s += '<path d="M280 160v-20M272 140h16" stroke="#444" stroke-width="3"/><path d="M280 126q-7 10 0 14q7-4 0-14z" fill="#ff9a3a"/><rect x="282" y="94" width="0" height="0"/>';
      s += '<rect x="22" y="38" width="124" height="6" fill="#667680"/>' + [0, 1, 2, 3].map(function (i) { return '<rect x="' + (30 + i * 30) + '" y="14" width="22" height="24" rx="4" fill="#cfe" opacity=".28" stroke="#cfe" stroke-width="2"/><rect x="' + (32 + i * 30) + '" y="24" width="18" height="12" fill="' + fl[i][0] + '" opacity=".75"/>'; }).join('');
      s += '<rect x="156" y="8" width="176" height="68" rx="4" fill="#8a6a3a" stroke="#5a3b20" stroke-width="2"/><rect x="162" y="14" width="164" height="56" rx="2" fill="#24473a" stroke="#143025" stroke-width="2"/><rect x="156" y="76" width="176" height="6" rx="2" fill="#6a4a2a"/><rect x="172" y="73" width="18" height="4" rx="1" fill="#f4f4ee"/><rect x="290" y="71" width="26" height="6" rx="1" fill="#b0643a"/>' +
        '<text x="174" y="34" font-family="Comic Sans MS, Segoe Print, cursive" font-size="13" fill="#f1f1e6">a² + b² = c²</text><text x="174" y="54" font-family="Comic Sans MS, Segoe Print, cursive" font-size="13" fill="#f1f1e6">E = m · c²</text><path d="M172 60h58" stroke="#f1f1e6" stroke-width="1.5" stroke-linecap="round"/><path d="M270 24v14l-10 18h28l-10-18V24zM266 24h26M262 44h22" stroke="#f1f1e6" stroke-width="1.6" fill="none" stroke-linejoin="round"/><circle cx="300" cy="30" r="2" fill="#f1f1e6"/><circle cx="308" cy="22" r="1.5" fill="#f1f1e6"/><ellipse cx="244" cy="110" rx="110" ry="46" fill="url(#g)"/>';
      s += '<rect x="352" y="30" width="62" height="64" rx="3" fill="#e8f0ee" stroke="#667680" stroke-width="3"/>' + [0, 1, 2, 3, 4].map(function (i) { return [0, 1, 2, 3].map(function (j) { return '<rect x="' + (356 + j * 14.5) + '" y="' + (34 + i * 12) + '" width="12" height="10" fill="' + ['#e8a0a0', '#a0c8e8', '#a0e8b8', '#e8d8a0'][(i + j) % 4] + '"/>'; }).join(''); }).join('');
      s += '<rect x="436" y="64" width="76" height="142" rx="3" fill="#5a6870" stroke="#2a3238" stroke-width="3"/><rect x="442" y="72" width="30" height="126" fill="#9bcfe0" opacity=".35" stroke="#cfe" stroke-width="2"/><rect x="476" y="72" width="30" height="126" fill="#9bcfe0" opacity=".35" stroke="#cfe" stroke-width="2"/>' + [0, 1, 2].map(function (i) { return '<path d="M444 ' + (104 + i * 36) + 'h26M478 ' + (104 + i * 36) + 'h26" stroke="#2a3238" stroke-width="3"/><rect x="450" y="' + (84 + i * 36) + '" width="9" height="20" rx="2" fill="' + fl[i][0] + '"/><rect x="484" y="' + (84 + i * 36) + '" width="9" height="20" rx="2" fill="' + fl[(i + 1) % 4][0] + '"/>'; }).join('') + '<circle cx="472" cy="136" r="2.5" fill="#e0b24a"/><circle cx="476" cy="136" r="2.5" fill="#e0b24a"/>';
      return s + sh(170, 150) + sh(474, 40);
    },
    function (r) { /* Dachboden */
      var s = '<path d="M0 0L260 0L0 140Z" fill="#241a10" opacity=".5"/><path d="M640 0L260 0L640 190Z" fill="#241a10" opacity=".5"/><path d="M0 44L260 -8M520 44L260 -8M40 206V80M480 206V80" stroke="#6a4a2a" stroke-width="12"/><path d="M40 90L150 30M480 90L370 30" stroke="#6a4a2a" stroke-width="7"/>';
      s += '<circle cx="260" cy="100" r="46" fill="#bcd0ff" stroke="#6a4a2a" stroke-width="7"/><path d="M260 54v92M214 100h92" stroke="#6a4a2a" stroke-width="5"/><circle cx="276" cy="86" r="13" fill="#fff" opacity=".7"/><path d="M226 206h68l32-100h-132z" fill="#bcd0ff" opacity=".13"/>';
      s += '<rect x="36" y="160" width="116" height="46" rx="4" fill="#7a5530" stroke="#3b2818" stroke-width="3"/><path d="M36 174h116" stroke="#3b2818" stroke-width="3"/><path d="M36 160q58-30 116 0z" fill="#8a6038" stroke="#3b2818" stroke-width="3"/><rect x="87" y="170" width="14" height="16" rx="2" fill="#e0b24a" stroke="#6b4a10" stroke-width="2"/><path d="M60 160v46M128 160v46" stroke="#4a2f18" stroke-width="3"/>';
      s += '<rect x="170" y="176" width="52" height="30" fill="#9c7a4a" stroke="#3b2818" stroke-width="2"/><rect x="178" y="150" width="40" height="26" fill="#8a6a3a" stroke="#3b2818" stroke-width="2"/><path d="M170 190h52M190 176v30" stroke="#3b2818" stroke-width="2"/>';
      s += '<path d="M330 206v-56q0-26 22-26t22 26v56z" fill="#e8e8f0" stroke="#9a9ab0" stroke-width="2" opacity=".92"/><circle cx="344" cy="142" r="3" fill="#333"/><circle cx="360" cy="142" r="3" fill="#333"/><path d="M342 156q10 8 20 0" stroke="#333" stroke-width="2" fill="none"/>';
      s += '<path d="M416 206v-60M416 146q-18 0-18-18h36q0 18-18 18z" stroke="#7a6a5a" stroke-width="3" fill="#b0643a"/><path d="M400 126q16-34 32 0z" fill="#d8c8a8" stroke="#7a6a5a" stroke-width="2"/><rect x="396" y="196" width="40" height="8" rx="2" fill="#5a4a3a"/>';
      s += '<path d="M90 20Q200 40 320 20" stroke="#5a4a3a" stroke-width="2" fill="none"/><path d="M110 28l-4 22h16zM150 33l-5 26h18zM210 37l-5 20h16z" fill="#d8b0b0" opacity=".85"/><path d="M0 0l56 4-8 58M0 0l8 58M0 0l36 30" stroke="#fff" stroke-width="1" opacity=".5" fill="none"/><ellipse cx="260" cy="130" rx="130" ry="76" fill="url(#g)"/>';
      return s + sh(94, 62) + sh(196, 34) + sh(352, 28);
    },
    function (r) { /* Gewächshaus */
      var s = '<rect width="640" height="206" fill="#bfe8d0" opacity=".22"/>';
      for (var x = 0; x <= 520; x += 52) s += '<path d="M' + x + ' 0V206" stroke="#e8f4ee" stroke-width="3" opacity=".6"/>'; for (var y = 0; y <= 200; y += 50) s += '<path d="M0 ' + y + 'H520" stroke="#e8f4ee" stroke-width="3" opacity=".6"/>';
      s += '<circle cx="440" cy="40" r="26" fill="#fff2a8"/><ellipse cx="440" cy="50" rx="120" ry="100" fill="url(#g)"/>';
      function pot(px, py) { return '<path d="M' + (px - 18) + ' ' + py + 'h36l-5 30h-26z" fill="#b0643a" stroke="#6a3a1a" stroke-width="2"/><rect x="' + (px - 21) + '" y="' + (py - 5) + '" width="42" height="8" rx="2" fill="#c9774a" stroke="#6a3a1a" stroke-width="2"/>'; }
      function leaf(cx, cy, a, cl, l) { return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + l + '" ry="' + l / 3 + '" fill="' + cl + '" stroke="#1f5a30" stroke-width="1.5" transform="rotate(' + a + ' ' + cx + ' ' + cy + ')"/>'; }
      function plant(px, py, hh, cl) { var t = '<path d="M' + px + ' ' + py + 'q-6-' + hh / 2 + ' 0-' + hh + '" stroke="#2f6a3a" stroke-width="4" fill="none"/>'; for (var i = 0; i < 6; i++) { var a = i % 2 ? 1 : -1; t += leaf(px + a * 18, py - 10 - i * hh / 6.5, a * -28, cl, 20); } return pot(px, py) + t; }
      s += '<rect x="14" y="170" width="340" height="9" rx="2" fill="#6a4a2a"/><rect x="26" y="179" width="8" height="27" fill="#5a3b20"/><rect x="334" y="179" width="8" height="27" fill="#5a3b20"/>';
      s += plant(55, 140, 100, '#3f9a55') + plant(135, 146, 62, '#5fb86a') + plant(215, 140, 100, '#2f8a4a') + plant(295, 146, 58, '#7ac86f');
      s += '<path d="M418 206v-80" stroke="#5a3b20" stroke-width="6"/><path d="M418 140q-40-30-50-70M418 130q40-30 50-70M418 120q-4-50 0-80" stroke="#2f6a3a" stroke-width="5" fill="none"/>' + leaf(374, 80, -50, '#3f9a55', 30) + leaf(462, 80, 50, '#3f9a55', 30) + leaf(418, 46, 90, '#2f8a4a', 30) + leaf(388, 110, -20, '#5fb86a', 26) + leaf(448, 110, 20, '#5fb86a', 26) + pot(418, 176).replace('y="171"', 'y="171"');
      s += '<path d="M460 206v-14h46v14z" fill="#7a8a92" stroke="#44525a" stroke-width="2"/><path d="M460 192l-12-12M462 190h44" stroke="#44525a" stroke-width="3"/><circle cx="488" cy="150" r="5" fill="#e85a5a"/><circle cx="502" cy="160" r="5" fill="#e85a5a"/><circle cx="480" cy="166" r="5" fill="#e85a5a"/>';
      return s + sh(190, 150) + sh(418, 30);
    }
  ];
  function scene(ri, done, n, seed) {
    var t = TH[ri % TH.length], r = rng(seed * 13 + ri * 7 + 3), open = done >= n, dots = '', step = Math.min(7, 76 / Math.max(1, n - 1)), i;
    for (i = 0; i < n; i++) dots += '<circle cx="' + (582 - (n - 1) * step / 2 + i * step) + '" cy="58" r="' + (n > 20 ? 2 : 2.8) + '" fill="' + (i < done ? '#ffd27a' : '#ffffff') + '" opacity="' + (i < done ? 1 : .3) + '"/>';
    var door = '<rect x="536" y="72" width="88" height="134" rx="5" fill="' + (open ? '#cfe9ff' : '#5a3b20') + '" stroke="#2a1a0c" stroke-width="4"/>' + (open ? '<rect x="544" y="80" width="72" height="118" fill="#fff" opacity=".85"/><path d="M544 198l36 -110 36 110z" fill="#fff6c8" opacity=".9"/>' : '<rect x="546" y="84" width="30" height="50" rx="2" fill="#6b4a2a" stroke="#3b2818" stroke-width="2"/><rect x="584" y="84" width="30" height="50" rx="2" fill="#6b4a2a" stroke="#3b2818" stroke-width="2"/><rect x="546" y="142" width="68" height="52" rx="2" fill="#6b4a2a" stroke="#3b2818" stroke-width="2"/>') +
      '<g transform="translate(580 150)"><path d="M-9 -4V-14a9 9 0 0 1 18 0V-4" fill="none" stroke="#d8d8de" stroke-width="6" stroke-linecap="round" transform="' + (open ? 'translate(9 -10) rotate(35)' : '') + '"/><rect x="-15" y="-4" width="30" height="24" rx="4" fill="' + (open ? '#5bb27a' : '#e0b24a') + '" stroke="#3b2818" stroke-width="2"/><circle cx="0" cy="8" r="3.5" fill="#3b2818"/></g>';
    var svg = '<svg xmlns="' + NS + '" viewBox="0 0 640 300" class="esc-scene" role="img" aria-label="' + t.n + ': ' + done + ' von ' + n + ' Schlössern geöffnet"><defs><linearGradient id="ew" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + t.w[0] + '"/><stop offset="1" stop-color="' + t.w[1] + '"/></linearGradient><linearGradient id="ef" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + t.f[0] + '"/><stop offset="1" stop-color="' + t.f[1] + '"/></linearGradient><radialGradient id="g"><stop offset="0" stop-color="' + t.glow + '" stop-opacity=".6"/><stop offset="1" stop-color="' + t.glow + '" stop-opacity="0"/></radialGradient><radialGradient id="eg" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></radialGradient></defs>' +
      '<rect width="640" height="206" fill="url(#ew)"/><rect y="206" width="640" height="94" fill="url(#ef)"/><rect y="200" width="640" height="8" fill="#000" opacity=".3"/><path d="M0 232h640M0 262h640M120 206l-60 94M300 206l-20 94M480 206l30 94" stroke="#000" stroke-width="2" opacity=".15"/>' +
      PROPS[ri % PROPS.length](r) + dots + door + '<ellipse cx="320" cy="260" rx="230" ry="26" fill="#000" opacity=".2"/><rect width="640" height="300" fill="url(#eg)"/></svg>';
    return svg;
  }

  /* ---------- Darstellung ---------- */
  function fmtT(ms) { var s = Math.floor(ms / 1000), m = Math.floor(s / 60); return m + ':' + ('0' + (s % 60)).slice(-2); }
  function isBeta() { return location.pathname.split('/')[1] === 'beta'; } /* bewusst ohne Pfad-Muster: beta-build.py schreibt feste Pfade im Code um */
  function berlinDay() { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function giftNeeded() { return isBeta() && berlinDay() < GIFT_UNTIL && !giftOk; }

  function draw() {
    if (!root) return;
    root.innerHTML = ''; drawSettings();
    if (giftNeeded()) return drawGift();
    if (!S.game) return drawSetup();
    if (S.game.done) return drawEnd();
    drawGame();
  }
  function head(sub, extra) {
    var kids = [h('span', { class: 'tag', text: sub })];
    if (extra) extra.forEach(function (x) { kids.push(x); });
    return h('div', { class: 'board-topbar' }, [h('div', { class: 'board-meta' }, kids)]);
  }
  var DL = ['Leicht', 'Mittel', 'Schwer'], DD = ['Kurze Wörter, kleine Raster, viele Starthilfen.', 'Ausgewogen: ein Mix aus allen Rätselarten.', 'Lange Wörter, größere Raster, wenig Hilfe.'], CN = [5, 10, 15, 20, 25, 30];
  function active() { return !!(S.game && !S.game.done); }
  function drawSettings() {
    var pref = S.pref, c = $('esc-counts'), d = $('esc-diffs'); if (!c || !d) return;
    pref.n = CN.reduce(function (a, b) { return Math.abs(b - pref.n) < Math.abs(a - pref.n) ? b : a; }, CN[0]);
    /* Knöpfe nur EINMAL bauen: der Glas-Wähler (app-menu.js) merkt sich die Knöpfe, neu gebaute wären für ihn unsichtbar */
    if (!c.querySelector('.seg-btn')) CN.forEach(function (n) { c.appendChild(h('button', { type: 'button', class: 'seg-btn', 'data-v': String(n), text: String(n), on: { click: function () { S.pref.n = n; setChanged(); } } })); });
    if (!d.querySelector('.seg-btn')) DL.forEach(function (l, i) { d.appendChild(h('button', { type: 'button', class: 'seg-btn', 'data-v': String(i), text: l, on: { click: function () { S.pref.diff = i; setChanged(); } } })); });
    Array.prototype.forEach.call(c.querySelectorAll('.seg-btn'), function (b) { var on = +b.getAttribute('data-v') === pref.n ? 'true' : 'false'; if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); });
    Array.prototype.forEach.call(d.querySelectorAll('.seg-btn'), function (b) { var on = +b.getAttribute('data-v') === pref.diff ? 'true' : 'false'; if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); });
    var dd = $('esc-diff-desc'); if (dd) dd.textContent = DD[pref.diff];
    var nt = $('esc-setnote'); if (nt) nt.classList.toggle('hidden', !(active() && (S.game.diff !== pref.diff || S.game.n !== pref.n || !!S.game.adapt !== !!pref.adapt)));
    var ad = $('esc-adapt'); if (ad) { ad.checked = !!pref.adapt; ad.onchange = function () { S.pref.adapt = ad.checked; setChanged(); }; }
  }
  function setChanged() { save(); drawSettings(); }
  function restart() {
    if (giftNeeded()) return;
    if (active() && window.confirm && !window.confirm('Aktuelles Spiel beenden und ein neues beginnen?')) return;
    newGame(S.pref.diff, S.pref.n);
  }
  function drawGift() {
    root.appendChild(h('div', { class: 'esc-gift' }, [
      h('div', { class: 'esc-giftico', 'aria-hidden': 'true' }, [svgIcon('M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7c-2-4-6-4-6-1.500S9 7 12 7zM12 7c2-4 6-4 6-1.500S15 7 12 7z', 'icon-svg')]),
      h('h2', { text: 'Dies ist ein Weihnachtsgeschenk für Jakob' }),
      h('p', { text: 'Jakob, bitte noch nicht weiterklicken: Lass dich überraschen. Alle anderen Tester können hier Escape ausprobieren.' }),
      h('button', { type: 'button', class: 'btn btn-primary', text: 'Weiter zum Testen', on: { click: function () { giftOk = true; draw(); } } })
    ]));
  }
  function drawSetup() {
    root.appendChild(head('Bereit zum Ausbruch?'));
    var sc = h('div', { class: 'esc-scenewrap' }); sc.innerHTML = scene(0, 0, 8, 5); root.appendChild(sc);
    root.appendChild(h('p', { class: 'esc-box', text: 'Du bist eingesperrt. Löse alle Rätsel, um die Schlösser der Reihe nach zu öffnen. Jedes Spiel wird neu zusammengewürfelt: andere Rätsel, andere Zahlen, andere Wörter. Anzahl und Schwierigkeit stellst du oben in den Rätsel-Einstellungen ein.' }));
    root.appendChild(h('div', { class: 'btn-row esc-c2 esc-row' }, [h('button', { type: 'button', class: 'btn btn-primary', text: 'Spiel starten', on: { click: function () { newGame(S.pref.diff, S.pref.n); } } })]));
  }
  function counts() { var g = S.game, c = 0; for (var k in g.solved) if (g.solved[k]) c++; return c; }
  function hintsTotal() { var t = 0, k; for (k in S.game.hints) t += S.game.hints[k]; return t; }

  function drawGame() {
    var g = S.game, list = puz(), p = list[g.idx], done = counts(), room = Math.min(TH.length - 1, Math.floor(g.idx * Math.min(TH.length, Math.max(1, Math.ceil(g.n / 5))) / g.n)), th = TH[room];
    var first = g.idx === 0 || Math.floor((g.idx - 1) * Math.min(TH.length, Math.max(1, Math.ceil(g.n / 5))) / g.n) !== Math.floor(g.idx * Math.min(TH.length, Math.max(1, Math.ceil(g.n / 5))) / g.n);
    root.appendChild(head(th.n + ' · Rätsel ' + (g.idx + 1) + ' von ' + g.n, [h('span', { class: 'stat-pill', text: done + ' von ' + g.n + ' offen' }), h('span', { class: 'stat-pill esc-timer', title: 'Zeit', text: fmtT(g.el) })]));
    var sc = h('div', { class: 'esc-scenewrap' }); sc.innerHTML = scene(room, done, g.n, g.seed); root.appendChild(sc);
    root.appendChild(h('div', { class: 'esc-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(g.n), 'aria-valuenow': String(done) }, [h('i', { style: 'width:' + Math.round(done / g.n * 100) + '%' })]));
    root.appendChild(h('div', { class: 'esc-meta' }, [h('span', { text: 'Hinweise: ' + hintsTotal() })]));
    if (first) root.appendChild(h('p', { class: 'esc-box', text: th.intro }));
    if (msg.find) root.appendChild(h('p', { class: 'esc-box ok', text: msg.find }));
    var card = h('div', { class: 'esc-card' });
    card.appendChild(h('div', { class: 'esc-ch' }, [h('span', { class: 'esc-pic' }, [svgIcon(ICONS[p.icon] || LOCK)]), h('h3', { text: p.title })]));
    card.appendChild(h('p', { class: 'esc-story', text: p.story }));
    body(card, p, g);
    var hn = g.hints[p.id] || 0;
    for (var i = 0; i < hn; i++) card.appendChild(h('div', { class: 'esc-hint', text: 'Hinweis ' + (i + 1) + ': ' + p.hints[i] }));
    var row = h('div', { class: 'esc-row' });
    if (hn < 3) { var hb = h('button', { type: 'button', class: 'btn', on: { click: function () { g.hints[p.id] = hn + 1; save(); draw(); } } }); hb.innerHTML = '<svg class="rs-bulb" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><g class="rs-light"><path fill="currentColor" d="M12 6a5 5 0 0 0-3 9c.5.4.8 1 .8 1.8h4.4c0-.8.3-1.4.8-1.8a5 5 0 0 0-3-9z"/><path d="M12 1v1.5M3.5 4.5l1.2 1.2M20.5 4.5l-1.2 1.2M1.5 11H3M21 11h1.5"/></g><path d="M10 19.5h4M11 22h2"/></svg><span>' + (hn ? 'Nächster Hinweis' : 'Hinweis') + '</span>'; row.appendChild(hb); }
    else row.appendChild(h('button', { type: 'button', class: 'btn', text: 'Rätsel überspringen', on: { click: function () { if (window.confirm && !window.confirm('Rätsel überspringen? Das Schloss öffnet sich, zählt aber als übersprungen.')) return; g.skipped++; advance(p, true); } } }));
    card.appendChild(row);
    root.appendChild(card);
  }
  function advance(p, skipped) {
    var g = S.game, th = TH[Math.min(TH.length - 1, Math.floor(g.idx * Math.min(TH.length, Math.max(1, Math.ceil(g.n / 5))) / g.n))];
    note(p); g.solved[p.id] = skipped ? 2 : 1; msg = {}; if (!skipped) msg.find = 'Das Schloss springt auf! Du findest ' + pick(rng(g.seed + p.id), th.finds) + '.';
    if (g.idx + 1 >= g.n) { g.done = true; save(); draw(); return; }
    g.idx++; save(); draw();
    try { root.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
  }

  function body(card, p, g) {
    if (p.kind === 'text') {
      if (p.big) card.appendChild(p.morse ? h('div', { class: 'esc-big morse', role: 'img', 'aria-label': 'Morsecode: ' + p.big }, p.big.split('   ').map(morseSign)) : h('div', { class: 'esc-big', text: p.big }));
      if (p.morse) card.appendChild(morseTable());
      if (p.wall) card.appendChild(wall(p.wall));
      if (p.clues) card.appendChild(clues(p.clues));
      var inp = h('input', { type: 'text', class: 'esc-in', placeholder: p.ph, 'aria-label': 'Antwort', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
      var fb = h('p', { class: 'esc-fb' + (msg.bad ? ' bad' : ''), text: msg.bad || '', 'aria-live': 'polite' });
      function go() { if (!inp.value.trim()) return; if (p.check(inp.value)) advance(p, false); else { msg = { bad: 'Das passt nicht. Schau noch einmal genau hin.' }; fb.className = 'esc-fb bad'; fb.textContent = msg.bad; inp.select(); } }
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
      card.appendChild(h('div', { class: 'esc-row' }, [inp, (function (b) { b.innerHTML = '<svg class="rs-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM7 12l3 3 7-7"/></svg><span>Prüfen</span>'; return b; })(h('button', { type: 'button', class: 'btn btn-primary', on: { click: go } }))])); card.appendChild(fb);
    } else if (p.kind === 'sudoku') sudoku(card, p, g);
    else lights(card, p, g);
  }
  /* Punkte und Striche werden gezeichnet: als Schriftzeichen verschmelzen die Striche je nach Gerät zu einer Linie */
  function morseSign(code) { return h('span', { class: 'esc-ms' }, code.split('').map(function (c) { return h('i', { class: c === '.' || c === '·' ? 'dit' : 'dah' }); })); }
  function morseTable() {
    var d = h('details', { class: 'esc-nb' }, [h('summary', { text: 'Morse-Tabelle' })]), t = h('div', { class: 'esc-mt' });
    Object.keys(MORSE).forEach(function (k) { t.appendChild(h('span', { class: 'esc-mk', role: 'img', 'aria-label': k + ' ' + MORSE[k] }, [h('b', { text: k }), morseSign(MORSE[k])])); });
    d.appendChild(t); return d;
  }
  function wall(rows) {
    var w = h('div', { class: 'esc-wall', role: 'img', 'aria-label': 'Zahlenmauer' });
    rows.forEach(function (row, ri) { var rw = h('div', { class: 'esc-wr' }); row.forEach(function (v, ci) { var q = ri === 0 || !v; rw.appendChild(h('span', { class: 'esc-brick' + (q ? ' q' : ''), text: q ? '?' : String(v) })); }); w.appendChild(rw); });
    return w;
  }
  function clues(cl) {
    var w = h('div', { class: 'esc-clues' });
    cl.forEach(function (c) { w.appendChild(h('div', { class: 'esc-clue' }, [h('span', { class: 'esc-cg', text: c.g.join(' ') }), h('span', { class: 'esc-cf', text: c.f[0] === 0 && c.f[1] === 0 ? 'keine Ziffer richtig' : c.f[0] + ' am richtigen Platz, ' + c.f[1] + ' richtig, aber am falschen Platz' })])); });
    return w;
  }
  function sudoku(card, p, g) {
    var sd = p.sd, n = sd.n, cur = g.g[p.id] || sd.pz.map(function (r) { return r.slice(); }), cells = [];
    var grid = h('div', { class: 'esc-g', style: 'grid-template-columns:repeat(' + n + ',44px)', role: 'group', 'aria-label': 'Sudoku' });
    function paint() {
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
        var v = cur[r][c], bad = false;
        if (v && !sd.pz[r][c]) { cur[r][c] = 0; bad = !sdOk(cur, n, sd.br, sd.bc, r, c, v); cur[r][c] = v; }
        cells[r][c].className = 'esc-c' + (sd.pz[r][c] ? ' giv' : '') + (bad ? ' bad' : '') + ((c % sd.bc === sd.bc - 1 && c < n - 1) ? ' br' : '') + ((r % sd.br === sd.br - 1 && r < n - 1) ? ' bb' : '');
      }
    }
    for (var r = 0; r < n; r++) { cells.push([]); for (var c = 0; c < n; c++) (function (r, c) {
      var inp = h('input', { type: 'text', inputmode: 'numeric', maxlength: '1', 'aria-label': 'Zeile ' + (r + 1) + ', Spalte ' + (c + 1), autocomplete: 'off' });
      inp.value = cur[r][c] ? String(cur[r][c]) : '';
      if (sd.pz[r][c]) inp.disabled = true;
      inp.addEventListener('input', function () {
        var v = parseInt(inp.value, 10); if (!(v >= 1 && v <= n)) { v = 0; inp.value = ''; } cur[r][c] = v; g.g[p.id] = cur; save(); paint();
        var ok = true; for (var a = 0; a < n; a++) for (var b = 0; b < n; b++) if (cur[a][b] !== sd.sol[a][b]) ok = false;
        if (ok) advance(p, false);
      });
      cells[r].push(inp); grid.appendChild(inp);
    })(r, c); }
    paint(); card.appendChild(grid);
  }
  function lights(card, p, g) {
    var n = p.n, st = g.g[p.id] ? g.g[p.id].slice() : p.st.slice(), cells = [];
    var grid = h('div', { class: 'esc-g lights', style: 'grid-template-columns:repeat(' + n + ',48px)', role: 'group', 'aria-label': 'Lichter' });
    function paint() { cells.forEach(function (b, i) { b.className = 'esc-l' + (st[i] ? ' on' : ''); b.setAttribute('aria-pressed', st[i] ? 'true' : 'false'); }); }
    function flip(i) { var x = i % n, y = Math.floor(i / n); [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (o) { var a = x + o[0], b = y + o[1]; if (a >= 0 && a < n && b >= 0 && b < n) st[b * n + a] ^= 1; }); }
    for (var i = 0; i < n * n; i++) (function (i) {
      var b = h('button', { type: 'button', 'aria-label': 'Lampe Zeile ' + (Math.floor(i / n) + 1) + ', Spalte ' + (i % n + 1) });
      b.addEventListener('click', function () { flip(i); g.g[p.id] = st.slice(); save(); paint(); if (!st.some(function (x) { return x; })) advance(p, false); });
      cells.push(b); grid.appendChild(b);
    })(i);
    paint(); card.appendChild(grid);
    card.appendChild(h('div', { class: 'esc-row' }, [h('button', { type: 'button', class: 'btn', text: 'Zurücksetzen', on: { click: function () { delete g.g[p.id]; save(); draw(); } } })]));
  }

  function drawEnd() {
    var g = S.game, h3 = hintsTotal(), sk = g.skipped, stars = Math.max(1, 3 - (h3 > g.n ? 1 : 0) - (sk > 0 ? 1 : 0) - (h3 > g.n * 2.5 ? 1 : 0)), labels = ['Leicht', 'Mittel', 'Schwer'];
    root.appendChild(head('Geschafft!'));
    var sc = h('div', { class: 'esc-scenewrap' }); sc.innerHTML = scene(TH.length - 1, g.n, g.n, g.seed); root.appendChild(sc);
    root.appendChild(h('div', { class: 'esc-end' }, [
      h('h3', { text: 'Du bist entkommen!' }),
      h('p', { text: 'Alle ' + g.n + ' Schlösser sind offen. Schwierigkeit: ' + labels[g.diff] + ' · Zeit: ' + fmtT(g.el) + ' · Hinweise: ' + h3 + (sk ? ' · Übersprungen: ' + sk : '') }),
      h('p', { class: 'esc-stars', 'aria-label': stars + ' von 3 Sternen', text: '★'.repeat(stars) + '☆'.repeat(3 - stars) }),
      h('div', { class: 'esc-row esc-c2' }, [
        h('button', { type: 'button', class: 'btn btn-primary', text: 'Nochmal (neue Rätsel)', on: { click: function () { newGame(g.diff, g.n); } } })
      ])
    ]));
  }

  /* ---------- Zeit ---------- */
  function tick() {
    var g = S.game; if (!g || g.done || !root || giftNeeded() || document.visibilityState === 'hidden' || !root.offsetParent) return;
    g.el += 1000; ticks++; var cur = puz()[g.idx]; if (cur) g.t[cur.id] = (g.t[cur.id] || 0) + 1; var t = root.querySelector('.esc-timer'); if (t) t.textContent = fmtT(g.el);
    if (ticks % 10 === 0) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  }

  /* Die Seite kann von einer Seite ohne escape.css aus geöffnet worden sein (z. B. Start): Stil dann nachladen */
  function ensureCss() { try { if (!document.querySelector('link[href*="css/escape.css"]')) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/beta/css/escape.css'; document.head.appendChild(l); } } catch (e) {} }
  function init() {
    ensureCss();
    root = $('esc-root'); if (!root) return;
    try { load(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) {}
    if (window.__rsEscPending) load(window.__rsEscPending);
    draw(); tickT = setInterval(tick, 1000);
  }
  /* Spielverlauf (js/history/play-history.js): Momentaufnahme, Öffnen, frischer Stand für geteilte Links */
  function hsh(t) { var x = 5381; for (var i = 0; i < t.length; i++) x = ((x << 5) + x + t.charCodeAt(i)) | 0; return (x >>> 0).toString(36); }
  function gvSnap() {
    var g = S.game; if (!g) return null;
    var done = counts(), started = done > 0 || hintsTotal() > 0 || Object.keys(g.g || {}).length > 0 || g.el >= 20000;
    return { id: 'escape_' + g.seed, type: 'escape', size: g.n, diff: g.diff, started: started, done: !!g.done, pct: g.done ? 100 : Math.min(99, Math.round(done / g.n * 100)),
      sig: hsh(JSON.stringify([g.idx, g.solved, g.hints, g.g, g.skipped, g.done])) + ':' + Math.floor(g.el / 30000),
      data: { seed: g.seed, diff: g.diff, n: g.n, w: g.w, adapt: g.adapt }, state: { t: g.t, idx: g.idx, solved: g.solved, hints: g.hints, g: g.g, el: g.el, done: !!g.done, skipped: g.skipped } };
  }
  function fresh() { return { idx: 0, solved: {}, hints: {}, g: {}, el: 0, done: false, skipped: 0, t: {} }; }
  function gvOpen(d, st) {
    st = st || fresh();
    load({ v: 2, pref: S.pref, game: { seed: d.seed, diff: d.diff, n: d.n, w: d.w, adapt: d.adapt, t: st.t, idx: st.idx, solved: st.solved, hints: st.hints, g: st.g, el: st.el, done: st.done, skipped: st.skipped } });
    msg = {}; save(); draw();
  }
  window.RSESC = { gvSnap: gvSnap, gvOpen: gvOpen, fresh: fresh, restart: restart, get: function () { return S; }, load: load, show: function () { if (root) draw(); }, gen: function (seed, diff, n, w) { return build({ seed: seed, diff: diff, n: n, w: w }); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
