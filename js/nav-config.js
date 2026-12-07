/* ======================================================================
   Erweitert: Reihenfolge der Rätsel (Menü + Startseite), untere Leiste und „…“-Menüs anpassen.
   Gespeichert in appState.nav (wird mit dem Konto synchronisiert) und als Kopie in localStorage 'rs_nav' (schnelles Anwenden beim Laden).
   Form: { order: [Rätselschlüssel]|null, bar: ['start', …, 'm0']|null, menus: { m0: ['logout','support','theme'], m1: [...] } }
   ====================================================================== */
(function () {
  'use strict';
  var KEY = 'rs_nav', MAXBAR = 5, MENUIDS = ['m0', 'm1', 'm2', 'm3'];
  var PUZ = ['raetslio', 'sudoku', 'binoxxo', 'mauer', 'labyrinth', 'magic', 'wortsuche', 'hitori'];
  var LBL = { start: 'Start', raetslio: 'Rätslio', sudoku: 'Sudoku', binoxxo: 'Binoxxo', mauer: 'Zahlenmauer', labyrinth: 'Labyrinth', magic: 'Magisches Quadrat', wortsuche: 'Suchsel', hitori: 'Hitori', hidden: 'Ausgeblendet', heft: 'Rätselheft', spiele: 'Spielverlauf', verlauf: 'Druckverlauf', konto: 'Einstellungen', support: 'Support', logout: 'Abmelden', theme: 'Darstellung' };
  var SHORT = { magic: 'Magisch', heft: 'Heft', spiele: 'Spiele', verlauf: 'Druck', mauer: 'Mauer', konto: 'Einst.', wortsuche: 'Suchsel' };
  var PAGES = ['start'].concat(PUZ, ['hidden', 'heft', 'spiele', 'verlauf', 'konto', 'support']);
  var DEF_BAR = ['start', 'raetslio', 'konto', 'm0'], DEF_M0 = ['logout', 'support', 'theme'];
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
    if (Array.isArray(c.hidden)) { var sh = {}; o.hidden = c.hidden.filter(function (k) { if (PUZ.indexOf(k) < 0 || sh[k]) return false; sh[k] = 1; return true; }); if (!o.hidden.length) delete o.hidden; }
    if (o.hidden && c.startBtn) o.startBtn = true;
    return (o.order || o.bar || o.hidden) ? o : null;
  }
  function load() { try { cfg = clean(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { cfg = null; } }
  function store() {
    try { if (cfg) localStorage.setItem(KEY, JSON.stringify(cfg)); else localStorage.removeItem(KEY); } catch (e) {}
    if (window.appState) appState.nav = cfg;
    if (typeof schedulePersist === 'function') schedulePersist();
  }
  function curBar() { return cfg && cfg.bar ? cfg.bar : DEF_BAR; }
  function curMenus() { return cfg && cfg.bar ? cfg.menus : { m0: DEF_M0 }; }
  function curOrder() { return cfg && cfg.order ? cfg.order : PUZ; }
  function ensure() { if (!cfg) cfg = { order: null, bar: null, menus: {} }; }

  /* ---- Reihenfolge der Rätsel: Seitenmenü und Startseite ---- */
  function applyOrder() { applyOrder0(); applyHidden(); }
  function hiddenList() { return cfg && cfg.hidden ? cfg.hidden : []; }
  function applyHidden() {
    var hl = hiddenList();
    PUZ.forEach(function (k) {
      var on = hl.indexOf(k) >= 0, t = document.querySelector('.st-tile[data-key="' + k + '"]'), b = $('tab-' + k);
      if (t) t.classList.toggle('rsnav-hid', on);
      if (b) b.classList.toggle('rsnav-hid', on);
    });
    var ex = document.querySelector('.st-tile[data-key="hidden"]'), want = hl.length && cfg.startBtn;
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
  function showHidden() {
    var old = $('rs-hidden-pop'); if (old) old.remove();
    var hl = hiddenList(), m = document.createElement('div');
    m.id = 'rs-hidden-pop'; m.className = 'modal-backdrop rs-confirm'; m.setAttribute('data-open', 'true'); m.setAttribute('data-rs-confirm', '1'); m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', 'Ausgeblendet');
    var card = document.createElement('div'); card.className = 'modal-card';
    card.innerHTML = '<h2 class="section-title">Ausgeblendet</h2>' + (hl.length ? '' : '<p>Du hast keine Rätsel ausgeblendet.</p>');
    var list = document.createElement('div'); list.className = 'rsnav-hpop';
    hl.forEach(function (k) { var b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.innerHTML = (IC[k] || '') + '<span>' + esc(LBL[k]) + '</span>'; b.addEventListener('click', function () { end(); if (typeof switchMode === 'function') switchMode(k); }); list.appendChild(b); });
    var row = document.createElement('div'); row.className = 'rs-confirm-actions'; var no = document.createElement('button'); no.type = 'button'; no.className = 'btn'; no.textContent = 'Schließen'; row.appendChild(no);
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
    var d = ['raetslio', 'sudoku', 'binoxxo', 'mauer', 'labyrinth', 'magic', 'wortsuche', 'hitori'];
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
    if (!cfg || !cfg.bar) return; /* Standard: Leiste bleibt unverändert (inkl. Lieblingsrätsel) */
    Array.prototype.slice.call(nav.querySelectorAll(':scope > button')).forEach(function (b) { b.remove(); });
    curBar().forEach(function (k) { nav.appendChild(barBtn(k)); });
    nav.style.setProperty('--rs-bn-n', String(curBar().length));
    nav.setAttribute('data-n', String(curBar().length));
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
      var items = ms.m0 || DEF_M0;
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
      ms[id].forEach(function (k) { d.appendChild(k === 'logout' ? actionItem(k) : k === 'support' ? actionItem(k) : pageItem(k)); });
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
    if (!m) { var p = location.pathname.replace(/^\/|\/$/g, '').split('/')[0]; m = p || 'start'; }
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
        e.stopPropagation();
        var open = !more0.classList.contains('rs-open'); closeAll();
        more0.classList.toggle('rs-open', open); more0.setAttribute('aria-hidden', open ? 'false' : 'true'); syncM0();
      });
    }
    Array.prototype.forEach.call(document.querySelectorAll('#rs-appnav button[data-menu]:not(#rs-am-btn)'), function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var p = $('rs-appmore-' + b.getAttribute('data-menu')); if (!p) return;
        var open = !p.classList.contains('rs-open'); closeAll();
        if (open) { if (more0) more0.classList.remove('rs-open'); var b0 = $('rs-am-btn'); if (b0) { b0.classList.remove('rs-am-on'); b0.setAttribute('aria-expanded', 'false'); } p.classList.add('rs-open'); p.setAttribute('aria-hidden', 'false'); b.classList.add('rs-am-on'); b.setAttribute('aria-expanded', 'true'); }
      });
    });
  }
  if (more0 && window.MutationObserver) new MutationObserver(syncM0).observe(more0, { attributes: true, attributeFilter: ['class'] });
  if (!window.__rsNavDoc) {
    window.__rsNavDoc = 1;
    document.addEventListener('click', function (e) { if (!e.target.closest || (!e.target.closest('.rs-appmore')) && !(e.target.closest('#rs-appnav button[data-menu]'))) closeAll(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeAll(); });
    document.addEventListener('scroll', function () { closeAll(); }, { capture: true, passive: true });
    var dr = $('rs-drawer'); if (dr && window.MutationObserver) new MutationObserver(closeAll).observe(dr, { attributes: true, attributeFilter: ['aria-selected'], subtree: true });
  }

  /* ---- Editor (Einstellungen > Erweitert) ---- */
  function ic(k) { return IC[k] || ''; }
  function rm(b) { return '<button type="button" class="rsnav-x" aria-label="Entfernen" onclick="' + b + '">−</button>'; }
  function picker(id, list, onpick) {
    if (!list.length) return '';
    return '<div class="rsnav-pick" id="' + id + '">' + list.map(function (x) { return '<button type="button" class="btn btn-sm" onclick="' + onpick(x.k) + '">' + (x.icon || '') + '<span>' + esc(x.t) + '</span></button>'; }).join('') + '</div>';
  }
  var openPick = '';
  function hasBarUi() { try { return !!nav && getComputedStyle(nav).display !== 'none'; } catch (e) { return true; } }
  function html() {
    var o = curOrder(), bar = curBar(), ms = curMenus(), h = '';
    h += '<div class="panel-subblock"><span class="label">Reihenfolge der Rätsel</span><p class="muted-note">Gilt für das Seitenmenü und die Startseite.</p><ol class="rsnav-list">' +
      o.map(function (k, i) { return '<li><span class="rsnav-ico">' + ic(k) + '</span><span class="rsnav-t">' + esc(LBL[k]) + '</span>' +
        '<button type="button" class="btn btn-sm" aria-label="Nach oben" ' + (i === 0 ? 'disabled' : '') + ' onclick="rsNav.move(\'' + k + '\',-1)">↑</button>' +
        '<button type="button" class="btn btn-sm" aria-label="Nach unten" ' + (i === o.length - 1 ? 'disabled' : '') + ' onclick="rsNav.move(\'' + k + '\',1)">↓</button></li>'; }).join('') +
      '</ol>' + (cfg && cfg.order ? '<button type="button" class="btn btn-sm" onclick="rsNav.resetOrder()">Reihenfolge zurücksetzen</button>' : '') + '</div>';
    h += '<div class="panel-subblock"><span class="label">Rätsel ausblenden</span><p class="muted-note">Ausgeblendete Rätsel verschwinden aus Menü, Startseite und Leiste. Mit dem Knopf „Ausgeblendet“ rufst du sie in einem Fenster wieder auf.</p><ul class="rsnav-list">' +
      PUZ.map(function (k) { var on = hiddenList().indexOf(k) >= 0; return '<li><span class="rsnav-ico">' + ic(k) + '</span><span class="rsnav-t">' + esc(LBL[k]) + '</span><button type="button" class="btn btn-sm" onclick="rsNav.toggleHide(\'' + k + '\')">' + (on ? 'Einblenden' : 'Ausblenden') + '</button></li>'; }).join('') + '</ul>' +
      (hiddenList().length ? '<button type="button" class="btn btn-sm" onclick="rsNav.toggleStart()">' + (cfg.startBtn ? '✓ Knopf „Ausgeblendet“ auf der Startseite' : 'Knopf „Ausgeblendet“ auf der Startseite anzeigen') + '</button>' + (hasBarUi() ? '<p class="muted-note">Für Leiste und „…“-Menüs findest du „Ausgeblendet“ in der Auswahl beim Hinzufügen.</p>' : '') : '') + '</div>';
    if (!hasBarUi()) return h;
    /* Leiste */
    h += '<div class="panel-subblock"><span class="label">Untere Leiste</span><p class="muted-note">Höchstens ' + MAXBAR + ' Einträge.</p><div class="rsnav-bar">' +
      bar.map(function (k, i) { var m = MENUIDS.indexOf(k) >= 0; return '<div class="rsnav-slot"><span class="rsnav-ico">' + (m ? DOTS : ic(k)) + '</span><span class="rsnav-t">' + (m ? 'Mehr' : esc(SHORT[k] || LBL[k])) + '</span>' + rm("rsNav.barRemove('" + k + "')") + '<span class="rsnav-mv"><button type="button" aria-label="Nach links" ' + (i === 0 ? 'disabled' : '') + ' onclick="rsNav.barMove(\'' + k + '\',-1)">←</button><button type="button" aria-label="Nach rechts" ' + (i === bar.length - 1 ? 'disabled' : '') + ' onclick="rsNav.barMove(\'' + k + '\',1)">→</button></span></div>'; }).join('') +
      (bar.length < MAXBAR ? '<button type="button" class="rsnav-slot rsnav-add" aria-label="Eintrag hinzufügen" onclick="rsNav.pick(\'bar\')"><span class="rsnav-ico">+</span></button>' : '') + '</div>';
    if (openPick === 'bar') {
      var av = PAGES.filter(function (k) { return bar.indexOf(k) < 0 && (k !== 'hidden' || hiddenList().length) && hiddenList().indexOf(k) < 0; }).map(function (k) { return { k: k, t: LBL[k], icon: ic(k) }; });
      var free = MENUIDS.filter(function (m) { return bar.indexOf(m) < 0; });
      if (free.length) av.push({ k: 'menu', t: '„…“-Menü', icon: DOTS });
      h += picker('rsnav-pk', av, function (k) { return "rsNav.barAdd('" + k + "')"; });
    }
    h += (cfg && cfg.bar ? '<button type="button" class="btn btn-sm" onclick="rsNav.resetBar()">Leiste zurücksetzen</button>' : '') + '</div>';
    /* Menüs */
    var mids = bar.filter(function (k) { return MENUIDS.indexOf(k) >= 0; });
    mids.forEach(function (id, n) {
      var it = ms[id] || [];
      h += '<div class="panel-subblock"><span class="label">„…“-Menü' + (mids.length > 1 ? ' ' + (n + 1) : '') + '</span><ul class="rsnav-list">' +
        it.map(function (k, i) { return '<li><span class="rsnav-ico">' + ic(k) + (k === 'theme' ? '' : '') + '</span><span class="rsnav-t">' + esc(LBL[k]) + '</span>' + '<button type="button" class="btn btn-sm" aria-label="Nach oben" ' + (i === 0 ? 'disabled' : '') + ' onclick="rsNav.menuMove(\'' + id + '\',\'' + k + '\',-1)">↑</button><button type="button" class="btn btn-sm" aria-label="Nach unten" ' + (i === it.length - 1 ? 'disabled' : '') + ' onclick="rsNav.menuMove(\'' + id + '\',\'' + k + '\',1)">↓</button>' + rm("rsNav.menuRemove('" + id + "','" + k + "')") + '</li>'; }).join('') +
        '</ul><button type="button" class="btn btn-sm" onclick="rsNav.pick(\'' + id + '\')">+ Eintrag hinzufügen</button>';
      if (openPick === id) {
        var pool = PAGES.filter(function (k) { return (k !== 'hidden' || hiddenList().length) && hiddenList().indexOf(k) < 0; }).concat(['logout']); if (id === 'm0') pool.push('theme');
        h += picker('rsnav-pk-' + id, pool.filter(function (k) { return it.indexOf(k) < 0; }).map(function (k) { return { k: k, t: LBL[k], icon: ic(k) }; }), function (k) { return "rsNav.menuAdd('" + id + "','" + k + "')"; });
      }
      h += '</div>';
    });
    return h;
  }
  function paint() { var e = $('rsnav-ed'); if (e) e.innerHTML = html(); }
  function changed(rebuild) { store(); if (rebuild) buildBar(); paint(); }
  function toDefaultsIfNeeded() { ensure(); if (!cfg.bar) { cfg.bar = DEF_BAR.slice(); cfg.menus = { m0: DEF_M0.slice() }; } }
  function tidy() { if (cfg && !cfg.order && !cfg.bar && !(cfg.hidden && cfg.hidden.length)) cfg = null; }

  window.rsNav = {
    hasOrder: function () { return !!(cfg && cfg.order); },
    hasBar: function () { return !!(cfg && cfg.bar); },
    applyOrder: applyOrder,
    get: function () { return cfg; },
    /* aus dem Konto geladen */
    set: function (c) { var n = clean(c), was = JSON.stringify(cfg); if (JSON.stringify(n) === was) return; var hadBar = !!(cfg && cfg.bar); cfg = n; try { if (cfg) localStorage.setItem(KEY, JSON.stringify(cfg)); else localStorage.removeItem(KEY); } catch (e) {} if (hadBar && !(cfg && cfg.bar)) { location.reload(); return; } applyOrder(); if (!cfg || !cfg.order) { try { resetOrderDom(); if (window.rsFav) rsFav.apply(); } catch (e) {} } buildBar(); paint(); },
    mount: function () { openPick = ''; paint(); },
    editorHtml: function () { return '<div id="rsnav-ed"></div>'; },
    pick: function (w) { openPick = openPick === w ? '' : w; paint(); },
    move: function (k, d) { ensure(); var o = curOrder().slice(), i = o.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= o.length) return; o.splice(i, 1); o.splice(j, 0, k); cfg.order = o; store(); applyOrder(); paint(); },
    resetOrder: function () { if (!cfg) return; cfg.order = null; tidy(); store(); resetOrderDom(); try { if (window.rsFav) rsFav.apply(); } catch (e) {} paint(); },
    barRemove: function (k) { toDefaultsIfNeeded(); cfg.bar = cfg.bar.filter(function (x) { return x !== k; }); delete cfg.menus[k]; openPick = ''; changed(true); },
    barMove: function (k, d) { toDefaultsIfNeeded(); var b = cfg.bar, i = b.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= b.length) return; b.splice(i, 1); b.splice(j, 0, k); changed(true); },
    menuMove: function (id, k, d) { toDefaultsIfNeeded(); var l = cfg.menus[id] || []; var i = l.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= l.length) return; l.splice(i, 1); l.splice(j, 0, k); changed(true); },
    showHidden: showHidden,
    toggleStart: function () { if (!cfg || !cfg.hidden) return; cfg.startBtn = !cfg.startBtn; if (!cfg.startBtn) delete cfg.startBtn; store(); applyHidden(); paint(); },
    toggleHide: function (k) {
      ensure(); var hl = (cfg.hidden || []).slice(), i = hl.indexOf(k);
      if (i >= 0) hl.splice(i, 1); else { hl.push(k); if (!cfg.bar && DEF_BAR.indexOf(k) >= 0) toDefaultsIfNeeded(); }
      cfg.hidden = hl;
      if (cfg.bar) {
        var drop = function (x) { return hl.indexOf(x) < 0 && (x !== 'hidden' || hl.length); };
        cfg.bar = cfg.bar.filter(drop); Object.keys(cfg.menus).forEach(function (id) { cfg.menus[id] = (cfg.menus[id] || []).filter(drop); });
      }
      if (!hl.length) { delete cfg.hidden; delete cfg.startBtn; } tidy(); store(); applyHidden(); if (cfg && cfg.bar) buildBar(); paint();
    },
    barAdd: function (k) {
      toDefaultsIfNeeded(); if (cfg.bar.length >= MAXBAR) return;
      if (k === 'menu') { var id = MENUIDS.filter(function (m) { return cfg.bar.indexOf(m) < 0; })[0]; if (!id) return; cfg.bar.push(id); cfg.menus[id] = id === 'm0' ? DEF_M0.slice() : ['support']; }
      else cfg.bar.push(k);
      openPick = ''; changed(true);
    },
    resetBar: function () { if (!cfg) return; var had = true; cfg.bar = null; cfg.menus = {}; tidy(); store(); openPick = ''; if (had) { location.reload(); } },
    menuRemove: function (id, k) { toDefaultsIfNeeded(); cfg.menus[id] = (cfg.menus[id] || []).filter(function (x) { return x !== k; }); changed(true); },
    menuAdd: function (id, k) { toDefaultsIfNeeded(); var l = cfg.menus[id] || (cfg.menus[id] = []); if (l.indexOf(k) < 0) l.push(k); openPick = ''; changed(true); }
  };
  window.addEventListener('resize', function () { var e = $('rsnav-ed'); if (e) paint(); });
  load(); buildBar(); applyOrder();
  if (window.appState) appState.nav = cfg;
})();
