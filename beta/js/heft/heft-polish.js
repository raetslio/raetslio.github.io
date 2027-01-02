/* Rätselheft: Drag-and-Drop, „ganz nach oben/unten“, Ladeanzeige, Tastatur im Zoom */
'use strict';
(function () {
  if (typeof BK === 'undefined' || typeof refreshUI !== 'function') return;
  var list = document.getElementById('bk-list'); if (!list) return;

  /* Verschieben an Zielposition (nutzt manuelle Reihenfolge wie BK.move) */
  BK.moveTo = function (id, toIdx) {
    if (bk.opts.sort !== 'manual') { bk.items = displayItems(); bk.opts.sort = 'manual'; }
    var i = bk.items.findIndex(function (x) { return x.id === id; });
    if (i < 0) return; toIdx = Math.max(0, Math.min(bk.items.length - 1, toIdx));
    if (i === toIdx) return;
    var it = bk.items.splice(i, 1)[0]; bk.items.splice(toIdx, 0, it);
    refreshUI(); flash(id);
  };
  function flash(id) {
    var el = list.querySelector('[data-id="' + id + '"]'); if (!el) return;
    el.classList.add('bk-moved'); try { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
  }

  /* Nach jedem Neuaufbau Zeilen mit IDs und Griffen versehen */
  function decorate() {
    var items = displayItems(), rows = list.querySelectorAll('.bk-item');
    rows.forEach(function (row, i) {
      var it = items[i]; if (!it) return;
      row.dataset.id = it.id; row.setAttribute('draggable', 'true');
      var no = row.querySelector('.no'); if (no) { no.title = 'Ziehen zum Verschieben'; no.setAttribute('aria-label', 'Position ' + (i + 1) + ', ziehen zum Verschieben'); }
    });
  }
  var origRefresh = refreshUI;
  refreshUI = function (k) { origRefresh(k); decorate(); };
  decorate();

  /* Maus/Desktop: HTML5-Drag */
  var dragId = null;
  function clear() { list.querySelectorAll('.bk-over-top,.bk-over-bottom,.bk-dragging').forEach(function (e) { e.classList.remove('bk-over-top', 'bk-over-bottom', 'bk-dragging'); }); }
  function rowAt(t) { return t && t.closest ? t.closest('.bk-item[data-id]') : null; }
  list.addEventListener('dragstart', function (e) {
    var row = rowAt(e.target); if (!row || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); return; }
    dragId = row.dataset.id; row.classList.add('bk-dragging'); e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', dragId); } catch (x) {}
  });
  list.addEventListener('dragover', function (e) {
    if (!dragId) return; var row = rowAt(e.target); if (!row) return; e.preventDefault();
    var r = row.getBoundingClientRect(), top = e.clientY < r.top + r.height / 2;
    list.querySelectorAll('.bk-over-top,.bk-over-bottom').forEach(function (x) { x.classList.remove('bk-over-top', 'bk-over-bottom'); });
    row.classList.add(top ? 'bk-over-top' : 'bk-over-bottom');
  });
  list.addEventListener('drop', function (e) {
    if (!dragId) return; var row = rowAt(e.target); if (!row) return; e.preventDefault();
    var r = row.getBoundingClientRect(), top = e.clientY < r.top + r.height / 2;
    var ids = displayItems().map(function (x) { return x.id; }), from = ids.indexOf(dragId), to = ids.indexOf(row.dataset.id);
    if (from < to) to -= 1; if (!top) to += 1; if (from < to && !top) to -= 0;
    var id = dragId; dragId = null; clear(); BK.moveTo(id, Math.max(0, Math.min(ids.length - 1, to < 0 ? 0 : to)));
  });
  list.addEventListener('dragend', function () { dragId = null; clear(); });

  /* iPhone/Touch: Nummer als Griff, Finger ziehen */
  var t = null;
  list.addEventListener('touchstart', function (e) {
    var no = e.target.closest && e.target.closest('.no'); if (!no) return;
    var row = rowAt(no); if (!row) return; t = { id: row.dataset.id, row: row, over: null, top: false };
    row.classList.add('bk-dragging'); if (navigator.vibrate && !(window.rsHaptic && !rsHaptic.get())) navigator.vibrate(8);
  }, { passive: true });
  list.addEventListener('touchmove', function (e) {
    if (!t) return; e.preventDefault();
    var p = e.touches[0], el = document.elementFromPoint(p.clientX, p.clientY), row = rowAt(el);
    list.querySelectorAll('.bk-over-top,.bk-over-bottom').forEach(function (x) { x.classList.remove('bk-over-top', 'bk-over-bottom'); });
    if (row && row !== t.row) { var r = row.getBoundingClientRect(); t.over = row; t.top = p.clientY < r.top + r.height / 2; row.classList.add(t.top ? 'bk-over-top' : 'bk-over-bottom'); } else t.over = null;
    if (p.clientY < 90) window.scrollBy(0, -12); else if (p.clientY > innerHeight - 90) window.scrollBy(0, 12);
  }, { passive: false });
  function touchEnd() {
    if (!t) return; var s = t; t = null; clear();
    if (!s.over) return;
    var ids = displayItems().map(function (x) { return x.id; }), from = ids.indexOf(s.id), to = ids.indexOf(s.over.dataset.id);
    if (from < to) to -= 1; if (!s.top) to += 1; BK.moveTo(s.id, to);
  }
  list.addEventListener('touchend', touchEnd); list.addEventListener('touchcancel', function () { t = null; clear(); });

  /* Tastatur: Alt+Pfeil auf der Nummer verschiebt, Pos1/Ende ganz nach oben/unten */
  list.addEventListener('keydown', function (e) {
    var row = rowAt(e.target); if (!row || !e.altKey) return;
    var ids = displayItems().map(function (x) { return x.id; }), i = ids.indexOf(row.dataset.id);
    if (e.key === 'ArrowUp') { e.preventDefault(); BK.moveTo(row.dataset.id, i - 1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); BK.moveTo(row.dataset.id, i + 1); }
    else if (e.key === 'Home') { e.preventDefault(); BK.moveTo(row.dataset.id, 0); }
    else if (e.key === 'End') { e.preventDefault(); BK.moveTo(row.dataset.id, ids.length - 1); }
  });

  /* Ladeanzeige der Vorschau */
  var origThumbs = renderThumbs, box = document.getElementById('bk-thumbs');
  renderThumbs = function () {
    if (box) box.classList.add('bk-loading');
    requestAnimationFrame(function () { try { origThumbs(); } finally { if (box) box.classList.remove('bk-loading'); decorateThumbs(); } });
  };
  function decorateThumbs() {
    if (window.bkAfterThumbs) window.bkAfterThumbs();
    if (!box) return;
    box.querySelectorAll('.bk-thumb').forEach(function (th) { th.tabIndex = 0; th.setAttribute('role', 'button'); th.setAttribute('aria-label', 'Seite vergrößern'); });
  }
  if (box) box.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('bk-thumb')) { e.preventDefault(); e.target.click(); } });

  /* Zoom: Escape schließt */
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var z = document.querySelector('.bk-zoom'); if (z) z.remove(); } });
})();

/* Rätselheft: Reiter, Heft-Menü, Rätselart-Kacheln, Einstellungsgruppen */
(function () {
  var v = document.getElementById('view-heft'), tiles = document.getElementById('bk-tiles');
  if (!v || !tiles) return;
  function $(id) { return document.getElementById(id); }
  var cur = 1;
  function tab(n) {
    cur = +n; v.setAttribute('data-bk-tab', n);
    v.querySelectorAll('#bk-steps .seg-btn').forEach(function (b) { b.classList.toggle('done', +b.getAttribute('data-bk-tab') < cur); });
    var pv = $('bk-prev'), nx = $('bk-next'); if (pv) pv.style.visibility = cur === 1 ? 'hidden' : ''; if (nx) nx.style.display = cur === 3 ? 'none' : '';
    if (typeof BK !== 'undefined' && BK.closeAdd && $('bk-add-sec') && !$('bk-add-sec').classList.contains('hidden')) BK.closeAdd();
    syncOpts(); copyCover();
    v.querySelectorAll('#bk-steps .seg-btn').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-bk-tab') === String(n) ? 'true' : 'false'); });
  }
  window.bkTab = function (n, noScroll) { tab(n); if (!noScroll) { try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); } } };
  window.bkNav = function (d) { var n = Math.max(1, Math.min(3, cur + d)); if (n === 2 && !(typeof bk !== 'undefined' && bk.items.length)) { n = 1; } window.bkTab(n); };
  function syncOpts() { var ac = typeof bk !== 'undefined' && bk.opts && bk.opts.accent; if (ac) v.querySelectorAll('.bk-sty').forEach(function (g) { g.style.setProperty('--acc', ac); }); document.querySelectorAll('.bk-seg').forEach(function (g) { var s = $(g.getAttribute('data-sel')); if (!s) return; g.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-v') === s.value ? 'true' : 'false'); b.disabled = !!s.disabled; }); }); }
  /* Auswahllisten mit wenigen Optionen werden zu Glas-Wählern (wie die untere Leiste); die Liste bleibt versteckt als Wertspeicher */
  ['bk-o-pnpos', 'bk-o-cimgmode', 'bk-o-solper', 'bk-gen-diff', 'bk-gen-op'].forEach(function (id) {
    var s = $(id); if (!s || s.closest('.bk-hide')) return;
    var g = document.createElement('div'); g.className = 'segmented bk-seg bk-seg-full'; g.setAttribute('data-sel', id); g.setAttribute('role', 'group'); g.setAttribute('aria-label', s.getAttribute('aria-label') || 'Auswahl');
    [].forEach.call(s.options, function (o) { var b = document.createElement('button'); b.type = 'button'; b.className = 'seg-btn'; b.setAttribute('data-v', o.value); b.setAttribute('aria-pressed', 'false'); b.textContent = o.text.replace(/\s*\(.*\)\s*$/, '').replace(' pro Seite', ''); g.appendChild(b); });
    var w = document.createElement('div'); w.className = 'bk-hide'; s.parentNode.insertBefore(g, s); s.parentNode.insertBefore(w, s); w.appendChild(s);
    if (window.MutationObserver) new MutationObserver(function () { syncOpts(); }).observe(s, { attributes: true, attributeFilter: ['disabled'] });
  });
  var rfu = window.refreshUI; if (typeof refreshUI === 'function') { var rf0 = refreshUI; refreshUI = function () { var r = rf0.apply(this, arguments); syncOpts(); return r; }; }
  document.querySelectorAll('.bk-seg button').forEach(function (b) { b.addEventListener('click', function () { BK.pick(b.parentNode.getAttribute('data-sel'), b.getAttribute('data-v')); setTimeout(syncOpts, 0); }); });
  function copyCover() { var h = (typeof lastSvgs !== 'undefined' && lastSvgs[0]) || ''; v.querySelectorAll('.bk-cvslot').forEach(function (e) { e.innerHTML = h; }); }
  window.bkAfterThumbs = function () { copyCover(); syncOpts(); };
  tab(1);
  v.querySelectorAll('#bk-steps .seg-btn').forEach(function (b) { b.addEventListener('click', function () { tab(b.getAttribute('data-bk-tab')); }); });

  var menu = $('bk-menu'), mbtn = $('bk-more-btn');
  var mbd = $('bk-menu-bd'), pick = $('bk-pick'), pbtn = $('bk-pick-btn');
  if (menu.parentNode !== document.body) { document.body.appendChild(mbd); document.body.appendChild(menu); document.body.appendChild(pick); } /* Fenster liegen über der unteren Leiste */
  function sheetOpen(el, o) {
    menu.classList.add('hidden'); pick.classList.add('hidden'); if (o) el.classList.remove('hidden'); mbd.classList.toggle('hidden', !o);
    mbtn.setAttribute('aria-expanded', o && el === menu ? 'true' : 'false'); pbtn.setAttribute('aria-expanded', o && el === pick ? 'true' : 'false');
    if (!o && document.activeElement && (menu.contains(document.activeElement) || pick.contains(document.activeElement))) document.activeElement.blur();
  }
  function menuOpen(o) { sheetOpen(menu, o); }
  mbtn.addEventListener('click', function () { menuOpen(menu.classList.contains('hidden')); });
  pbtn.addEventListener('click', function () { if (pick.classList.contains('hidden')) { if (window.bkPickBuild) window.bkPickBuild(); sheetOpen(pick, true); } else sheetOpen(pick, false); });
  mbd.addEventListener('click', function () { sheetOpen(menu, false); });
  menu.addEventListener('click', function (e) { if (e.target.closest('button')) menuOpen(false); });
  pick.addEventListener('click', function (e) { if (e.target.closest('button')) sheetOpen(pick, false); });
  menu.addEventListener('change', function (e) { if (e.target.type === 'file') menuOpen(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && (!menu.classList.contains('hidden') || !pick.classList.contains('hidden'))) { e.stopPropagation(); sheetOpen(menu, false); } }, true);

  var sel = $('bk-gen-type'), sec = $('bk-add-sec'), tg = $('bk-add-toggle'), touched = false;
  if (sec && sec.parentNode !== document.body) document.body.appendChild(sec); /* Fenster liegt über der unteren Leiste */
  function syncTiles() { tiles.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-k') === sel.value ? 'true' : 'false'); }); }
  function addOpen(o) { sec.classList.toggle('hidden', !o); document.body.classList.toggle('bk-noscroll', !!o); tg.setAttribute('aria-expanded', o ? 'true' : 'false'); if (o) { syncTiles(); var f = tiles.querySelector('button[aria-pressed="true"]'); if (f) f.focus(); } }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sec.classList.contains('hidden')) { e.stopPropagation(); BK.closeAdd(); } }, true);
  tg.addEventListener('click', function () { touched = true; addOpen(sec.classList.contains('hidden')); });
  tiles.querySelectorAll('button').forEach(function (b) { b.addEventListener('click', function () { sel.value = b.getAttribute('data-k'); BK.onGenType(); syncTiles(); }); });
  syncTiles();

  function sum() {
    var c = $('bk-count').textContent, p = $('bk-pages').textContent;
    var t = c + ' Rätsel · ' + p; $('bk-sum').textContent = t; var s2 = $('bk-sum2'); if (s2) s2.textContent = '„' + (bk.opts.title || bk.name) + '“ – ' + t + '. Kontrolliere unten die Seiten und drucke oder speichere das Heft.';
    var nx = $('bk-next'); if (nx) nx.disabled = c === '0' && cur === 1;
  }
  var mo = new MutationObserver(sum);
  mo.observe($('bk-count'), { childList: true, characterData: true, subtree: true });
  mo.observe($('bk-pages'), { childList: true, characterData: true, subtree: true });
  sum();

  var groups = v.querySelectorAll('details.bk-group');
  groups.forEach(function (g) { g.addEventListener('toggle', function () { if (g.open) groups.forEach(function (o) { if (o !== g) o.open = false; }); }); });
})();

/* Gestalten: Liste mit aktuellem Wert, Antippen öffnet nur diese Gruppe */
(function () {
  var aside = document.querySelector('#view-heft aside[data-t="2"]'); if (!aside) return;
  var groups = [].slice.call(aside.querySelectorAll('details.bk-group')); if (!groups.length) return;
  function el(id) { return document.getElementById(id); }
  function txt(id) { var s = el(id); return s && s.options[s.selectedIndex] ? s.options[s.selectedIndex].text : ''; }
  var vals = {
    'Titelseite': function () { return el('bk-o-cover').checked ? 'Magazin' : 'Aus'; },
    'Seiten & Layout': function () { return el('bk-o-format').value === 'a5' ? 'A5-Heft' : 'A4'; },
    'Anleitungen & Inhalt': function () { return ['bk-o-rules', 'bk-o-toc'].filter(function (i) { return el(i).checked; }).length + ' von 2 an'; },
    'Lösungen': function () { return !el('bk-o-sol').checked ? 'Aus' : el('bk-o-solprint').checked ? el('bk-o-solper').value + ' pro Seite' : 'QR-Code'; }
  };
  groups.forEach(function (g) {
    var s = g.querySelector(':scope > summary'); g.setAttribute('data-n', s.textContent);
    var sp = document.createElement('span'); sp.className = 'bk-val'; s.appendChild(sp);
  });
  function upd() { groups.forEach(function (g) { var f = vals[g.getAttribute('data-n')], sp = g.querySelector(':scope > summary > .bk-val'); try { sp.textContent = f ? f() : ''; } catch (e) {} }); }
  var back = document.createElement('button'); back.type = 'button'; back.className = 'bk-back hidden'; back.textContent = '‹ Alle Einstellungen';
  groups[0].parentNode.insertBefore(back, groups[0]);
  groups.forEach(function (g) {
    g.addEventListener('toggle', function () {
      if (g.open) { aside.setAttribute('data-drill', '1'); back.classList.remove('hidden'); try { aside.scrollIntoView({ block: 'start' }); } catch (e) {} }
      else if (!groups.some(function (o) { return o.open; })) { aside.removeAttribute('data-drill'); back.classList.add('hidden'); upd(); }
    });
  });
  back.addEventListener('click', function () { groups.forEach(function (o) { o.open = false; }); });
  aside.addEventListener('change', upd);
  aside.addEventListener('click', function () { setTimeout(upd, 0); });
  document.querySelectorAll('#bk-steps .seg-btn').forEach(function (b) { b.addEventListener('click', function () { setTimeout(upd, 0); }); });
  setTimeout(upd, 300); setTimeout(upd, 1500);
})();
