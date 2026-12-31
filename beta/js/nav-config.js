/* ======================================================================
   Erweitert: Reihenfolge der Rätsel (Menü + Startseite), untere Leiste und „…“-Menüs anpassen.
   Gespeichert in appState.nav (wird mit dem Konto synchronisiert) und als Kopie in localStorage 'rs_nav' (schnelles Anwenden beim Laden).
   Form: { order: [Rätselschlüssel]|null, bar: ['start', …, 'm0']|null, menus: { m0: ['theme','support','logout'], m1: [...] } }
   ====================================================================== */
(function () {
  'use strict';
  var KEY = 'rs_nav', MAXBAR = 5, MENUIDS = ['m0', 'm1', 'm2', 'm3'];
  var PUZ = ['raetslio', 'sudoku', 'binoxxo', 'mauer', 'labyrinth', 'magic', 'wortsuche', 'hitori', 'escape'];
  var LBL = { start: 'Start', raetslio: 'Rätslio', sudoku: 'Sudoku', binoxxo: 'Binoxxo', mauer: 'Zahlenmauer', labyrinth: 'Labyrinth', magic: 'Magisches Quadrat', wortsuche: 'Suchsel', hitori: 'Hitori', escape: 'Escape', hidden: 'Ausgeblendet', heft: 'Rätselheft', spiele: 'Spielverlauf', verlauf: 'Druckverlauf', loesen: 'Lösen', konto: 'Einstellungen', support: 'Hilfe', logout: 'Abmelden', theme: 'Darstellung' };
  var SECS = {};
  var SHORT = { magic: 'Magisch', heft: 'Heft', spiele: 'Spiele', verlauf: 'Druck', loesen: 'Lösen', mauer: 'Mauer', konto: 'Einst.', wortsuche: 'Suchsel' };
  var HIDE = PUZ.concat(['heft', 'spiele', 'verlauf']); /* ausblendbar – Einstellungen niemals */
  var SIDE_ALL = ['konto', 'logout', 'theme'], START_ALL = ['konto', 'logout', 'theme', 'support'], DEF_SIDE = ['konto', 'logout'];
  var PAGES = ['start'].concat(PUZ, ['hidden', 'heft', 'spiele', 'verlauf', 'loesen', 'konto', 'support']);
  var DEF_BAR = ['start', 'raetslio', 'konto', 'm0'], DEF_M0 = ['theme', 'loesen', 'support', 'logout'];
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var DOTS = '<svg class="icon-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>';
  var IC = {};
  var nav = $('rs-appnav'), more0 = $('rs-appmore');

  /* Symbole einsammeln, bevor die Leiste umgebaut wird */
  PAGES.forEach(function (k) {
    var s = document.querySelector('#tab-' + k + ' svg') || document.querySelector('#rs-appnav button[data-tab="' + k + '"] svg') || document.querySelector('.st-tile[data-key="' + k + '"] svg');
    if (s) IC[k] = s.outerHTML;
  });
  if (nav) { var kb = nav.querySelector('button[data-tab="konto"] svg'); if (kb) IC.konto = kb.outerHTML; }
  IC.logout = more0 && more0.querySelector('#rs-am-logout svg') ? more0.querySelector('#rs-am-logout svg').outerHTML : '';
  IC.support = IC.support || (more0 && more0.querySelector('#rs-am-support svg') ? more0.querySelector('#rs-am-support svg').outerHTML : '');
  var themeRow = more0 && more0.querySelector('.rs-am-row');

  IC.theme = '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  IC.hidden = '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a15 15 0 0 1-3.2 3.6M6.5 7.6A15 15 0 0 0 3 12s4 6 9 6c1.1 0 2.1-.2 3-.6"/><path d="M9.9 10a3 3 0 0 0 4.1 4.1"/></svg>';
  var cfg = null;
  function clean(c) {
    if (!c || typeof c !== 'object') return null;
    var o = { order: null, bar: null, menus: {} };
    if (Array.isArray(c.order)) {
      var seen = {}, ord = [];
      c.order.forEach(function (k) { if (PUZ.indexOf(k) >= 0 && !seen[k]) { seen[k] = 1; ord.push(k); } });
      PUZ.forEach(function (k) { if (!seen[k]) ord.push(k); });
      o.order = ord;
    }
    if (Array.isArray(c.bar)) {
      var sb = {}, bar = [];
      c.bar.forEach(function (k) { if ((PAGES.indexOf(k) >= 0 || MENUIDS.indexOf(k) >= 0) && !sb[k] && bar.length < MAXBAR) { sb[k] = 1; bar.push(k); } });
      o.bar = bar;
      bar.forEach(function (k) {
        if (MENUIDS.indexOf(k) < 0) return;
        var src = c.menus && Array.isArray(c.menus[k]) ? c.menus[k] : (k === 'm0' ? DEF_M0 : []), si = {}, it = [];
        src.forEach(function (x) { if ((PAGES.indexOf(x) >= 0 || x === 'logout' || (x === 'theme' && k === 'm0')) && !si[x]) { si[x] = 1; it.push(x); } });
        o.menus[k] = it;
      });
    }
    var hw = {}, PL = ['side', 'start', 'bar'];
    if (c.hw && typeof c.hw === 'object') Object.keys(c.hw).forEach(function (k) { if (HIDE.indexOf(k) >= 0 && Array.isArray(c.hw[k])) { var pl = PL.filter(function (x) { return c.hw[k].indexOf(x) >= 0; }); if (pl.length) hw[k] = pl; } });
    if (Array.isArray(c.hidden)) c.hidden.forEach(function (k) { if (HIDE.indexOf(k) >= 0 && !c.hw) hw[k] = PL.slice(); });
    var hk = Object.keys(hw); if (hk.length) { o.hw = hw; o.hidden = HIDE.filter(function (k) { return hw[k]; }); }
    if (c.startBtn) o.startBtn = true;
    if (typeof c.fav === 'string' && c.fav !== 'raetslio' && PUZ.indexOf(c.fav) >= 0) o.fav = c.fav;
    if (Array.isArray(c.pick)) { var pu = []; c.pick.forEach(function (k) { if (PUZ.indexOf(k) >= 0 && pu.indexOf(k) < 0 && pu.length < 2) pu.push(k); }); if (pu.length) o.pick = pu; }
    [['side', SIDE_ALL], ['start', START_ALL]].forEach(function (d) {
      if (!Array.isArray(c[d[0]])) return;
      var sx = {}; o[d[0]] = c[d[0]].filter(function (k) { if (d[1].indexOf(k) < 0 || sx[k]) return false; sx[k] = 1; return true; });
    });
    return (o.order || o.bar || o.hidden || o.side || o.start || o.pick || o.fav) ? o : null;
  }
  function load() { try { cfg = clean(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { cfg = null; } }
  function store() {
    try { if (cfg) localStorage.setItem(KEY, JSON.stringify(cfg)); else localStorage.removeItem(KEY); } catch (e) {}
    if (window.appState) appState.nav = cfg;
    if (typeof schedulePersist === 'function') schedulePersist();
  }
  /* Auswahl der Rätselarten in der unteren Leiste (cfg.pick, wird mit dem Konto synchronisiert): Start, 1–2 Rätselarten, Einstellungen, „…“ */
  function pk() { return cfg && cfg.pick && cfg.pick.length ? cfg.pick : null; }
  function curBar() { return pk() ? ['start'].concat(pk(), ['konto', 'm0']) : (cfg && cfg.bar ? cfg.bar : DEF_BAR); }
  function curMenus() { return pk() ? { m0: DEF_M0 } : (cfg && cfg.bar ? cfg.menus : { m0: DEF_M0 }); }
  function curOrder() { return cfg && cfg.order ? cfg.order : PUZ; }
  function curList(n) { return cfg && cfg[n] ? cfg[n] : (n === 'side' ? DEF_SIDE : []); }
  /* Einstellungen müssen immer erreichbar bleiben: in Seitenmenü, Startseite, Leiste oder „…“-Menü */
  function kontoPlaces() {
    var n = curList('side').indexOf('konto') >= 0 ? 1 : 0; if (curList('start').indexOf('konto') >= 0) n++;
    if (curBar().indexOf('konto') >= 0) n++;
    var ms = curMenus(); Object.keys(ms).forEach(function (id) { if ((ms[id] || []).indexOf('konto') >= 0) n++; });
    return n;
  }
  function ensure() { if (!cfg) cfg = { order: null, bar: null, menus: {} }; }

  /* ---- Reihenfolge der Rätsel: Seitenmenü und Startseite ---- */
  function applyOrder() { applyOrder0(); applyHidden(); applySide(); applyStart(); }
  function isHid(k, pl) { return !!(cfg && cfg.hw && cfg.hw[k] && cfg.hw[k].indexOf(pl) >= 0); }
  function hiddenList() { return cfg && cfg.hidden ? cfg.hidden : []; }
  function applyHidden() {
    var hl = hiddenList();
    HIDE.forEach(function (k) {
      var t = document.querySelector('.st-tile[data-key="' + k + '"]'), b = $('tab-' + k);
      if (t) t.classList.toggle('rsnav-hid', isHid(k, 'start'));
      if (b) b.classList.toggle('rsnav-hid', isHid(k, 'side'));
    });
    /* leere Abschnitte (Startseite, Seitenmenü) mit ausblenden */
    Array.prototype.forEach.call(document.querySelectorAll('#view-start section.panel-stack'), function (sec) {
      var ts = sec.querySelectorAll('.st-tile:not([data-key="hidden"])'); if (!ts.length) return;
      sec.classList.toggle('rsnav-hid', Array.prototype.every.call(ts, function (t) { return t.classList.contains('rsnav-hid'); }));
    });
    var lbl = document.querySelector('#rs-drawer .rs-drawer-label:nth-of-type(2)');
    Array.prototype.forEach.call(document.querySelectorAll('#rs-drawer .rs-drawer-label'), function (l) {
      if (l.textContent.trim() !== 'Sonstiges') return;
      l.classList.toggle('rsnav-hid', ['heft', 'spiele', 'verlauf'].every(function (k) { return isHid(k, 'side'); }));
    });
    var ex = document.querySelector('.st-tile[data-key="hidden"]'), want = cfg && cfg.startBtn;
    if (ex && !want) ex.remove();
    if (want) {
      var grid = document.querySelector('.st-tile[data-key="sudoku"]'); grid = grid && grid.parentNode;
      if (grid) {
        if (!ex) {
          ex = document.createElement('button'); ex.type = 'button'; ex.className = 'st-tile'; ex.setAttribute('data-key', 'hidden'); ex.setAttribute('onclick', 'rsNav.showHidden()');
          ex.innerHTML = '<span class="st-ico">' + IC.hidden + '</span><span class="st-txt"><span class="st-name">Ausgeblendet</span><span class="st-desc">Rätsel, die du ausgeblendet hast</span></span><svg class="st-arrow icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
        }
        grid.appendChild(ex);
      }
    }
  }
  /* ---- Seitenmenü-Fuß und Startseite: Einstellungen, Abmelden, Darstellung ---- */
  var TH_IC = {
    light: '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    dark: '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>',
    system: '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>'
  };
  var TH_N = { light: 'Hell', dark: 'Dunkel', system: 'Gerät' };
  function themeRowEl(cls) {
    var d = document.createElement('div'); d.className = 'rs-am-row ' + cls; d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Darstellung');
    var apple = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var cur = (window.appState && appState.theme) || 'system', keys = ['light', 'dark', 'system'];
    function done(v) { if (typeof applyTheme === 'function') applyTheme(v); if (typeof schedulePersist === 'function') schedulePersist(); syncThemeRows(); }
    if (apple) {
      d.innerHTML = '<span class="rs-am-label">Darstellung</span><div class="rs-native-row"><select data-theme-select class="select-control rs-native-select" aria-label="Darstellung">' + keys.map(function (k) { return '<option value="' + k + '"' + (cur === k ? ' selected' : '') + '>' + TH_N[k] + '</option>'; }).join('') + '</select></div>';
      d.querySelector('select').addEventListener('change', function () { done(this.value); });
    } else {
      d.innerHTML = '<span class="rs-am-label">Darstellung</span><div class="rs-am-seg">' + keys.map(function (k) { return '<button type="button" data-theme-set="' + k + '" aria-pressed="false" aria-label="' + TH_N[k] + '" title="' + TH_N[k] + '">' + TH_IC[k] + '</button>'; }).join('') + '</div>';
      Array.prototype.forEach.call(d.querySelectorAll('[data-theme-set]'), function (b) { b.addEventListener('click', function () { done(b.getAttribute('data-theme-set')); }); });
    }
    return d;
  }
  function syncThemeRows() {
    var cur = (window.appState && appState.theme) || 'system';
    Array.prototype.forEach.call(document.querySelectorAll('.rsnav-theme [data-theme-set]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-theme-set') === cur ? 'true' : 'false'); });
    Array.prototype.forEach.call(document.querySelectorAll('.rsnav-theme select'), function (x) { x.value = cur; });
  }
  function applySide() {
    var foot = document.querySelector('#rs-drawer .rs-drawer-foot'); if (!foot) return;
    var l = curList('side'), acc = $('btn-account'), lo = $('rs-dw-logout'), tools = lo && lo.parentNode;
    var th = $('rs-side-theme');
    if (l.indexOf('theme') >= 0) { if (!th) { th = themeRowEl('rsnav-theme'); th.id = 'rs-side-theme'; foot.appendChild(th); } } else if (th) th.remove();
    if (acc) acc.classList.toggle('rsnav-hid', l.indexOf('konto') < 0);
    if (tools) { tools.classList.toggle('rsnav-hid', l.indexOf('logout') < 0); tools.classList.toggle('rsnav-show', l.indexOf('logout') >= 0); }
    var ord = { konto: acc, logout: tools, theme: th };
    l.forEach(function (k) { if (ord[k]) foot.appendChild(ord[k]); });
    syncThemeRows();
  }
  function applyStart() {
    var old = $('rs-st-extra'); if (old) old.remove();
    var l = curList('start'); if (!l.length) return;
    var host = document.querySelector('#view-start .main-column'); if (!host) return;
    var sec = document.createElement('section'); sec.id = 'rs-st-extra'; sec.className = 'panel panel-stack'; sec.setAttribute('aria-label', 'Weiteres');
    sec.innerHTML = '<h2 class="section-title">Weiteres</h2>'; var g = document.createElement('div'); g.className = 'st-grid'; sec.appendChild(g);
    l.forEach(function (k) {
      if (k === 'theme') { var r = themeRowEl('rsnav-theme rsnav-st-theme'); g.appendChild(r); return; }
      var b = document.createElement('button'); b.type = 'button'; b.className = 'st-tile';
      b.innerHTML = '<span class="st-ico">' + ic(k) + '</span><span class="st-txt"><span class="st-name">' + esc(LBL[k]) + '</span></span>';
      b.addEventListener('click', function () { if (k === 'logout') { if (window.RSAUTH && RSAUTH.logout) RSAUTH.logout(); } else if (k === 'konto') { if (window.RSAUTH) RSAUTH.open(); } else if (typeof switchMode === 'function') switchMode(k); });
      g.appendChild(b);
    });
    host.appendChild(sec); syncThemeRows();
  }
  function showHidden() {
    var old = $('rs-hidden-pop'); if (old) old.remove();
    var hl = hiddenList(), m = document.createElement('div');
    m.id = 'rs-hidden-pop'; m.className = 'modal-backdrop rs-confirm'; m.setAttribute('data-open', 'true'); m.setAttribute('data-rs-confirm', '1'); m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', 'Ausgeblendet');
    var card = document.createElement('div'); card.className = 'modal-card';
    card.innerHTML = '<h2 class="section-title">Ausgeblendet</h2>' + (hl.length ? '' : '<p>Du hast keine Rätsel ausgeblendet.</p>');
    var list = document.createElement('div'); list.className = 'rsnav-hpop';
    hl.forEach(function (k) { var b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.innerHTML = (IC[k] || '') + '<span>' + esc(LBL[k]) + '</span>'; b.addEventListener('click', function () { end(); if (typeof switchMode === 'function') switchMode(k); }); list.appendChild(b); });
    var row = document.createElement('div'); row.className = 'rs-confirm-actions'; var no = document.createElement('button'); no.type = 'button'; no.className = 'btn rs-ib'; no.setAttribute('aria-label', 'Schließen'); no.title = 'Schließen'; no.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'; row.appendChild(no);
    card.appendChild(list); card.appendChild(row); m.appendChild(card);
    function end() { document.removeEventListener('keydown', key, true); m.remove(); }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); } }
    no.onclick = end; m.onclick = function (e) { if (e.target === m) end(); }; document.addEventListener('keydown', key, true);
    closeAll(); document.body.appendChild(m); (list.querySelector('button') || no).focus();
  }
  function applyOrder0() {
    if (!cfg || !cfg.order) return;
    var ord = cfg.order;
    var grid = document.querySelector('.st-tile[data-key="sudoku"]'); grid = grid && grid.parentNode;
    if (grid) ord.forEach(function (k) { var t = grid.querySelector('.st-tile[data-key="' + k + '"]'); if (t) grid.appendChild(t); });
    var first = $('tab-' + PUZ[0]), anyTab = $('tab-sudoku');
    if (anyTab) {
      var par = anyTab.parentNode, lbl = par.querySelector('.rs-drawer-label'), ref = lbl ? lbl.nextSibling : null;
      ord.forEach(function (k) { var b = $('tab-' + k); if (b) par.insertBefore(b, ref); });
    }
  }
  function resetOrderDom() {
    var d = ['raetslio', 'sudoku', 'binoxxo', 'mauer', 'labyrinth', 'magic', 'wortsuche', 'hitori', 'escape'];
    var save = cfg; cfg = { order: d }; applyOrder(); cfg = save;
  }

  /* ---- Untere Leiste ---- */
  function barBtn(k) {
    var b = document.createElement('button'); b.type = 'button';
    if (MENUIDS.indexOf(k) >= 0) {
      b.setAttribute('data-menu', k); b.setAttribute('data-tab', k === 'm0' ? 'more' : 'more-' + k); b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', 'Mehr');
      if (k === 'm0') { b.id = 'rs-am-btn'; b.setAttribute('aria-controls', 'rs-appmore'); }
      b.innerHTML = DOTS + '<span>Mehr</span>'; return b;
    }
    b.setAttribute('data-tab', k);
    if (k === 'konto') b.setAttribute('onclick', 'RSAUTH.open()'); else if (k === 'hidden') b.setAttribute('onclick', 'rsNav.showHidden()'); else b.setAttribute('onclick', "switchMode('" + k + "')");
    b.innerHTML = (IC[k] || '') + '<span>' + esc(SHORT[k] || LBL[k]) + '</span>'; return b;
  }
  function buildBar() {
    if (!nav) return;
    if (!pk() && (!cfg || !cfg.bar)) return; /* Standard: Leiste bleibt unverändert (inkl. Lieblingsrätsel) */
    Array.prototype.slice.call(nav.querySelectorAll(':scope > button')).forEach(function (b) { b.remove(); });
    curBar().forEach(function (k) { if (!isHid(k, 'bar')) nav.appendChild(barBtn(k)); });
    var nb = curBar().filter(function (k) { return !isHid(k, 'bar'); }).length;
    nav.style.setProperty('--rs-bn-n', String(nb));
    nav.setAttribute('data-n', String(nb));
    buildMenus(); wireMenus(); markCurrent();
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
    try { if (window.RSSTART && RSSTART.render) RSSTART.render(); } catch (e) {}
  }

  /* ---- „…“-Menüs ---- */
  function pageItem(k) {
    var b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.className = 'rs-am-item'; b.setAttribute('data-page', k);
    b.innerHTML = (IC[k] || '') + '<span>' + esc(LBL[k]) + '</span>';
    b.addEventListener('click', function () { closeAll(); if (k === 'hidden') showHidden(); else if (k === 'konto') window.RSAUTH && RSAUTH.open(); else if (typeof switchMode === 'function') switchMode(k); });
    return b;
  }
  function actionItem(k) {
    var b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.className = 'rs-am-item' + (k === 'logout' ? ' rs-am-danger' : ''); b.setAttribute('data-page', k);
    b.innerHTML = (IC[k] || '') + '<span>' + esc(LBL[k]) + '</span>';
    b.addEventListener('click', function () { closeAll(); if (k === 'logout') { if (window.RSAUTH && RSAUTH.logout) RSAUTH.logout(); } else if (typeof switchMode === 'function') switchMode('support'); });
    return b;
  }
  function buildMenus() {
    var ms = curMenus();
    /* Altes aufräumen */
    Array.prototype.slice.call(document.querySelectorAll('.rs-appmore[data-extra]')).forEach(function (n) { n.remove(); });
    if (more0) {
      Array.prototype.slice.call(more0.querySelectorAll('[data-page]')).forEach(function (n) { n.remove(); });
      var o0 = $('rs-am-logout'), o1 = $('rs-am-support');
      var items = (ms.m0 || DEF_M0).filter(function (k) { return !isHid(k, 'bar'); });
      [o0, o1].forEach(function (n) { if (n) n.hidden = true; });
      if (themeRow) themeRow.hidden = items.indexOf('theme') < 0;
      items.forEach(function (k) {
        if (k === 'logout' && o0) { o0.hidden = false; more0.appendChild(o0); }
        else if (k === 'support' && o1) { o1.hidden = false; more0.appendChild(o1); }
        else if (k === 'theme' && themeRow) more0.appendChild(themeRow);
        else if (PAGES.indexOf(k) >= 0) more0.appendChild(pageItem(k));
      });
    }
    MENUIDS.forEach(function (id) {
      if (id === 'm0' || !ms[id]) return;
      var d = document.createElement('div'); d.className = 'rs-appmore'; d.id = 'rs-appmore-' + id; d.setAttribute('data-extra', id); d.setAttribute('role', 'menu'); d.setAttribute('aria-hidden', 'true');
      ms[id].filter(function (k) { return !isHid(k, 'bar'); }).forEach(function (k) { d.appendChild(k === 'logout' ? actionItem(k) : k === 'support' ? actionItem(k) : pageItem(k)); });
      document.body.appendChild(d);
    });
  }
  function closeAll() {
    if (more0) { more0.classList.remove('rs-open'); more0.setAttribute('aria-hidden', 'true'); }
    Array.prototype.forEach.call(document.querySelectorAll('.rs-appmore[data-extra]'), function (n) { n.classList.remove('rs-open'); n.setAttribute('aria-hidden', 'true'); });
    Array.prototype.forEach.call(document.querySelectorAll('#rs-appnav button[data-menu]:not(#rs-am-btn)'), function (b) { b.classList.remove('rs-am-on'); b.setAttribute('aria-expanded', 'false'); });
  }
  function markCurrent() {
    if (!nav) return;
    var m = ''; try { m = (document.body.getAttribute('data-mode') || (window.appState && appState.mode) || '').toString(); } catch (e) {}
    if (!m) { var p = location.pathname.replace(/^\/beta\/|\/$/g, '').split('/')[0]; m = p || 'start'; }
    var t = nav.querySelector(':scope > button[data-tab="' + m + '"]');
    if (t) t.setAttribute('aria-current', 'page');
  }
  function syncM0() {
    var b0 = $('rs-am-btn'); if (!b0 || !more0) return;
    var o = more0.classList.contains('rs-open'); b0.classList.toggle('rs-am-on', o); b0.setAttribute('aria-expanded', o ? 'true' : 'false');
  }
  function wireMenus() {
    var b0 = $('rs-am-btn');
    if (b0 && more0 && !b0.__rsw) {
      b0.__rsw = 1;
      b0.addEventListener('click', function (e) {
        e.stopPropagation(); if (e.__rsM) return; e.__rsM = 1;
        var open = !more0.classList.contains('rs-open'); closeAll(); if (open) window.__rsMenuAt = Date.now();
        more0.classList.toggle('rs-open', open); more0.setAttribute('aria-hidden', open ? 'false' : 'true'); syncM0();
      });
    }
    Array.prototype.forEach.call(document.querySelectorAll('#rs-appnav button[data-menu]:not(#rs-am-btn)'), function (b) {
      if (b.__rsw) return; b.__rsw = 1;
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var p = $('rs-appmore-' + b.getAttribute('data-menu')); if (!p) return;
        var open = !p.classList.contains('rs-open'); closeAll(); if (open) window.__rsMenuAt = Date.now();
        if (open) { if (more0) more0.classList.remove('rs-open'); var b0 = $('rs-am-btn'); if (b0) { b0.classList.remove('rs-am-on'); b0.setAttribute('aria-expanded', 'false'); } p.classList.add('rs-open'); p.setAttribute('aria-hidden', 'false'); b.classList.add('rs-am-on'); b.setAttribute('aria-expanded', 'true'); }
      });
    });
  }
  if (more0 && window.MutationObserver) new MutationObserver(syncM0).observe(more0, { attributes: true, attributeFilter: ['class'] });
  if (!window.__rsNavDoc) {
    window.__rsNavDoc = 1;
    document.addEventListener('click', function (e) { if (!e.target.closest || (!e.target.closest('.rs-appmore')) && !(e.target.closest('#rs-appnav button[data-menu]'))) closeAll(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeAll(); });
    document.addEventListener('scroll', function (e) { if (Date.now() - (window.__rsMenuAt || 0) < 400) return; var t = e && e.target; if (t && t.nodeType === 1 && t.closest && t.closest('.rs-appmore')) return; closeAll(); }, { capture: true, passive: true });
    var dr = $('rs-drawer'); if (dr && window.MutationObserver) new MutationObserver(closeAll).observe(dr, { attributes: true, attributeFilter: ['aria-selected'], subtree: true });
  }

  /* ---- Editor (Einstellungen > Erweitert) ---- */
  function ic(k) { return IC[k] || ''; }
  function rm(b) { return '<button type="button" class="rsnav-x" aria-label="Entfernen" onclick="' + b + '"><svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 12h12"/></svg></button>'; }
  function picker(id, list, onpick) {
    if (!list.length) return '';
    return '<div class="rsnav-pick" id="' + id + '">' + list.map(function (x) { return '<button type="button" class="btn btn-sm" onclick="' + onpick(x.k) + '">' + (x.icon || '') + '<span>' + esc(x.t) + '</span></button>'; }).join('') + '</div>';
  }
  var openPick = '';
  function hasBarUi() { try { return !!nav && getComputedStyle(nav).display !== 'none'; } catch (e) { return true; } }
  function html() {
    var o = curOrder().filter(function (k) { return !(isHid(k, 'side') && isHid(k, 'start')); }), bar = curBar(), ms = curMenus(), h = '', hl = hiddenList();
    function grp(t, d) { return '<div class="rsnav-grp"><h3>' + t + '</h3>' + (d ? '<p>' + d + '</p>' : '') + '</div>'; }
    function sec(id, title, body) { return '<div class="panel-subblock"><span class="label">' + title + '</span>' + body + '</div>'; }
    var PLN = [['side', 'Seitenmenü'], ['start', 'Startseite']]; if (hasBarUi()) PLN.push(['bar', 'Leiste & Menüs']);
    function hideRow(k) { return '<li class="rsnav-hrow"><span class="rsnav-ico">' + ic(k) + '</span><span class="rsnav-t">' + esc(LBL[k]) + '</span><span class="rsnav-chips">' + PLN.map(function (x) { var on = isHid(k, x[0]); return '<button type="button" class="btn btn-sm" aria-pressed="' + on + '" onclick="rsNav.hideAt(\'' + k + '\',\'' + x[0] + '\')">' + (on ? '✓ ' : '') + x[1] + '</button>'; }).join('') + '</span></li>'; }
    h += grp('Rätsel', 'Lege fest, in welcher Reihenfolge deine Rätsel erscheinen und wo du sie nicht sehen möchtest.');
    h += sec('order', 'Reihenfolge', '<p class="muted-note">So sortierst du die Rätsel im Seitenmenü und auf der Startseite. Ausgeblendete Rätsel erscheinen hier nicht.</p><ol class="rsnav-list">' +
      o.map(function (k, i) { return '<li><span class="rsnav-ico">' + ic(k) + '</span><span class="rsnav-t">' + esc(LBL[k]) + '</span>' +
        '<button type="button" class="btn btn-sm" aria-label="Nach oben" ' + (i === 0 ? 'disabled' : '') + ' onclick="rsNav.move(\'' + k + '\',-1)"><svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button>' +
        '<button type="button" class="btn btn-sm" aria-label="Nach unten" ' + (i === o.length - 1 ? 'disabled' : '') + ' onclick="rsNav.move(\'' + k + '\',1)"><svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg></button></li>'; }).join('') +
      '</ol>' + (cfg && cfg.order ? '<button type="button" class="btn btn-sm" onclick="rsNav.resetOrder()">Reihenfolge auf Standard zurücksetzen</button>' : ''));
    h += sec('hide', 'Ausblenden', '<p class="muted-note">Tippe bei einem Eintrag auf die Orte, an denen er nicht mehr erscheinen soll (✓ = ausgeblendet). Alles Ausgeblendete findest du im Fenster „Ausgeblendet“ wieder. Einstellungen lassen sich nicht ausblenden.</p>' +
      '<span class="rsnav-sub">Rätsel</span><ul class="rsnav-list">' + PUZ.map(hideRow).join('') + '</ul>' +
      '<span class="rsnav-sub">Verlauf &amp; Heft</span><ul class="rsnav-list">' + ['spiele', 'verlauf', 'heft'].map(hideRow).join('') + '</ul>' +
      ('<button type="button" class="btn btn-sm" onclick="rsNav.toggleStart()">' + (cfg && cfg.startBtn ? '✓ Knopf „Ausgeblendet“ steht auf der Startseite (zum Entfernen tippen)' : 'Knopf „Ausgeblendet“ zur Startseite hinzufügen') + '</button>' + (hasBarUi() ? '<p class="muted-note">Für die untere Leiste und die „Mehr“-Menüs fügst du „Ausgeblendet“ unten über „Eintrag hinzufügen“ hinzu.</p>' : '')));
    h += grp('Seitenmenü & Startseite', 'Wähle zusätzliche Einträge, die du dort schnell erreichen möchtest.');
    [['side', 'Seitenmenü: Einträge am Ende', SIDE_ALL, 'Diese Einträge stehen am unteren Rand des Seitenmenüs, zum Beispiel Einstellungen oder Abmelden.'], ['start', 'Startseite: Bereich „Weiteres“', START_ALL, 'Ein zusätzlicher Bereich unter den Rätseln auf der Startseite.']].forEach(function (d) {
      var it = curList(d[0]);
      h += sec(d[0], d[1], '<p class="muted-note">' + d[3] + '</p><ul class="rsnav-list">' + (it.length ? '' : '<li class="muted-note">Noch keine Einträge. Tippe unten auf „Eintrag hinzufügen“.</li>') +
        it.map(function (k, i) { return '<li><span class="rsnav-ico">' + ic(k) + '</span><span class="rsnav-t">' + esc(LBL[k]) + '</span><button type="button" class="btn btn-sm" aria-label="Nach oben" ' + (i === 0 ? 'disabled' : '') + ' onclick="rsNav.listMove(\'' + d[0] + '\',\'' + k + '\',-1)"><svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button><button type="button" class="btn btn-sm" aria-label="Nach unten" ' + (i === it.length - 1 ? 'disabled' : '') + ' onclick="rsNav.listMove(\'' + d[0] + '\',\'' + k + '\',1)"><svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg></button>' + rm("rsNav.listRemove('" + d[0] + "','" + k + "')") + '</li>'; }).join('') +
        '</ul><button type="button" class="btn btn-sm" ' + (d[2].length - it.length ? '' : 'disabled ') + 'onclick="rsNav.pick(\'' + d[0] + '\')">+ Eintrag hinzufügen</button>' +
        (openPick === d[0] ? picker('rsnav-pk-' + d[0], d[2].filter(function (k) { return it.indexOf(k) < 0; }).map(function (k) { return { k: k, t: LBL[k], icon: ic(k) }; }), function (k) { return "rsNav.listAdd('" + d[0] + "','" + k + "')"; }) : '') +
        (cfg && cfg[d[0]] ? ' <button type="button" class="btn btn-sm" onclick="rsNav.listReset(\'' + d[0] + '\')">Auf Standard zurücksetzen</button>' : '') + (kontoPlaces() <= 1 && it.indexOf('konto') >= 0 ? '<p class="muted-note">Einstellungen bleiben hier, damit du sie immer erreichst.</p>' : ''));
    });
    if (!hasBarUi()) return h;
    h += grp('Untere Leiste (Handy)', 'Die Leiste am unteren Bildschirmrand und die Menüs dahinter.');
    /* Leiste */
    var barH = '<p class="muted-note">Am Handy erscheint diese Leiste unten. Höchstens ' + MAXBAR + ' Einträge; mit „Mehr“ öffnest du ein Menü mit weiteren Einträgen.' + (bar.length >= MAXBAR ? ' <strong>Die Leiste ist voll – entferne einen Eintrag, um einen neuen hinzuzufügen.</strong>' : '') + '</p><div class="rsnav-bar">' +
      bar.map(function (k, i) { var m = MENUIDS.indexOf(k) >= 0; return '<div class="rsnav-slot"><span class="rsnav-ico">' + (m ? DOTS : ic(k)) + '</span><span class="rsnav-t">' + (m ? 'Mehr' : esc(SHORT[k] || LBL[k])) + '</span>' + rm("rsNav.barRemove('" + k + "')") + '<span class="rsnav-mv"><button type="button" aria-label="Nach links" ' + (i === 0 ? 'disabled' : '') + ' onclick="rsNav.barMove(\'' + k + '\',-1)"><svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg></button><button type="button" aria-label="Nach rechts" ' + (i === bar.length - 1 ? 'disabled' : '') + ' onclick="rsNav.barMove(\'' + k + '\',1)"><svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></span></div>'; }).join('') +
      '<button type="button" class="rsnav-slot rsnav-add" aria-label="Eintrag hinzufügen" ' + (bar.length < MAXBAR && (PAGES.some(function (k) { return bar.indexOf(k) < 0 && !isHid(k, 'bar'); }) || MENUIDS.some(function (m) { return bar.indexOf(m) < 0; })) ? '' : 'disabled ') + 'onclick="rsNav.pick(\'bar\')"><span class="rsnav-ico">+</span></button>' + '</div>';
    if (openPick === 'bar') {
      var av = PAGES.filter(function (k) { return bar.indexOf(k) < 0 && !isHid(k, 'bar'); }).map(function (k) { return { k: k, t: LBL[k], icon: ic(k) }; });
      var free = MENUIDS.filter(function (m) { return bar.indexOf(m) < 0; });
      if (free.length) av.push({ k: 'menu', t: '„Mehr“-Menü', icon: DOTS });
      barH += picker('rsnav-pk', av, function (k) { return "rsNav.barAdd('" + k + "')"; });
    }
    barH += (cfg && cfg.bar ? '<button type="button" class="btn btn-sm" onclick="rsNav.resetBar()">Leiste auf Standard zurücksetzen</button>' : '');
    h += sec('bar', 'Untere Leiste', barH);
    /* Menüs */
    var mids = bar.filter(function (k) { return MENUIDS.indexOf(k) >= 0; });
    mids.forEach(function (id, n) {
      var it = ms[id] || [];
      var mh = '<p class="muted-note">Öffnet sich über „Mehr“ (⋯) in der Leiste und enthält diese Einträge.</p><ul class="rsnav-list">' + (it.length ? '' : '<li class="muted-note">Noch keine Einträge. Tippe unten auf „Eintrag hinzufügen“.</li>') +
        it.map(function (k, i) { return '<li><span class="rsnav-ico">' + ic(k) + (k === 'theme' ? '' : '') + '</span><span class="rsnav-t">' + esc(LBL[k]) + '</span>' + '<button type="button" class="btn btn-sm" aria-label="Nach oben" ' + (i === 0 ? 'disabled' : '') + ' onclick="rsNav.menuMove(\'' + id + '\',\'' + k + '\',-1)"><svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button><button type="button" class="btn btn-sm" aria-label="Nach unten" ' + (i === it.length - 1 ? 'disabled' : '') + ' onclick="rsNav.menuMove(\'' + id + '\',\'' + k + '\',1)"><svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg></button>' + rm("rsNav.menuRemove('" + id + "','" + k + "')") + '</li>'; }).join('') +
        '</ul><button type="button" class="btn btn-sm" ' + (menuPool(id).filter(function (k) { return it.indexOf(k) < 0; }).length ? '' : 'disabled ') + 'onclick="rsNav.pick(\'' + id + '\')">+ Eintrag hinzufügen</button>';
      if (openPick === id) {
        var pool = menuPool(id);
        mh += picker('rsnav-pk-' + id, pool.filter(function (k) { return it.indexOf(k) < 0; }).map(function (k) { return { k: k, t: LBL[k], icon: ic(k) }; }), function (k) { return "rsNav.menuAdd('" + id + "','" + k + "')"; });
      }
      h += sec('menu' + id, '„Mehr“-Menü' + (mids.length > 1 ? ' ' + (n + 1) : ''), mh);
    });
    return h;
  }
  function menuPool(id) { var pool = PAGES.filter(function (k) { return !isHid(k, 'bar'); }).concat(['logout']); if (id === 'm0') pool.push('theme'); return pool; }
  function paint() { var e = $('rsnav-ed'); if (e) e.innerHTML = html(); }
  function changed(rebuild) { store(); if (rebuild) buildBar(); paint(); }
  function toDefaultsIfNeeded() { ensure(); if (!cfg.bar) { cfg.bar = DEF_BAR.slice(); cfg.menus = { m0: DEF_M0.slice() }; } }
  function tidy() { if (cfg && !cfg.order && !cfg.bar && !cfg.side && !cfg.start && !cfg.pick && !cfg.fav && !(cfg.hidden && cfg.hidden.length)) cfg = null; }

  window.rsNav = {
    hasOrder: function () { return !!(cfg && cfg.order); },
    hasBar: function () { return !!(pk() || (cfg && cfg.bar)); },
    getFav: function () { return cfg && cfg.fav ? cfg.fav : ''; },
    setFav: function (v) { ensure(); if (v && PUZ.indexOf(v) >= 0 && v !== 'raetslio') cfg.fav = v; else delete cfg.fav; tidy(); store(); },
    pickHtml: function () {
      if (!hasBarUi()) return '';
      var cur = pk() || ['raetslio'];
      return '<div class="panel-subblock" id="rsnav-pick"><span class="label">Untere Leiste</span><p class="muted-note">Wähle, welche 1 oder 2 Rätselarten in der unteren Leiste stehen. Start, Einstellungen und „…“ bleiben immer. Gilt für alle deine Geräte mit Leiste.</p>' +
        PUZ.map(function (k) { return '<label style="display:flex;align-items:center;gap:10px;min-height:44px"><input type="checkbox" data-rsbp="' + k + '"' + (cur.indexOf(k) >= 0 ? ' checked' : '') + (cur.length >= 2 && cur.indexOf(k) < 0 || cur.length === 1 && cur[0] === k ? ' disabled' : '') + ' onchange="rsNav.togglePick(\'' + k + '\')"><span>' + esc(LBL[k]) + '</span></label>'; }).join('') +
        '<button type="button" class="btn btn-sm" onclick="rsNav.resetPick()">Auf Standard zurücksetzen</button></div>';
    },
    togglePick: function (k) {
      var cur = (pk() || ['raetslio']).slice(), i = cur.indexOf(k);
      if (i >= 0) { if (cur.length > 1) cur.splice(i, 1); } else if (cur.length < 2) cur.push(k);
      ensure(); cfg.pick = cur; store();
      buildBar();
      Array.prototype.slice.call(document.querySelectorAll('[data-rsbp]')).forEach(function (b) { var kk = b.getAttribute('data-rsbp'), on = cur.indexOf(kk) >= 0; b.checked = on; b.disabled = on ? cur.length === 1 : cur.length >= 2; });
    },
    resetPick: function () { if (cfg) { delete cfg.pick; tidy(); } store(); location.reload(); },
    applyOrder: applyOrder,
    get: function () { return cfg; },
    /* aus dem Konto geladen */
    set: function (c) { var n = clean(c), was = JSON.stringify(cfg); if (JSON.stringify(n) === was) return; var hadBar = !!(cfg && (cfg.bar || cfg.pick)); cfg = n; if (window.appState) appState.nav = cfg; try { if (cfg) localStorage.setItem(KEY, JSON.stringify(cfg)); else localStorage.removeItem(KEY); } catch (e) {} if (hadBar && !(cfg && (cfg.bar || cfg.pick))) { location.reload(); return; } applyOrder(); if (!cfg || !cfg.order) { try { resetOrderDom(); if (window.rsFav) rsFav.apply(); } catch (e) {} } buildBar(); try { if (window.rsFav) rsFav.apply(); } catch (e) {} paint(); },
    mount: function () { openPick = ''; paint(); },
    editorHtml: function () { return '<div id="rsnav-ed"></div>'; },
    pick: function (w) { openPick = openPick === w ? '' : w; paint(); },
    move: function (k, d) { ensure(); var o = curOrder().slice(), i = o.indexOf(k), j = i + d; while (j >= 0 && j < o.length && isHid(o[j], 'side') && isHid(o[j], 'start')) j += d; if (i < 0 || j < 0 || j >= o.length) return; o.splice(i, 1); o.splice(j, 0, k); cfg.order = o; store(); applyOrder(); paint(); },
    resetOrder: function () { if (!cfg) return; cfg.order = null; tidy(); store(); resetOrderDom(); try { if (window.rsFav) rsFav.apply(); } catch (e) {} paint(); },
    barRemove: function (k) { if (k === 'konto' && kontoPlaces() <= 1) return; toDefaultsIfNeeded(); cfg.bar = cfg.bar.filter(function (x) { return x !== k; }); delete cfg.menus[k]; openPick = ''; changed(true); },
    barMove: function (k, d) { toDefaultsIfNeeded(); var b = cfg.bar, i = b.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= b.length) return; b.splice(i, 1); b.splice(j, 0, k); changed(true); },
    menuMove: function (id, k, d) { toDefaultsIfNeeded(); var l = cfg.menus[id] || []; var i = l.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= l.length) return; l.splice(i, 1); l.splice(j, 0, k); changed(true); },
    showHidden: showHidden,
    sec: function (id, on) { SECS[id] = !!on; },
    listMove: function (n, k, d) { ensure(); var l = curList(n).slice(), i = l.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= l.length) return; l.splice(i, 1); l.splice(j, 0, k); cfg[n] = l; store(); applyOrder(); paint(); },
    listRemove: function (n, k) { if (k === 'konto' && kontoPlaces() <= 1) return; ensure(); cfg[n] = curList(n).filter(function (x) { return x !== k; }); store(); applyOrder(); paint(); },
    listAdd: function (n, k) { ensure(); var l = curList(n).slice(); if (l.indexOf(k) < 0) l.push(k); cfg[n] = l; openPick = ''; store(); applyOrder(); paint(); },
    listReset: function (n) { if (!cfg) return; delete cfg[n]; tidy(); store(); applyOrder(); paint(); },
    toggleStart: function () { ensure(); cfg.startBtn = !cfg.startBtn; if (!cfg.startBtn) delete cfg.startBtn; store(); applyHidden(); paint(); },
    hideAt: function (k, pl) {
      if (HIDE.indexOf(k) < 0) return; ensure(); var hw = cfg.hw || {}, l = (hw[k] || []).slice(), i = l.indexOf(pl);
      if (i >= 0) l.splice(i, 1); else { l.push(pl); if (pl === 'bar' && !cfg.bar) toDefaultsIfNeeded(); }
      if (l.length) hw[k] = l; else delete hw[k];
      cfg.hw = hw; cfg.hidden = HIDE.filter(function (x) { return hw[x]; });
      if (!cfg.hidden.length) { delete cfg.hidden; delete cfg.hw; }
      tidy(); store(); applyHidden(); if (cfg && cfg.bar) buildBar(); paint();
    },
    barAdd: function (k) {
      toDefaultsIfNeeded(); if (cfg.bar.length >= MAXBAR) return;
      if (k === 'menu') { var id = MENUIDS.filter(function (m) { return cfg.bar.indexOf(m) < 0; })[0]; if (!id) return; cfg.bar.push(id); cfg.menus[id] = id === 'm0' ? DEF_M0.slice() : ['support']; }
      else cfg.bar.push(k);
      openPick = ''; changed(true);
    },
    resetBar: function () { if (!cfg) return; var had = true; cfg.bar = null; cfg.menus = {}; tidy(); store(); openPick = ''; if (had) { location.reload(); } },
    menuRemove: function (id, k) { if (k === 'konto' && kontoPlaces() <= 1) return; toDefaultsIfNeeded(); cfg.menus[id] = (cfg.menus[id] || []).filter(function (x) { return x !== k; }); changed(true); },
    menuAdd: function (id, k) { toDefaultsIfNeeded(); var l = cfg.menus[id] || (cfg.menus[id] = []); if (l.indexOf(k) < 0) l.push(k); openPick = ''; changed(true); }
  };
  window.addEventListener('resize', function () { var e = $('rsnav-ed'); if (e) paint(); });
  load(); buildBar(); applyOrder();
  if (window.appState) appState.nav = cfg;
})();
