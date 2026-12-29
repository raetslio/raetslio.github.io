/* Rätselheft: gesicherte Heft-Datei auf die Seite ziehen und loslassen (nur angemeldet). */
'use strict';
(function () {
  var view, card, timer;
  var ICON = '<svg viewBox="0 -1 24 28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 12C9 9 4 9 1.5 10.5V25c2.5-1 7.5-1 10.5 1.5 3-2.5 8-2.5 10.5-1.5V10.5C20 9 15 9 12 12zM12 12v14.5M12 0v6.5M9 4l3 3 3-3"/></svg>';
  var css = document.createElement('style');
  css.textContent = '#bk-drop{position:fixed;inset:0;z-index:3000;display:flex;touch-action:none;overscroll-behavior:contain;-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);' +
    'padding:calc(12px + env(safe-area-inset-top)) calc(12px + env(safe-area-inset-right)) calc(12px + env(safe-area-inset-bottom)) calc(12px + env(safe-area-inset-left))}' +
    '#bk-drop>div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:20px;text-align:center;border:3px solid var(--primary);border-radius:28px;' +
    'background:var(--surface-container-low);background:color-mix(in srgb,var(--surface-container-low) 78%,transparent);color:var(--primary);font-size:1.15rem;font-weight:600}' +
    'html.bk-dragging,html.bk-dragging body{overflow:hidden!important;overscroll-behavior:none}' +
    '.modal-backdrop.bk-drop-card{align-items:center!important;padding:16px!important;z-index:3001}' +
    '.bk-drop-card .modal-card{border-radius:var(--rounded-lg)!important;padding-bottom:var(--space-md)!important;max-height:90dvh}' +
    '.bk-drop-card .modal-card::before{display:none!important}' +
    '.bk-drop-card .btn.bk-red{background:#c62828;border-color:#c62828;color:#fff}' +
    '#bk-drop svg{width:120px;height:140px}' +
    '@media (prefers-reduced-motion:no-preference){html:not([data-reduce-motion]) #bk-drop{animation:rsFade .15s ease-out}}';
  document.head.appendChild(css);

  function loggedIn() { return !!(window.RSAUTH && RSAUTH.isLoggedIn && RSAUTH.isLoggedIn()); }
  /* Beim Ziehen ist oft nur der Typ bekannt: eindeutig falsche Typen ausschließen */
  function fits(dt) {
    if (!dt || Array.prototype.indexOf.call(dt.types || [], 'Files') < 0) return false;
    var files = Array.prototype.filter.call(dt.items || [], function (i) { return i.kind === 'file'; });
    return !files.length || files.some(function (i) { return /^$|json|octet-stream/i.test(i.type); });
  }
  var sx = 0, sy = 0;
  function hasFiles(dt) { return !!dt && Array.prototype.indexOf.call(dt.types || [], 'Files') >= 0; }
  function block(e) { if (view) e.preventDefault(); }
  function keep() { if (view && (scrollX !== sx || scrollY !== sy)) window.scrollTo({ left: sx, top: sy, behavior: 'instant' }); }
  window.addEventListener('touchmove', block, { passive: false });
  window.addEventListener('wheel', block, { passive: false });
  window.addEventListener('scroll', keep);
  function hide() { clearTimeout(timer); if (view) { view.remove(); view = null; document.documentElement.classList.remove('bk-dragging'); } }
  function show() {
    if (!view) {
      view = document.createElement('div'); view.id = 'bk-drop';
      view.innerHTML = '<div>' + ICON + '<span>Loslassen, um als Heft zu speichern</span></div>';
      sx = scrollX; sy = scrollY; document.documentElement.classList.add('bk-dragging');
      document.body.appendChild(view);
    }
    clearTimeout(timer); timer = setTimeout(hide, 600); /* dragover kommt laufend, solange die Datei über der Seite ist */
  }
  function over(e) {
    if (!loggedIn() || !hasFiles(e.dataTransfer)) return;
    var ok = fits(e.dataTransfer);
    if (!ok && e.defaultPrevented) return; /* andere Ablagefläche zuständig */
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; /* auch falsche Typen annehmen, damit die Meldung kommen kann */
    if (ok) show(); else hide();
  }
  window.addEventListener('dragenter', over);
  window.addEventListener('dragover', over);
  window.addEventListener('dragleave', function (e) { if (!e.relatedTarget && (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= innerWidth || e.clientY >= innerHeight)) hide(); });
  window.addEventListener('dragend', hide);
  window.addEventListener('drop', function (e) {
    var shown = !!view; hide();
    if (!loggedIn() || !hasFiles(e.dataTransfer)) return;
    if (!shown && e.defaultPrevented && !fits(e.dataTransfer)) return;
    e.preventDefault();
    var list = Array.prototype.slice.call(e.dataTransfer.files || []);
    var f = list.filter(function (x) { return /\.json$/i.test(x.name); })[0] || list[0];
    if (!f) return;
    if (f.size > 40 * 1024 * 1024) { open(null); return; }
    var fr = new FileReader();
    fr.onload = function () { open(check(fr.result)); };
    fr.onerror = function () { open(null); };
    fr.readAsText(f);
  });

  function obj(x) { return !!x && typeof x === 'object' && !Array.isArray(x); }
  function check(text) {
    try {
      var j = JSON.parse(text), d = j.booklet;
      if (j.format !== 'raetselheft' || !obj(d) || !Array.isArray(d.items)) return null;
      if (d.name != null && typeof d.name !== 'string') return null;
      if (d.opts != null && !obj(d.opts)) return null;
      if (d.extras != null && !(Array.isArray(d.extras) && d.extras.every(obj))) return null;
      if (!d.items.every(function (it) { return obj(it) && Object.prototype.hasOwnProperty.call(TYPE_LABEL, it.type) && obj(it.data); })) return null;
      return d;
    } catch (e) { return null; }
  }

  function close() { if (card) { card.remove(); card = null; document.removeEventListener('keydown', esc); } }
  function esc(e) { if (e.key === 'Escape') close(); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
  function dialog(title, lines, buttons) {
    close();
    card = el('div', 'modal-backdrop bk-drop-card'); card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-labelledby', 'bk-drop-title'); card.dataset.open = 'true';
    var c = el('div', 'modal-card'); c.style.maxWidth = '440px';
    var h = el('div', 'modal-header'), t = el('h2', '', title); t.id = 'bk-drop-title'; t.style.margin = '0'; t.style.fontSize = '1.2rem'; h.appendChild(t); c.appendChild(h);
    lines.forEach(function (l) { c.appendChild(el('p', '', l)); });
    var first;
    buttons.forEach(function (x) {
      var b = el('button', 'btn ' + (x[1] || ''), x[0]); b.type = 'button';
      b.onclick = function () { close(); if (x[2]) x[2](); };
      c.appendChild(b); first = first || b;
    });
    card.appendChild(c); card.onclick = function (e) { if (e.target === card) close(); };
    document.body.appendChild(card); document.addEventListener('keydown', esc); first.focus();
  }
  function save(d, id) {
    try { BK.importData(d, id); } catch (e) { bkStatus('Die Datei konnte nicht gelesen werden: ' + e.message, 'error'); }
  }
  function byName(name) { return bkIdx.list.filter(function (x) { return String(x.name).trim() === name.trim(); })[0]; }
  function confirmSave(d) {
    var name = d.name || 'Importiertes Heft', old = byName(name);
    if (!old) { save(d); return; }
    var n = 2; while (byName(name + ' ' + n)) n++;
    var next = name + ' ' + n;
    dialog('Heft existiert bereits', ['Es gibt schon ein Heft mit dem Namen „' + name + '“.'], [
      ['Ersetzen', 'bk-red', function () { save(d, old.id); }],
      ['Als „' + next + '“ speichern', 'btn-primary', function () { d.name = next; save(d); }],
      ['Abbrechen']
    ]);
  }
  function open(d) {
    if (!d) { dialog('Datei nicht erkannt', ['Das ist keine Rätselheft-Datei.'], [['OK', 'btn-primary']]); return; }
    var n = d.items.length, lines = ['Heftname: ' + (d.name || 'Importiertes Heft'), 'Rätsel: ' + n];
    if (n > BK_MAX) lines.push('Ein Heft fasst höchstens ' + BK_MAX + ' Rätsel. Nur die ersten ' + BK_MAX + ' werden gespeichert.');
    dialog('Heft speichern', lines, [['Als Heft speichern', 'btn-primary', function () { confirmSave(d); }], ['Abbrechen']]);
  }
})();
