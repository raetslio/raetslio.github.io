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

  /* Zuordnung Rätsel -> Seite zum Spielen */
  var PLAY = { raetslio: '/raetslio/', sudoku: '/sudoku/', binoxxo: '/binoxxo/', hitori: '/hitori/', labyrinth: '/labyrinth/', magic: '/magisches-quadrat/', mauer: '/zahlenmauer/', wortsuche: '/suchsel/' };

  /* Eigene Zeichnungen (SVG, keine fremden Bilder, funktionieren offline und in Hell/Dunkel) */
  function grid(n, c, f, thick) {
    var w = n * c, o = '<svg viewBox="-2 -2 ' + (w + 4) + ' ' + (w + 4) + '" width="' + Math.min(w + 4, 260) + '" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" aria-hidden="true">';
    for (var r = 0; r < n; r++) for (var q = 0; q < n; q++) {
      var e = f(r, q) || {};
      o += '<rect x="' + q * c + '" y="' + r * c + '" width="' + c + '" height="' + c + '" fill="' + (e.bg || 'none') + '" stroke-opacity=".35" stroke-width="1"/>';
      if (e.t != null) o += '<text x="' + (q * c + c / 2) + '" y="' + (r * c + c * 0.7) + '" text-anchor="middle" font-size="' + (c * 0.55) + '" font-family="system-ui,sans-serif" font-weight="600" fill="' + (e.fg || 'currentColor') + '" stroke="none">' + e.t + '</text>';
    }
    o += '<rect x="0" y="0" width="' + w + '" height="' + w + '" stroke-width="2.5"/>';
    if (thick) for (var i = thick; i < n; i += thick) o += '<path d="M' + i * c + ' 0V' + w + 'M0 ' + i * c + 'H' + w + '" stroke-width="2"/>';
    return o + '</svg>';
  }
  var SVG = {
    raetslio: function () {
      return '<svg viewBox="0 0 220 110" width="260" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="216" height="106" rx="8" stroke-opacity=".4" stroke-width="2"/><path d="M110 8V102" stroke-dasharray="4 6" stroke-opacity=".6" stroke-width="2"/><path d="M18 90H48V50H78V24H100"/><path d="M202 90H172V50H142V24H120" stroke-opacity=".7"/><circle cx="18" cy="90" r="5" fill="currentColor"/><circle cx="202" cy="90" r="5" fill="currentColor" fill-opacity=".7"/></svg>';
    },
    sudoku: function () {
      var g = { '0,0': 5, '0,1': 3, '0,4': 7, '1,0': 6, '1,3': 1, '1,4': 9, '1,5': 5, '2,1': 9, '2,2': 8, '2,7': 6, '3,0': 8, '3,4': 6, '3,8': 3, '4,0': 4, '4,3': 8, '4,5': 3, '4,8': 1, '5,0': 7, '5,4': 2, '5,8': 6, '6,1': 6, '6,6': 2, '6,7': 8, '7,3': 4, '7,4': 1, '7,5': 9, '7,8': 5, '8,4': 8, '8,7': 7, '8,8': 9 };
      return grid(9, 28, function (r, c) { var v = g[r + ',' + c]; return v ? { t: v } : null; }, 3);
    },
    binoxxo: function () {
      var g = ['X.OO..', '.O..X.', 'OO.X..', '..X..O', 'X..OO.', '.X..X.'];
      return grid(6, 36, function (r, c) { var v = g[r][c]; return v === '.' ? null : { t: v }; });
    },
    hitori: function () {
      var g = [[4, 8, 1, 6, 3], [3, 6, 7, 2, 1], [6, 7, 3, 4, 8], [2, 3, 4, 8, 6], [8, 1, 6, 5, 4]], b = { '0,1': 1, '1,4': 1, '2,2': 1, '3,0': 1, '3,3': 1, '4,1': 1 };
      return grid(5, 44, function (r, c) { return b[r + ',' + c] ? { t: g[r][c], bg: '#222', fg: '#888' } : { t: g[r][c] }; });
    },
    labyrinth: function () {
      var o = '<svg viewBox="-4 -4 168 168" width="220" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" aria-hidden="true">';
      [[72, 0], [58, 130], [44, 250], [30, 20], [16, 150]].forEach(function (a) {
        var c = 2 * Math.PI * a[0], gap = a[0] * 0.55;
        o += '<circle cx="80" cy="80" r="' + a[0] + '" stroke-dasharray="' + (c - gap) + ' ' + gap + '" transform="rotate(' + a[1] + ' 80 80)"/>';
      });
      return o + '<circle cx="80" cy="80" r="4" fill="currentColor" stroke="none"/></svg>';
    },
    magic: function () {
      var a = [[4, 9, 2], [3, 5, 7], [8, 1, 6]], d = [[16, 3, 2, 13], [5, 10, 11, 8], [9, 6, 7, 12], [4, 15, 14, 1]];
      return '<div style="display:flex;gap:20px;justify-content:center;flex-wrap:wrap">' + grid(3, 48, function (r, c) { return { t: a[r][c] }; }) + grid(4, 40, function (r, c) { return { t: d[r][c], bg: r === 3 && (c === 1 || c === 2) ? 'rgba(217,148,110,.45)' : 'none' }; }) + '</div>';
    },
    mauer: function () {
      var rows = [[18], [7, 11], [3, 4, 7], [1, 2, 2, 5]], o = '<svg viewBox="0 0 244 150" width="260" fill="none" stroke="currentColor" aria-hidden="true">';
      rows.forEach(function (r, i) { r.forEach(function (v, j) {
        var x = 122 - r.length * 28 + j * 56, y = i * 36 + 4;
        o += '<rect x="' + x + '" y="' + y + '" width="56" height="34" stroke-width="2"/><text x="' + (x + 28) + '" y="' + (y + 23) + '" text-anchor="middle" font-size="17" font-family="system-ui,sans-serif" font-weight="600" fill="currentColor" stroke="none">' + v + '</text>';
      }); });
      return o + '</svg>';
    },
    wortsuche: function () {
      var g = ['RAETSEL', 'SXQUHLP', 'UWLMOKA', 'CXAPZVN', 'HNBRSTE', 'ELDKFGU', 'LAGEPMO'], hit = { '0,0': 1, '0,1': 1, '0,2': 1, '0,3': 1, '0,4': 1, '0,5': 1, '0,6': 1 };
      return grid(7, 36, function (r, c) { return { t: g[r][c], bg: hit[r + ',' + c] ? 'rgba(217,148,110,.45)' : 'none' }; });
    }
  };

  var DATA = [
    { k: 'raetslio', n: 'Rätslio', img: SVG.raetslio, cap: 'Der Weg links wird rechts gespiegelt nachgezogen: Der Zwilling läuft mit.', pins: [{ t: 'Deutschland', lat: 51.2, lng: 10.4 }], facts: [['Land', 'Deutschland'], ['Art', 'Eigenes Rätsel dieser Seite']],
      p: ['Rätslio ist ein eigenes Rätsel, das für diese Seite entstanden ist, weil wir ein Rätsel haben wollten, das es nirgends sonst gibt. Es hat keine jahrhundertealte Geschichte wie die anderen Rätsel hier, dafür kennen wir seinen Ursprung genau.',
        '## Die Idee',
        'Das Spielfeld ist in zwei Hälften geteilt, die wie ein Spiegelbild zueinander stehen. Man zeichnet einen Weg, und ein Zwilling läuft auf der gespiegelten Hälfte mit. Der Haken: Seine Richtungen sind vertauscht. Geht man nach links, geht der Zwilling nach rechts. Beide müssen am Ende gleichzeitig ihr Ziel erreichen, ohne an Hindernissen hängen zu bleiben.',
        '## Warum ein Spiegel?',
        'Spiegelungen begegnen uns überall: im Wasser, auf Teppichmustern, in der Symmetrie von Schmetterlingsflügeln. Beim Lösen muss man in zwei Richtungen gleichzeitig denken. Was für den einen Weg ein freier Gang ist, kann für den Zwilling eine Mauer sein. Genau das macht den Reiz aus.',
        '## Der Name',
        'Der Name der Seite ist zugleich der Name des Rätsels. Das Fragezeichen gehört dazu: Es erinnert daran, dass jedes Rätsel mit einer Frage beginnt.'] },
    { k: 'sudoku', n: 'Sudoku', img: SVG.sudoku, cap: 'Ein Sudoku mit 81 Feldern: Jede Zeile, Spalte und jeder 3×3-Block enthält die Zahlen 1 bis 9.', pins: [{ t: 'USA', lat: 39.8, lng: -98.6 }, { t: 'Japan', lat: 36.2, lng: 138.3 }], facts: [['Länder', 'USA, Japan'], ['Jahr', '1979 (USA), 1984 (Japan)'], ['Erfinder', 'Howard Garns']],
      p: ['Sudoku ist wahrscheinlich das bekannteste Zahlenrätsel der Welt. Dabei ist seine Geschichte eine Reise um die halbe Erde: von Amerika nach Japan und von dort zurück in den Rest der Welt.',
        '## Der Vorläufer: „Number Place“',
        'Der Vorläufer, das „Number Place“, erschien 1979 in einem amerikanischen Rätselheft. Erfunden hat es der Architekt Howard Garns. Das Prinzip ist mit dem heutigen Sudoku identisch. Die Idee dahinter ist aber noch älter: Schon der Mathematiker Leonhard Euler beschäftigte sich im 18. Jahrhundert mit „lateinischen Quadraten“, in denen jedes Zeichen in jeder Zeile und Spalte nur einmal vorkommt. Der Zusatz mit den Blöcken kam erst später hinzu.',
        '## Der Durchbruch in Japan',
        'Der Verlag Nikoli brachte das Rätsel 1984 in Japan heraus und gab ihm den Namen „Sudoku“, etwa „einzelne Zahl“. Ausführlich heißt es „Die Zahlen müssen einzeln bleiben“. In Japan wurde es zum Dauerbrenner in Zeitschriften und Zügen.',
        '## Der Weg um die Welt',
        'Weltweit bekannt wurde es ab 2004, als Zeitungen in Großbritannien es druckten. Von dort ging es in kürzester Zeit um die Welt: Heute gibt es Sudoku in fast jeder Zeitung, in Büchern, Apps und bei Weltmeisterschaften.',
        '## Die Regeln und ein paar Zahlen',
        'In jeder Zeile, jeder Spalte und jedem der neun 3×3-Blöcke muss jede Zahl von 1 bis 9 genau einmal stehen. Geraten werden muss dabei nie: Ein gutes Sudoku hat genau eine Lösung. Mathematiker zeigten 2012, dass man mindestens 17 Zahlen vorgeben muss, damit die Lösung eindeutig bleibt. Insgesamt gibt es rund 6,7 Trilliarden verschiedene ausgefüllte Gitter.'] },
    { k: 'binoxxo', n: 'Binoxxo', img: SVG.binoxxo, cap: 'Ein Binoxxo-Feld: Zeilen und Spalten brauchen gleich viele X und O, und nie mehr als zwei gleiche nebeneinander.', pins: [{ t: 'Belgien', lat: 50.6, lng: 4.7 }], facts: [['Land', 'Belgien'], ['Jahr', '2009'], ['Erfinder', 'Peter De Schepper und Frank Coussement']],
      p: ['Binoxxo gehört zu den jüngsten Rätseln dieser Seite. Es ist so einfach erklärt wie ein Zahlenrätsel nur sein kann, und doch steckt dahinter mehr Logik, als man zuerst vermutet.',
        '## Drei Namen, ein Rätsel',
        'Das Rätsel ist unter den Namen Takuzu und Binairo bekannt und wurde 2009 von den Belgiern Peter De Schepper und Frank Coussement erfunden. Im deutschsprachigen Raum heißt es Binoxxo. Daneben wird als Urheber des Rätsels (unter dem Namen „Tohu wa Vohu“) auch der Italiener Adolfo Zanellati genannt, die Frage der Urheberschaft ist also nicht ganz geklärt. „Tohu wa Vohu“ stammt aus dem Hebräischen und beschreibt in der Bibel das Chaos vor der Schöpfung.',
        '## Die Regeln',
        'Gefüllt wird ein Gitter mit zwei Zeichen, hier X und O (im Original 0 und 1, daher „binär“). Es dürfen nie mehr als zwei gleiche Zeichen direkt nebeneinander oder untereinander stehen. Jede Zeile und jede Spalte enthält gleich viele X und O. Und keine zwei Zeilen und keine zwei Spalten dürfen gleich sein.',
        '## Warum es so gut funktioniert',
        'Aus diesen drei Regeln lassen sich viele kleine Schlüsse ziehen: Stehen zwei X nebeneinander, müssen links und rechts davon O stehen. Sind in einer Zeile alle X vergeben, ist der Rest automatisch O. Wer so vorgeht, löst das Rätsel Schritt für Schritt ganz ohne Raten. Das macht es zu einem idealen Einstieg in die Logikrätsel.'] },
    { k: 'hitori', n: 'Hitori', img: SVG.hitori, cap: 'Hitori: Die dunklen Felder werden geschwärzt, sodass keine Zahl in Zeile oder Spalte doppelt bleibt.', pins: [{ t: 'Japan', lat: 36.2, lng: 138.3 }], facts: [['Land', 'Japan'], ['Jahr', '1990'], ['Verlag', 'Nikoli']],
      p: ['„Hitori ni shite kure“ heißt „lass mich allein“. Das Rätsel erschien erstmals 1990 in Japan im Heft des Verlags Nikoli. Der Name passt: Am Ende soll jede Zahl in ihrer Zeile und Spalte allein stehen.',
        '## Nikoli und die Rätsel aus Japan',
        'Nikoli ist der Verlag, der auch das Sudoku populär machte. Gegründet wurde er 1980 von Maki Kaji, der Rätsel liebte und viele neue Arten entwickelte oder entdeckte. In Japan sind Rätselhefte ein eigener Markt, und Nikoli veröffentlicht regelmäßig neue Arten wie Hitori.',
        '## Die Regeln',
        'Man schwärzt Zahlen so, dass keine Zahl in einer Zeile oder Spalte doppelt vorkommt. Dabei gelten zwei weitere Bedingungen: Schwarze Felder dürfen nicht an den Seiten aneinanderstoßen, und alle weißen Felder müssen miteinander verbunden bleiben. Ein einzelnes weißes Feld darf also nicht von schwarzen eingeschlossen werden.',
        '## Wie man vorgeht',
        'Typische Anfangsschlüsse: Stehen zwei gleiche Zahlen direkt nebeneinander, muss eine davon schwarz sein. Ein Feld, das zwischen zwei gleichen Zahlen sitzt, bleibt weiß. Jede geschwärzte Zahl zwingt ihre Nachbarn, weiß zu bleiben. So entsteht nach und nach ein Muster, das am Ende aufgeht.'] },
    { k: 'labyrinth', n: 'Labyrinth', img: SVG.labyrinth, cap: 'Ein einfaches Kreislabyrinth: Die Lücken liegen immer an anderer Stelle, so führt der Weg Ring für Ring nach innen.', pins: [{ t: 'Kreta, Griechenland', lat: 35.2, lng: 25.0 }], facts: [['Land', 'Griechenland (Kreta)'], ['Sage', 'Minotaurus und Theseus']],
      p: ['Das Labyrinth ist wohl das älteste Rätselbild der Menschheit. Es taucht in Sagen, auf Münzen, an Kirchenböden und in Gärten auf, und jede Zeit hat es neu gedeutet.',
        '## Die Sage von Kreta',
        'Das berühmteste Labyrinth der Sage lag auf Kreta: Dädalus baute es für König Minos, und Theseus tötete darin den Minotaurus, ein Wesen halb Mensch, halb Stier. Dass Theseus aus dem Irrgang wieder herausfand, verdankte er Ariadne, der Tochter des Königs. Sie gab ihm einen Faden, den er beim Hineingehen abrollte. Bis heute spricht man vom „Ariadnefaden“, wenn ein Weg durch ein Problem gemeint ist.',
        '## Älter als die Sage',
        'Labyrinthe gibt es aber schon viel länger, als Muster auf Münzen, Mosaiken und in Gärten. Der Ursprung des Labyrinths als Rätsel zum Lösen liegt im Dunkeln. Ob die Sage auf den Palast von Knossos zurückgeht, ist unter Forschern umstritten.',
        '## Labyrinth und Irrgarten',
        'Streng genommen unterscheidet man zwei Dinge: Das klassische Labyrinth hat nur einen einzigen Weg, der in Windungen zur Mitte führt, man kann sich nicht verlaufen. Ein Irrgarten dagegen hat Abzweigungen und Sackgassen, in ihm muss man den richtigen Weg suchen. Das Rätsel auf dieser Seite ist ein Irrgarten in diesem Sinn.',
        '## Ein Tipp zum Lösen',
        'Es gibt eine einfache Faustregel: Man legt eine Hand an die Wand und läuft immer an ihr entlang. In einem Irrgarten ohne frei stehende Inseln kommt man so zuverlässig zum Ziel, auch wenn der Weg nicht der kürzeste ist.'] },
    { k: 'magic', n: 'Magisches Quadrat', img: SVG.magic, cap: 'Links das chinesische Lo Shu (Summe 15), rechts das Quadrat aus Dürers „Melencolia I“ (Summe 34). Hervorgehoben: die Jahreszahl 1514.', pins: [{ t: 'China', lat: 34.5, lng: 109.5 }, { t: 'Deutschland', lat: 51.2, lng: 10.4 }], facts: [['Länder', 'China, Deutschland'], ['Älteste Überlieferung', 'Lo Shu'], ['Berühmte Darstellung', 'Dürer, „Melencolia I“, 1514']],
      p: ['Magische Quadrate faszinieren die Menschen seit vielen Jahrhunderten. Man hielt sie für Glücksbringer, Schutzzeichen und Geheimnisse der Zahlen.',
        '## Das Lo Shu aus China',
        'Die älteste Überlieferung ist das chinesische Lo Shu, das der Legende nach ein Schildkrötenpanzer zeigte. Man nennt oft die Zeit um 2200 v. Chr., belegt sind magische Quadrate in China aber erst deutlich später. Der Legende nach tauchte die Schildkröte aus dem Fluss Lo auf, und auf ihrem Panzer waren Punkte angeordnet, die sich zum Quadrat aus den Zahlen 1 bis 9 fügten.',
        '## Dürers Kupferstich',
        'Albrecht Dürer zeigte 1514 in seinem Kupferstich „Melencolia I“ ein magisches Quadrat mit der Jahreszahl im unteren Feld. In den beiden mittleren Feldern der untersten Reihe stehen die Zahlen 15 und 14, zusammen 1514. Das Bild gilt als eines der berühmtesten Zeugnisse des Quadrats in Europa.',
        '## Was „magisch“ bedeutet',
        'Bei allen ergeben Zeilen, Spalten und Diagonalen dieselbe Summe, die „magische Zahl“. Beim 3×3-Quadrat ist sie 15, beim 4×4-Quadrat 34. Allgemein lässt sie sich mit der Formel n × (n² + 1) ÷ 2 berechnen, wobei n die Seitenlänge ist.',
        '## Magie in der Gegenwart',
        'Auch heute tauchen magische Quadrate auf: An der Passionsfassade der Sagrada Família in Barcelona hat der Bildhauer Josep Maria Subirachs ein Quadrat angebracht, dessen Summe 33 beträgt, das Alter Jesu nach der Überlieferung.'] },
    { k: 'mauer', n: 'Zahlenmauer', img: SVG.mauer, cap: 'Jeder Stein ist die Summe der beiden Steine darunter: 1 + 2 = 3, 2 + 2 = 4, 3 + 4 = 7 und so weiter.', pins: [], note: 'Der Ursprung ist unklar.', facts: [['Ursprung', 'Unklar'], ['Bekannt aus', 'Mathematikunterricht der Grundschule']],
      p: ['Die Zahlenmauer, auch Zahlenpyramide, ist vor allem als Übung im Mathematikunterricht der Grundschule bekannt. Jeder Stein ist die Summe der zwei darunterliegenden.',
        '## Woher sie kommt',
        'Wer sie erfunden hat und wo, ist nicht belegt. Sie gehört zu den Aufgaben, die sich im Unterricht entwickelt haben und von Lehrkräften weitergegeben wurden, ohne dass jemand den Ursprung festgehalten hätte. Deshalb gibt es auf dem Globus bewusst keine Nadel.',
        '## Wozu sie gut ist',
        'Kinder üben dabei das Addieren und Subtrahieren, ohne es als Rechenaufgabe zu empfinden: Wer die Mauer von unten nach oben füllt, addiert. Fehlen Steine, muss rückwärts gerechnet werden. Das trainiert nebenbei das Verständnis dafür, dass Plus und Minus zusammengehören.',
        '## Ein Blick dahinter',
        'Die Mauer hat ein hübsches Geheimnis: Besteht die unterste Reihe aus drei Steinen a, b und c, dann ist der oberste Stein immer a + 2 × b + c. Der mittlere Stein zählt also doppelt. Bei breiteren Mauern wachsen die Gewichte nach dem Muster des Pascalschen Dreiecks.'] },
    { k: 'wortsuche', n: 'Suchsel', img: SVG.wortsuche, cap: 'Im Buchstabengitter versteckt sich das Wort RAETSEL in der ersten Zeile.', pins: [{ t: 'USA', lat: 39.8, lng: -98.6 }], facts: [['Land', 'USA'], ['Jahr', '1968'], ['Zugeschrieben', 'Norman E. Gibat']],
      p: ['Das Suchsel ist das Rätsel für Zwischendurch: im Wartezimmer, im Zug oder auf der Rückseite der Zeitung. Es braucht keine Rechnerei, nur gute Augen und etwas Geduld.',
        '## Die Entstehung',
        'Das Suchsel wird Norman E. Gibat zugeschrieben, der es 1968 in einer US-Zeitung veröffentlichte. Im Deutschen heißt es Wortsuche oder Suchsel, im Englischen „word search“. Wie so oft ist die Zuschreibung eine Überlieferung: Ähnliche Rätsel kann es früher bereits gegeben haben.',
        '## So funktioniert es',
        'Gesuchte Wörter verstecken sich waagerecht, senkrecht oder diagonal, auch rückwärts, im Buchstabengitter. Eine Liste am Rand verrät, welche Wörter gesucht sind. Die übrigen Felder sind mit zufälligen Buchstaben gefüllt, die den Blick ablenken.',
        '## Tipps',
        'Hilfreich ist es, nicht nach dem ganzen Wort, sondern nach seinem seltensten Buchstaben zu suchen, etwa Q, X oder Z. Dann prüft man nur die Umgebung der Treffer. Ein Gitter mit einem Themenwort kann außerdem ein schönes Rätsel zum Selbermachen sein, zum Beispiel für den Kindergeburtstag.'] }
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
      + '#gs-img{margin:14px 0;text-align:center}#gs-img svg{max-width:100%;height:auto;max-height:260px}#gs-img figcaption{font-size:.85rem;opacity:.75;margin-top:6px}'
      + '#gs-text h4{margin:18px 0 6px;font-size:1.05rem}'
      + '#gs-nav{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:18px}#gs-nav .gs-sp{flex:1}'
      + '.gs-more{margin:12px 0 0;font-size:.95rem}'
      + '.gs-pin{font-size:26px;line-height:1;transform:translate(-50%,-100%);pointer-events:none;filter:drop-shadow(0 2px 2px rgba(0,0,0,.5))}'
      + '.gs-pin span{display:block;font-size:11px;font-weight:700;color:#fff;background:rgba(0,0,0,.6);border-radius:6px;padding:1px 6px;margin:0 auto;width:max-content}';
    document.head.appendChild(s);
  }

  function build() {
    if (built) { fromHash(); return; } built = true; css();
    var fig = document.createElement('figure'); fig.id = 'gs-img'; fig.style.margin = '14px 0'; fig.setAttribute('role', 'img'); $('gs-detail').insertBefore(fig, $('gs-text'));
    var nav = document.createElement('div'); nav.id = 'gs-nav'; $('gs-detail').appendChild(nav);
    nav.addEventListener('click', function (e) { var b = e.target.closest('[data-k]'); if (b) { pick(b.getAttribute('data-k'), true); var t = $('gs-title'); if (t && t.scrollIntoView) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
    window.addEventListener('hashchange', fromHash);
    $('gs-chips').innerHTML = DATA.map(function (d) { return '<button type="button" class="gs-chip" data-k="' + d.k + '" aria-pressed="false">' + esc(d.n) + '</button>'; }).join('');
    $('gs-modes').addEventListener('click', function (e) { var b = e.target.closest('.gs-mode'); if (b) setMode(b.getAttribute('data-m')); });
    $('gs-chips').addEventListener('click', function (e) { var b = e.target.closest('.gs-chip'); if (b) pick(b.getAttribute('data-k')); });
    fromHash();
  }

  function fromHash() {
    var k = (location.hash || '').replace('#', '');
    if (k && (!cur || cur.k !== k) && DATA.some(function (x) { return x.k === k; })) pick(k, true);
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

  function pick(k, fromNav) {
    var d = DATA.filter(function (x) { return x.k === k; })[0]; if (!d) return;
    cur = d;
    Array.prototype.forEach.call(document.querySelectorAll('.gs-chip'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-k') === k ? 'true' : 'false'); });
    $('gs-hint').classList.add('hidden');
    var box = $('gs-detail'); box.classList.remove('hidden');
    $('gs-title').textContent = d.n;
    var fig = $('gs-img'); fig.innerHTML = d.img ? d.img() + '<figcaption>' + esc(d.cap || '') + '</figcaption>' : ''; fig.setAttribute('aria-label', d.cap || '');
    $('gs-text').innerHTML = d.p.map(function (t) { return t.indexOf('## ') === 0 ? '<h4>' + esc(t.slice(3)) + '</h4>' : '<p>' + esc(t) + '</p>'; }).join('');
    var i = DATA.indexOf(d), pv = DATA[(i + DATA.length - 1) % DATA.length], nx = DATA[(i + 1) % DATA.length];
    $('gs-nav').innerHTML = '<a class="btn btn-primary" href="' + PLAY[d.k] + '">Jetzt spielen: ' + esc(d.n) + '</a><span class="gs-sp"></span>'
      + '<button type="button" class="btn btn-sm" data-k="' + pv.k + '">← ' + esc(pv.n) + '</button><button type="button" class="btn btn-sm" data-k="' + nx.k + '">' + esc(nx.n) + ' →</button>';
    try { if (location.hash !== '#' + k) history.replaceState(null, '', '#' + k); } catch (e) {}
    $('gs-facts').innerHTML = d.facts.map(function (f) { return '<dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd>'; }).join('');
    if (window.Globe) { show(d); return; }
    $('gs-globe').textContent = 'Globus wird geladen …';
    loadGlobe(function (ok) {
      if (!ok) { msg('Für den Globus brauchst du Internet.'); return; }
      if (cur) show(cur);
    });
  }

  /* „Mehr zur Geschichte“-Link unter jedem Rätsel */
  var VIEWS = { 'view-raetslio': 'raetslio', 'view-sudoku': 'sudoku', 'view-binoxxo': 'binoxxo', 'view-hitori': 'hitori', 'view-labyrinth': 'labyrinth', 'view-magic': 'magic', 'view-mauer': 'mauer', 'view-wortsuche': 'wortsuche' };
  function addLinks() {
    Object.keys(VIEWS).forEach(function (id) {
      var v = $(id), d = DATA.filter(function (x) { return x.k === VIEWS[id]; })[0]; if (!v || !d || v.querySelector('.gs-more')) return;
      var p = document.createElement('p'); p.className = 'gs-more muted-note';
      p.innerHTML = '<a href="/geschichten/#' + d.k + '">Mehr zur Geschichte: ' + esc(d.n) + '</a>'; v.appendChild(p);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addLinks); else addLinks();

  window.RSGESCH = { show: function () { build(); } };
})();
