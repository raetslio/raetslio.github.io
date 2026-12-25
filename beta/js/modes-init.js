/* ======================================================================
   Rätselarten umschalten, Zustand sichern, Start der Erweiterungen
   switchMode für alle Tabs, Speichern/Wiederherstellen des Zustands und Start aller Objekte.
   ====================================================================== */
'use strict';

var NEW_MODES = { start: 'view-start', raetslio: 'view-raetslio', binoxxo: 'view-binoxxo', labyrinth: 'view-labyrinth', hitori: 'view-hitori', mauer: 'view-mauer', magic: 'view-magic', heft: 'view-heft', verlauf: 'view-verlauf', spiele: 'view-spiele', escape: 'view-escape', loesen: 'view-loesen', support: 'view-support' };
var origSwitch = window.switchMode;
window.switchMode = function (m) {
  var isNew = !!NEW_MODES[m];
  Object.keys(NEW_MODES).forEach(function (k) { $(NEW_MODES[k]).classList.toggle('hidden', k !== m); $('tab-' + k).setAttribute('aria-selected', k === m ? 'true' : 'false'); });
  var pb = $('btn-open-print'); if (pb) pb.classList.toggle('hidden', m === 'raetslio' || m === 'escape' || m === 'heft' || m === 'verlauf' || m === 'spiele' || m === 'support' || m === 'loesen' || m === 'start');
  if (!isNew) { origSwitch(m); return; }
  window.appState.mode = (m === 'support' || m === 'loesen' ? 'start' : m); /* Support wird nie als „zuletzt geöffnet“ gemerkt */
  ['sudoku', 'wortsuche'].forEach(function (k) { $('view-' + k).classList.add('hidden'); $('tab-' + k).setAttribute('aria-selected', 'false'); });
  if (m === 'heft') refreshUI();
  if (m === 'verlauf') hvRender();
  if (m === 'spiele') gvRender();
  if (m === 'escape' && window.RSESC) window.RSESC.show();
  if (m === 'start' && window.RSSTART) window.RSSTART.render();
};
BX.init(); BX.bind(); MZ.init(); HT.init(); RL.init(); NXMG.init(); MW.init(); BK.init(); hvInit(); gvInit();
/* Spielstand beim Verlassen/Ausblenden der Seite sofort sichern (inkl. Sudoku-Zeit) */
function flushState() { if (window.__rsInit && typeof window.saveStateToHost === 'function') { try { window.saveStateToHost(); } catch (e) {} } }
window.addEventListener('pagehide', flushState);
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flushState(); });

/* Gespeicherten Zusatzzustand (Binoxxo, Labyrinth, Notizen, Modus) wiederherstellen */
window.extGetState = function () {
  var s = window.appState.sudoku;
  return {
    v: 1,
    notes: (s.notes && s.notesFor === s.solution) ? s.notes : null,
    extraPuzzles: s.extraPuzzles || [],
    bx: bx.data ? { n: bx.n, diff: bx.diff, data: bx.data, entries: bx.entries, revealed: bx.revealed, wrong: bx.wrong || {}, extras: bx.extras || [] } : null,
    mz: mz.data ? { n: mz.n, hard: mz.hard || 0, data: mz.data, pos: mz.pos, trail: mz.trail, steps: mz.steps, won: mz.won, sol: mz.sol, extras: mz.extras || [] } : null,
    mzAuto: MZ.auto,
    nx: nxState(),
    esc: window.RSESC ? window.RSESC.get() : null
  };
};
window.extRestore = function (saved) {
  if (!saved || window.__rsExtDone) return;
  window.__rsExtDone = true;
  var e = saved.ext;
  try {
    if (e) {
      var s = window.appState.sudoku;
      if (Array.isArray(e.extraPuzzles)) s.extraPuzzles = e.extraPuzzles;
      if (Array.isArray(e.notes) && e.notes.length === s.size) { s.notes = e.notes; s.notesFor = s.solution; }
      if (e.bx && e.bx.data && Array.isArray(e.bx.entries)) {
        bx.n = e.bx.n; bx.diff = e.bx.diff; bx.data = e.bx.data; bx.entries = e.bx.entries;
        bx.revealed = !!e.bx.revealed; bx.wrong = e.bx.wrong || {}; bx.extras = e.bx.extras || [];
        BX.render();
      }
      if (e.mz && e.mz.data && Array.isArray(e.mz.data.open)) {
        mz.n = e.mz.n; mz.hard = e.mz.hard || 0; mz.data = e.mz.data; mz.extras = e.mz.extras || [];
        mz.pos = e.mz.pos || 0; mz.trail = Array.isArray(e.mz.trail) && e.mz.trail.length ? e.mz.trail : [0];
        mz.steps = e.mz.steps || 0; mz.won = !!e.mz.won; mz.sol = !!e.mz.sol;
        MZ.restart(true);
      }
      if (typeof e.mzAuto === 'boolean') { MZ.auto = e.mzAuto; var ma = $('mz-auto'); if (ma) ma.checked = e.mzAuto; }
      if (e.nx) nxLoad(e.nx);
      if (e.esc) { if (window.RSESC) window.RSESC.load(e.esc); else window.__rsEscPending = e.esc; }
    }
  } catch (err) {}
  try { window.renderSudokuGrid(); } catch (err) {}
  if (saved.mode && NEW_MODES[saved.mode]) window.switchMode(saved.mode);
};
if (window.__rsSaved) window.extRestore(window.__rsSaved);
else if (window.appState.mode && NEW_MODES[window.appState.mode]) window.switchMode(window.appState.mode);

/* ======================================================================
   Eigene Adresse für jede Unterseite (/beta/sudoku/, /suchsel/, …)
   ====================================================================== */
(function () {
  var ROUTES = { start: 'start', raetslio: 'raetslio', sudoku: 'sudoku', wortsuche: 'suchsel', binoxxo: 'binoxxo', labyrinth: 'labyrinth', hitori: 'hitori', mauer: 'zahlenmauer', magic: 'magisches-quadrat', heft: 'heft', spiele: 'spiele', escape: 'escape', verlauf: 'verlauf', loesen: 'loesen', support: 'support' };
  var SLUGS = {}; Object.keys(ROUTES).forEach(function (m) { SLUGS[ROUTES[m]] = m; });
  var META = {
    start: ["Startseite", "Alle Rätselarten, Spielverlauf, Druckverlauf und Rätselhefte von Rätslio? auf einen Blick."],
    raetslio: ["Rätslio", "Rätslio online spielen und drucken: Zeichne einen Weg, dein Zwilling läuft auf der gespiegelten Hälfte mit vertauschten Richtungen mit – nur eine Lösung."],
    sudoku: ["Sudoku", "Sudoku online spielen oder drucken: in vielen Größen und vier Schwierigkeitsstufen, mit Notizen und Prüfen."],
    wortsuche: ["Suchsel", "Suchsel (Wortsuche) online lösen oder als Arbeitsblatt drucken – mit eigenen Wörtern, wählbarer Größe und Richtungen."],
    binoxxo: ["Binoxxo", "Binoxxo (Takuzu) online spielen und drucken: Fülle das Gitter mit X und O nach den Binoxxo-Regeln."],
    labyrinth: ["Labyrinth", "Labyrinthe online durchlaufen oder drucken – in verschiedenen Größen und Typen."],
    hitori: ["Hitori", "Hitori online spielen und drucken: Schwärze Zahlen so, dass keine doppelt in Zeile oder Spalte steht."],
    mauer: ["Zahlenmauer", "Zahlenmauern online rechnen oder als Arbeitsblatt drucken – mit Plus, Minus, Mal und Geteilt."],
    magic: ["Magisches Quadrat", "Magische Quadrate online lösen und drucken: Alle Zeilen, Spalten und Diagonalen ergeben dieselbe Summe."],
    heft: ["Rätselheft", "Stelle dein eigenes Rätselheft aus Sudoku, Suchsel, Binoxxo und mehr zusammen – mit Lösungen und PDF-Export."],
    spiele: ["Spielverlauf", "Dein Spielverlauf bei Rätslio?: angefangene Rätsel öffnen und weiterspielen."],
    escape: ["Escape", "Escape online spielen: Löse 5 bis 30 zufällige Rätsel in drei Schwierigkeitsstufen und öffne alle Schlösser."],
    verlauf: ["Druckverlauf", "Dein Druckverlauf bei Rätslio?: zuletzt gedruckte Rätsel noch einmal öffnen oder drucken."],
    loesen: ["Lösen", "Lösungen zu deinem Rätselblatt ansehen: QR-Code scannen oder Kurzcode eingeben."],
    support: ["Hilfe", "Hilfe bei Rätslio?: Frage, Fehler oder Idee? Schreib uns direkt."]
  };
  function setMeta(sel, attr, val) { var el = document.querySelector(sel); if (el) el.setAttribute(attr, val); }
  function updateMeta(m) {
    var x = META[m], slug = ROUTES[m]; if (!x) return;
    document.title = x[0] + ' - Rätslio?';
    setMeta('meta[name="description"]', 'content', x[1]);
    setMeta('meta[property="og:title"]', 'content', x[0] + ' - Rätslio?');
    setMeta('meta[property="og:description"]', 'content', x[1]);
    if (slug) { var u = 'https://raetslio.github.io/' + slug + '/'; setMeta('link[rel="canonical"]', 'href', u); setMeta('meta[property="og:url"]', 'content', u); }
  }
  var web = /^https?:$/.test(location.protocol) && !/^\/beta\/login\/?/.test(location.pathname);
  function pathMode() { var p = location.pathname.replace(/index\.html$/, '').split('/').filter(Boolean); return p.length ? (SLUGS[p[p.length - 1]] || null) : null; }
  var routeMode = pathMode(), inner = window.switchMode, fromPop = false;
  var onKonto = /^\/beta\/einstellungen\/?(index\.html)?$/.test(location.pathname), started = false;
  /* Konto als Ansicht in der Seite (kein Neuladen): gleiche Technik wie der Wechsel zwischen Start und Sudoku */
  var KONTO_TITLE = 'Einstellungen - Rätslio?';
  function kontoMeta() { /* Teilen/Link-Vorschau: Konto-Angaben statt der der Seite davor */
    var d = 'Dein Konto bei Rätslio?: Profil, Anmeldung, Einladungen und Datensicherung.', u = 'https://raetslio.github.io/einstellungen/';
    setMeta('meta[name="description"]', 'content', d);
    setMeta('meta[property="og:title"]', 'content', KONTO_TITLE);
    setMeta('meta[property="og:description"]', 'content', d);
    setMeta('meta[property="og:url"]', 'content', u);
    setMeta('link[rel="canonical"]', 'href', u);
  }
  function bodyKonto() { return document.body.classList.contains('rs-konto'); }
  function showKonto(fromPop) {
    if (!window.RSAUTH || !RSAUTH.show) return false;
    if (!bodyKonto()) { /* merken, woher man kommt: Seite, Scrollstand und ob das Menü offen war */
      var sel = document.querySelector('#rs-drawer .nav-tab[aria-selected="true"]');
      var cm = sel ? sel.id.replace('tab-', '') : (window.appState && appState.mode) || 'start';
      window.__rsKontoFrom = { mode: ROUTES[cm] ? cm : 'start', menu: document.body.classList.contains('rs-menu-open'), y: window.pageYOffset || 0 };
    }
    document.body.classList.add('rs-konto');
    Array.prototype.forEach.call(document.querySelectorAll('.nav-tab'), function (t) { t.setAttribute('aria-selected', 'false'); });
    if (RSAUTH.tabReset) RSAUTH.tabReset();
    RSAUTH.show('login');
    var m = document.getElementById('acct-modal'); if (m) m.setAttribute('data-open', 'true');
    document.title = KONTO_TITLE; kontoMeta();
    if (!fromPop && web && !/^\/beta\/einstellungen\/?/.test(location.pathname)) { try { history.pushState({ m: 'konto' }, '', '/beta/einstellungen/' + location.search + '#'); } catch (e) {} }
    window.scrollTo(0, 0);
    if (window.RSSTART && RSSTART.render) RSSTART.render();
    return true;
  }
  function hideKonto() {
    if (!bodyKonto()) return;
    document.body.classList.remove('rs-konto');
    var m = document.getElementById('acct-modal'); if (m && !/^\/beta\/login\/?/.test(location.pathname)) m.setAttribute('data-open', 'false');
  }
  window.rsShowKonto = function () { return showKonto(false); };
  window.rsKontoLeave = function () { /* X im Konto: exakt zurück (gleiche Seite, Scrollstand, Menü wieder offen) */
    var f = window.__rsKontoFrom || { mode: 'start', menu: false, y: 0 }; window.__rsKontoFrom = null;
    window.switchMode(f.mode);
    setTimeout(function () {
      try { window.scrollTo(0, f.y || 0); } catch (e) {}
      if (f.menu) { var b = document.getElementById('rs-menu-btn'); if (b) b.click(); }
    }, 60);
  };
  window.switchMode = function (m) {
    if (started && bodyKonto() && ROUTES[m]) hideKonto(); /* Konto verlassen: Seite bleibt, nur die Ansicht wechselt */
    if (!window.__rsInit && routeMode) m = routeMode;
    var changed = started && window.__rsLastMode !== m; window.__rsLastMode = m;
    inner(m);
    updateMeta(m);
    /* Neue Seite öffnen: immer oben beginnen, nicht beim Scrollstand der vorherigen Seite */
    if (changed) { try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, 0); } }
    if (bodyKonto()) { document.title = KONTO_TITLE; kontoMeta(); return; }
    if (!web || !ROUTES[m] || fromPop) return;
    var url = (location.pathname.indexOf('/beta/') === 0 ? '/beta' : '') + '/' + ROUTES[m] + '/'; /* Beta: Präfix /beta behalten */
    if (location.pathname === url) return;
    try { (window.__rsInit ? history.pushState : history.replaceState).call(history, { m: m }, '', url + location.search); } catch (e) {}
  };
  window.addEventListener('popstate', function () {
    fromPop = true;
    try { if (/^\/beta\/einstellungen\/?/.test(location.pathname)) { if (!showKonto(true)) location.reload(); } else window.switchMode(pathMode() || 'sudoku'); } finally { fromPop = false; }
  });
  /* Start: Adresse hat Vorrang vor dem zuletzt gespeicherten Modus */
  if (window.__rsInit) window.switchMode(routeMode || window.appState.mode || 'sudoku');
  started = true;
  if (onKonto) { Array.prototype.forEach.call(document.querySelectorAll('.nav-tab'), function (t) { t.setAttribute('aria-selected', 'false'); }); }
})();
