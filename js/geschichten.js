/* ======================================================================
   Rätsel und ihre Geschichten: Auswahl, Geschichte, Fakten und 3D-Globus (globe.gl per CDN).
   Der Globus wird erst beim ersten Klick geladen und bleibt danach bestehen: Beim Wechsel
   zwischen Rätseln dreht er direkt weiter. Ohne Internet erscheint ein Hinweis, die Geschichte bleibt lesbar.
   ====================================================================== */
(function () {
  'use strict';
  var GLOBE_JS = 'https://cdn.jsdelivr.net/npm/globe.gl@2.35.0/dist/globe.gl.min.js';
  var EARTH = 'https://cdn.jsdelivr.net/npm/three-globe@2.35.0/example/img/earth-blue-marble.jpg';
  var MODES = {
    sat: { url: function (x, y, l) { return 'https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/' + l + '/' + y + '/' + x; }, src: 'Satellitenbilder: Esri, Maxar, Earthstar Geographics und die GIS-Anwender-Community. Globus: globe.gl.' },
    map: { url: function (x, y, l) { return 'https://services.arcgisonline.com/arcgis/rest/services/World_Street_Map/MapServer/tile/' + l + '/' + y + '/' + x; }, src: 'Karte: Esri, HERE, Garmin, OpenStreetMap-Mitwirkende und die GIS-Anwender-Community. Globus: globe.gl.' }
  };
  var mode = 'sat';
  var EUROPE = { lat: 50, lng: 10, altitude: 2.6 };

  var DATA = [
    { k: 'raetslio', n: 'Rätslio', pins: [{ t: 'Deutschland', lat: 51.2, lng: 10.4 }], facts: [['Land', 'Deutschland'], ['Art', 'Eigenes Rätsel dieser Seite']],
      p: ['Rätslio ist ein eigenes Rätsel, das für diese Seite entstanden ist, weil wir ein Rätsel haben wollten, das es nirgends sonst gibt.', 'Man zeichnet einen Weg, und ein Zwilling läuft auf der gespiegelten Hälfte mit vertauschten Richtungen mit. Der Name der Seite ist zugleich der Name des Rätsels.'] },
    { k: 'sudoku', n: 'Sudoku', pins: [{ t: 'USA', lat: 39.8, lng: -98.6 }, { t: 'Japan', lat: 36.2, lng: 138.3 }], facts: [['Länder', 'USA, Japan'], ['Jahr', '1979 (USA), 1984 (Japan)'], ['Erfinder', 'Howard Garns']],
      p: ['Der Vorläufer, das „Number Place“, erschien 1979 in einem amerikanischen Rätselheft. Erfunden hat es der Architekt Howard Garns.', 'Den Durchbruch erlebte es in Japan: Der Verlag Nikoli brachte es 1984 heraus und gab ihm den Namen „Sudoku“, etwa „einzelne Zahl“. Weltweit bekannt wurde es ab 2004, als Zeitungen in Großbritannien es druckten.', 'Die Regel ist einfach: In jeder Zeile, Spalte und jedem 3×3-Block steht jede Ziffer von 1 bis 9 genau einmal.'] },
    { k: 'binoxxo', n: 'Binoxxo', pins: [{ t: 'Belgien', lat: 50.6, lng: 4.7 }], facts: [['Land', 'Belgien'], ['Jahr', '2009'], ['Erfinder', 'Peter De Schepper und Frank Coussement']],
      p: ['Das Rätsel ist unter den Namen Takuzu und Binairo bekannt und wurde 2009 von den Belgiern Peter De Schepper und Frank Coussement erfunden. Im deutschsprachigen Raum heißt es Binoxxo. Daneben wird als Urheber des Rätsels (unter dem Namen „Tohu wa Vohu“) auch der Italiener Adolfo Zanellati genannt, die Frage der Urheberschaft ist also nicht ganz geklärt.', 'Gefüllt wird ein Gitter mit zwei Zeichen, in jeder Zeile und Spalte gleich oft, und nie mehr als zwei gleiche nebeneinander.'] },
    { k: 'hitori', n: 'Hitori', pins: [{ t: 'Japan', lat: 36.2, lng: 138.3 }], facts: [['Land', 'Japan'], ['Jahr', '1990'], ['Verlag', 'Nikoli']],
      p: ['„Hitori ni shite kure“ heißt „lass mich allein“. Das Rätsel erschien erstmals 1990 in Japan im Heft des Verlags Nikoli.', 'Man schwärzt Zahlen so, dass keine Zahl in einer Zeile oder Spalte doppelt vorkommt, ohne dass schwarze Felder aneinanderstoßen oder die weißen Felder getrennt werden.'] },
    { k: 'labyrinth', n: 'Labyrinth', pins: [{ t: 'Kreta, Griechenland', lat: 35.2, lng: 25.0 }], facts: [['Land', 'Griechenland (Kreta)'], ['Sage', 'Minotaurus und Theseus']],
      p: ['Das berühmteste Labyrinth der Sage lag auf Kreta: Dädalus baute es für König Minos, und Theseus tötete darin den Minotaurus.', 'Labyrinthe gibt es aber schon viel länger, als Muster auf Münzen, Mosaiken und in Gärten. Der Ursprung des Labyrinths als Rätsel zum Lösen liegt im Dunkeln. Ob die Sage auf den Palast von Knossos zurückgeht, ist unter Forschern umstritten.'] },
    { k: 'magic', n: 'Magisches Quadrat', pins: [{ t: 'China', lat: 34.5, lng: 109.5 }, { t: 'Deutschland', lat: 51.2, lng: 10.4 }], facts: [['Länder', 'China, Deutschland'], ['Älteste Überlieferung', 'Lo Shu'], ['Berühmte Darstellung', 'Dürer, „Melencolia I“, 1514']],
      p: ['Die älteste Überlieferung ist das chinesische Lo Shu, das der Legende nach ein Schildkrötenpanzer zeigte. Man nennt oft die Zeit um 2200 v. Chr., belegt sind magische Quadrate in China aber erst deutlich später.', 'Albrecht Dürer zeigte 1514 in seinem Kupferstich „Melencolia I“ ein magisches Quadrat mit der Jahreszahl im unteren Feld.', 'Bei allen ergeben Zeilen, Spalten und Diagonalen dieselbe Summe.'] },
    { k: 'mauer', n: 'Zahlenmauer', pins: [], note: 'Der Ursprung ist unklar.', facts: [['Ursprung', 'Unklar'], ['Bekannt aus', 'Mathematikunterricht der Grundschule']],
      p: ['Die Zahlenmauer, auch Zahlenpyramide, ist vor allem als Übung im Mathematikunterricht der Grundschule bekannt. Jeder Stein ist die Summe der zwei darunterliegenden.', 'Wer sie erfunden hat und wo, ist nicht belegt.'] },
    { k: 'wortsuche', n: 'Suchsel', pins: [{ t: 'USA', lat: 39.8, lng: -98.6 }], facts: [['Land', 'USA'], ['Jahr', '1968'], ['Zugeschrieben', 'Norman E. Gibat']],
      p: ['Das Suchsel wird Norman E. Gibat zugeschrieben, der es 1968 in einer US-Zeitung veröffentlichte. Im Deutschen heißt es Wortsuche oder Suchsel.', 'Gesuchte Wörter verstecken sich waagerecht, senkrecht oder diagonal, auch rückwärts, im Buchstabengitter.'] }
  ];

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var globes = [], globe = null, loading = false, failed = false, cur = null, built = false;

  function css() {
    var s = document.createElement('style');
    s.textContent = '#gs-chips{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 4px}'
      + '.gs-chip{min-height:44px;padding:0 16px;border-radius:999px;border:1.5px solid color-mix(in srgb,currentColor 25%,transparent);background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer}'
      + '#gs-modes{display:flex;gap:8px;margin-top:14px}.gs-mode{min-height:44px;padding:0 16px;border-radius:999px;border:1.5px solid color-mix(in srgb,currentColor 25%,transparent);background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer}.gs-mode[aria-pressed="true"]{background:var(--accent,#3c5a6e);border-color:var(--accent,#3c5a6e);color:#fff}#gs-src{font-size:.8rem;opacity:.7;margin:6px 0 0}'
      + '.gs-chip[aria-pressed="true"]{background:var(--accent,#3c5a6e);border-color:var(--accent,#3c5a6e);color:#fff}'
      + '#gs-detail{margin-top:16px}#gs-detail h3{margin:0 0 8px;font-size:1.3rem}#gs-detail p{line-height:1.6;margin:0 0 10px}'
      + '#gs-facts{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;margin:14px 0 0;font-size:.95rem}#gs-facts dt{opacity:.7}#gs-facts dd{margin:0}'
      + '#gs-globe{width:100%;height:320px;margin-top:14px;border-radius:16px;overflow:hidden;display:flex;align-items:center;justify-content:center;text-align:center;background:color-mix(in srgb,currentColor 6%,transparent)}'
      + '.gs-pin{font-size:26px;line-height:1;transform:translate(-50%,-100%);pointer-events:none;filter:drop-shadow(0 2px 2px rgba(0,0,0,.5))}'
      + '.gs-pin span{display:block;font-size:11px;font-weight:700;color:#fff;background:rgba(0,0,0,.6);border-radius:6px;padding:1px 6px;margin:0 auto;width:max-content}';
    document.head.appendChild(s);
  }

  function build() {
    if (built) return; built = true; css();
    $('gs-chips').innerHTML = DATA.map(function (d) { return '<button type="button" class="gs-chip" data-k="' + d.k + '" aria-pressed="false">' + esc(d.n) + '</button>'; }).join('');
    $('gs-modes').addEventListener('click', function (e) { var b = e.target.closest('.gs-mode'); if (b) setMode(b.getAttribute('data-m')); });
    $('gs-chips').addEventListener('click', function (e) { var b = e.target.closest('.gs-chip'); if (b) pick(b.getAttribute('data-k')); });
  }

  function loadGlobe(cb) {
    if (window.Globe) { cb(true); return; }
    if (navigator.onLine === false) { cb(false); return; }
    if (loading) { return; }
    loading = true;
    var s = document.createElement('script');
    s.src = GLOBE_JS; s.async = true;
    s.onload = function () { loading = false; cb(!!window.Globe); };
    s.onerror = function () { loading = false; failed = true; cb(false); };
    document.head.appendChild(s);
  }

  function msg(t) { var el = $('gs-globe'); killGlobes(); el.innerHTML = '<p style="margin:0;padding:16px">' + esc(t) + '</p>'; }

  /* Blickpunkt: ein Pin = Land heranzoomen; zwei Pins = Mittelpunkt und so weit heraus, dass beide sichtbar sind */
  function view(pins) {
    if (!pins.length) return EUROPE;
    var r = Math.PI / 180;
    if (pins.length === 1) return { lat: pins[0].lat, lng: pins[0].lng, altitude: 1.3 };
    var v = pins.map(function (p) { return [Math.cos(p.lat * r) * Math.cos(p.lng * r), Math.cos(p.lat * r) * Math.sin(p.lng * r), Math.sin(p.lat * r)]; });
    var m = [0, 1, 2].map(function (i) { return (v[0][i] + v[1][i]) / 2; });
    var len = Math.sqrt(m[0] * m[0] + m[1] * m[1] + m[2] * m[2]) || 1;
    var ang = Math.acos(Math.max(-1, Math.min(1, v[0][0] * v[1][0] + v[0][1] * v[1][1] + v[0][2] * v[1][2]))) / r;
    return { lat: Math.asin(m[2] / len) / r, lng: Math.atan2(m[1], m[0]) / r, altitude: Math.min(4, Math.max(1.4, ang / 45 + 0.7)) };
  }

  function killGlobes() { globes.forEach(function (g) { try { if (g._destructor) g._destructor(); } catch (e) {} }); globes = []; }

  function show(d) {
    var el = $('gs-globe'); killGlobes(); el.innerHTML = '';
    var groups = d.pins.length > 1 ? d.pins.map(function (p) { return [p]; }) : [d.pins];
    var w = Math.floor((el.clientWidth || 320) / groups.length);
    groups.forEach(function (pins) {
      var box = document.createElement('div'); box.style.cssText = 'width:' + w + 'px;height:320px;flex:none'; el.appendChild(box);
      var g = window.Globe()(box)
        .width(w).height(320)
        .backgroundColor('rgba(0,0,0,0)')
        .globeImageUrl(EARTH)
        .globeTileEngineUrl(MODES[mode].url)
        .htmlElementsData(pins)
        .htmlLat('lat').htmlLng('lng').htmlAltitude(0.01)
        .htmlElement(function (p) { var e = document.createElement('div'); e.className = 'gs-pin'; e.innerHTML = '📍<span>' + esc(p.t) + '</span>'; return e; });
      g.controls().autoRotate = false;
      g.pointOfView(EUROPE, 0);
      g.pointOfView(view(pins), 1800);
      globes.push(g);
    });
    $('gs-note').textContent = d.pins.length ? '' : (d.note ? d.note : '');
    setLabels();
  }

  function setLabels() {
    Array.prototype.forEach.call(document.querySelectorAll('.gs-mode'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-m') === mode ? 'true' : 'false'); });
    var s = $('gs-src'); if (s) s.textContent = MODES[mode].src;
  }

  function setMode(m) { mode = m; if (cur && globes.length) show(cur); else setLabels(); }

  function pick(k) {
    var d = DATA.filter(function (x) { return x.k === k; })[0]; if (!d) return;
    cur = d;
    Array.prototype.forEach.call(document.querySelectorAll('.gs-chip'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-k') === k ? 'true' : 'false'); });
    $('gs-hint').classList.add('hidden');
    var box = $('gs-detail'); box.classList.remove('hidden');
    $('gs-title').textContent = d.n;
    $('gs-text').innerHTML = d.p.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('');
    $('gs-facts').innerHTML = d.facts.map(function (f) { return '<dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd>'; }).join('');
    if (window.Globe) { show(d); return; }
    $('gs-globe').textContent = 'Globus wird geladen …';
    loadGlobe(function (ok) {
      if (!ok) { msg('Für den Globus brauchst du Internet.'); return; }
      if (cur) show(cur);
    });
  }

  window.RSGESCH = { show: function () { build(); } };
})();
