/* ======================================================================
   Rätselheft: Bedienoberfläche
   Liste, Einstellungen, Rätsel hinzufügen, Titelseite bearbeiten, Export-Knöpfe (Objekt BK).
   ====================================================================== */
'use strict';

var thumbTimer = null;
var bkOpen = {};
function bkPillSync() {
  var t = document.querySelector('#bk-name-btn .bk-pn-t'), c = document.querySelector('#bk-name-btn .bk-pn-c'); if (!t || !c) return;
  t.textContent = bk.name; c.textContent = displayItems().length + ' Rätsel';
}
function bkCountOf(id) { try { var d = JSON.parse(localStorage.getItem(BK_PRE + id) || 'null'); return d && d.items ? d.items.length : 0; } catch (e) { return 0; } }
window.bkPickBuild = function () {
  var el = $('bk-pick-list'); if (!el) return;
  var ck = '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var pl = '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  el.innerHTML = bkIdx.list.map(function (x) {
    var cur = x.id === bk.id, n = cur ? displayItems().length : bkCountOf(x.id);
    return '<button type="button" class="bk-mi' + (cur ? ' bk-cur' : '') + '"' + (cur ? ' aria-current="true"' : '') + ' onclick="BK.switchBooklet(\'' + x.id + '\')"><span class="bk-mt"><b>' + esc(x.name) + '</b><small>' + n + ' Rätsel</small></span>' + (cur ? ck : '') + '</button>';
  }).join('') + '<button type="button" class="bk-mi" onclick="BK.newBooklet()">' + pl + '<span class="bk-mt"><b>Neues Heft</b></span></button>';
};
var bkKeepList = false; /* true: Liste nicht neu zeichnen, damit die Wähler gleiten statt zu springen */
function bkSetPressed(id, label, v) {
  var row = document.querySelector('#bk-list .bk-item[data-id="' + id + '"]'); if (!row) return false;
  var g = row.querySelector('.segmented[aria-label="' + label + '"]'); if (!g) return false;
  Array.prototype.forEach.call(g.querySelectorAll('.seg-btn'), function (b, k) { b.setAttribute('aria-pressed', String(String(v) === (b.getAttribute('data-v'))) ); });
  return true;
}
var TICON = {"sudoku": "<svg class=\"icon-svg\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"3\"/><path d=\"M9 3v18M15 3v18M3 9h18M3 15h18\"/><circle cx=\"6\" cy=\"6\" r=\"1\" fill=\"currentColor\" stroke=\"none\"/><circle cx=\"12\" cy=\"12\" r=\"1\" fill=\"currentColor\" stroke=\"none\"/><circle cx=\"18\" cy=\"18\" r=\"1\" fill=\"currentColor\" stroke=\"none\"/></svg>", "binoxxo": "<svg class=\"icon-svg\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 4l6 6M10 4l-6 6\"/><circle cx=\"17\" cy=\"7\" r=\"3.2\"/><circle cx=\"7\" cy=\"17\" r=\"3.2\"/><path d=\"M14 14l6 6M20 14l-6 6\"/></svg>", "ws": "<svg class=\"icon-svg\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M21 21l-4.35-4.35M8.3 14l2.7-6.5 2.7 6.5M9.2 12h3.6\"/></svg>", "maze": "<svg class=\"icon-svg\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M8 21v-6h5v-4H8V7h8v8\"/></svg>", "hitori": "<svg class=\"icon-svg\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"3\"/><path d=\"M3 12h18M12 3v18\"/><rect x=\"3\" y=\"3\" width=\"9\" height=\"9\" rx=\"2\" fill=\"currentColor\" stroke=\"none\"/><rect x=\"12\" y=\"12\" width=\"9\" height=\"9\" rx=\"2\" fill=\"currentColor\" stroke=\"none\"/></svg>", "mauer": "<svg class=\"icon-svg\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M9 3.5h6v5H9zM6 8.5h6v5H6zM12 8.5h6v5h-6zM3 13.5h6v5H3zM9 13.5h6v5H9zM15 13.5h6v5h-6z\"/></svg>", "magic": "<svg class=\"icon-svg\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"3\"/><g fill=\"currentColor\" stroke=\"none\"><circle cx=\"7.5\" cy=\"7.5\" r=\"1.4\"/><circle cx=\"12\" cy=\"7.5\" r=\"1.4\"/><circle cx=\"16.5\" cy=\"7.5\" r=\"1.4\"/><circle cx=\"7.5\" cy=\"12\" r=\"1.4\"/><circle cx=\"12\" cy=\"12\" r=\"1.4\"/><circle cx=\"16.5\" cy=\"12\" r=\"1.4\"/><circle cx=\"7.5\" cy=\"16.5\" r=\"1.4\"/><circle cx=\"12\" cy=\"16.5\" r=\"1.4\"/><circle cx=\"16.5\" cy=\"16.5\" r=\"1.4\"/></g></svg>"};
var ACCENTS = ['#2f6fed', '#e8590c', '#2b9348', '#8a3ffc', '#d6336c', '#3c5a6e'];
function refreshUI(keepTexts) {
  // Nach Klick auf Knöpfe in der Zusatzseiten-Liste (X, hoch, runter) Fokus lösen, sonst wird die Liste nicht neu gezeichnet
  var ae0 = document.activeElement; if (!keepTexts && ae0 && ae0.tagName === 'BUTTON' && ae0.blur) ae0.blur();
  var items = displayItems(), el = $('bk-list'), o = bk.opts;
  $('bk-count').textContent = String(items.length);
  if (!items.length) el.innerHTML = '<div class="bk-empty">Noch keine Rätsel. Tippe oben auf „Rätsel hinzufügen“ – das Heft entsteht automatisch.</div>';
  else if (!(bkKeepList && el.querySelectorAll('.bk-item').length === items.length)) el.innerHTML = items.map(function (it, i) {
    var perSeg = segHtml('Rätsel pro Seite', [['auto', 'Auto (' + autoPer(it) + ')'], [1, '1'], [2, '2'], [4, '4']], it.perPage || 'auto', function (v) { return "BK.setPer('" + it.id + "','" + v + "')"; });
    var dSeg = segHtml('Schwierigkeit', DIFFS.map(function (d, k) { return [k, d]; }), it.diff, function (v) { return "BK.setDiff('" + it.id + "'," + v + ')'; });
    var open = bkOpen[it.id] ? ' open' : '';
    return '<div class="bk-item t-' + it.type + open + '" data-id="' + it.id + '"><span class="no">' + (i + 1) + '</span>' +
      '<button type="button" class="bk-ihead" aria-expanded="' + (!!bkOpen[it.id]) + '" onclick="BK.toggleItem(\'' + it.id + '\',this)"><span class="bk-ico">' + (TICON[it.type] || '') + '</span><span class="bk-in"><b>' + esc(it.name) + '</b></span>' + (hasDiff(it.type) ? '<span class="bk-dp d' + it.diff + '">' + DIFFS[it.diff] + '</span>' : '') + '<svg class="bk-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>' +
      '<div class="bk-edit"><div class="field-group"><label class="field-label">Name</label><input class="input-control" type="text" maxlength="50" value="' + esc(it.name) + '" onchange="BK.rename(\'' + it.id + '\',this.value)" aria-label="Name"></div>' +
      (hasDiff(it.type) ? '<div class="field-group"><span class="field-label">Schwierigkeit</span>' + dSeg + '</div>' : '') + '<div class="field-group"><span class="field-label">Rätsel pro Seite</span>' + perSeg + '</div>' +
      '<div class="bk-acts"><button type="button" class="btn btn-sm" ' + (i === 0 ? 'disabled' : '') + ' onclick="BK.move(\'' + it.id + '\',-1)">' + IC_UP + ' Nach oben</button><button type="button" class="btn btn-sm" ' + (i === items.length - 1 ? 'disabled' : '') + ' onclick="BK.move(\'' + it.id + '\',1)">' + IC_DN + ' Nach unten</button><span class="bk-sp"></span><button type="button" class="btn btn-sm bk-del" onclick="BK.remove(\'' + it.id + '\')">' + IC_X + ' Entfernen</button></div></div></div>';
  }).join('');
  var sel = $('bk-sel'); if (sel) { sel.innerHTML = bkIdx.list.map(function (x) { return '<option value="' + x.id + '"' + (x.id === bk.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join(''); }
  var nm = $('bk-name'); if (nm && document.activeElement !== nm) nm.value = bk.name;
  bkPillSync();
  $('bk-ex-count').textContent = String(bk.extras.length);
  var exl = $('bk-ex-list');
  if (exl && !(keepTexts && exl.contains(document.activeElement)) && !exl.contains(document.activeElement)) exl.innerHTML = bk.extras.length ? bk.extras.map(function (e, i) {
    var lab = { text: 'Textseite', image: 'Bildseite', notes: 'Notizseite', record: 'Rekordblatt' }[e.kind], body = '';
    body += '<div class="field-group"><label class="field-label">Überschrift</label><input class="input-control" type="text" maxlength="60" value="' + esc(e.title) + '" oninput="BK.setExtra(\'' + e.id + '\',\'title\',this.value)"></div>';
    if (e.kind === 'text') body += '<textarea class="textarea-control" rows="5" aria-label="Text" oninput="BK.setExtra(\'' + e.id + '\',\'text\',this.value)">' + esc(e.text) + '</textarea>';
    if (e.kind === 'image') body += '<input class="input-control" type="file" accept="image/*" aria-label="Bild wählen" onchange="BK.onExtraImage(\'' + e.id + '\',this)">' + (e.image ? '<span class="label">Bild gesetzt</span>' : '<span class="label">Noch kein Bild gewählt</span>');
    if (e.kind === 'notes') body += '<div class="field-group"><span class="field-label">Seitenstil</span>' + segHtml('Seitenstil', [['lines', 'Linien'], ['grid', 'Kariert'], ['dots', 'Punkte'], ['blank', 'Leer']], e.style, function (v) { return "BK.setExtra('" + e.id + "','style','" + v + "',true)"; }) + '</div>';
    if (e.kind === 'record') body += '<span class="label">Tabelle mit allen Rätseln zum Eintragen von Datum und Zeit.</span>';
    return '<div class="bk-xcard"><div class="bk-xhead"><strong>' + lab + '</strong><span class="bk-xacts"><button type="button" class="btn btn-sm" ' + (i === 0 ? 'disabled' : '') + ' onclick="BK.moveExtra(\'' + e.id + '\',-1)" aria-label="Nach oben">' + IC_UP + '</button><button type="button" class="btn btn-sm" ' + (i === bk.extras.length - 1 ? 'disabled' : '') + ' onclick="BK.moveExtra(\'' + e.id + '\',1)" aria-label="Nach unten">' + IC_DN + '</button><button type="button" class="btn btn-sm" onclick="BK.removeExtra(\'' + e.id + '\')" aria-label="Entfernen">' + IC_X + '</button></span></div>' + body +
      '<div class="field-group"><span class="field-label">Position</span>' + segHtml('Position', [['front', 'Vor den Rätseln'], ['end', 'Nach den Rätseln']], e.pos, function (v) { return "BK.setExtra('" + e.id + "','pos','" + v + "',true)"; }) + '</div></div>';
  }).join('') : '<div class="bk-empty">Noch keine Zusatzseiten.</div>';
  var sv = function (id, v, chk) { var e = $(id); if (!e || document.activeElement === e) return; if (chk) e.checked = !!v; else e.value = v; };
  sv('bk-title', o.title); sv('bk-subtitle', o.subtitle); sv('bk-owner', o.owner);
  [['bk-o-cover', 'cover'], ['bk-o-csud', 'coverSudoku'], ['bk-o-cimg', 'coverUseImage'], ['bk-o-rules', 'rules'], ['bk-o-toc', 'toc'], ['bk-o-pn', 'pageNumbers'], ['bk-o-pad', 'pad'], ['bk-o-sol', 'solutions']].forEach(function (p) { sv(p[0], o[p[1]], true); });
  sv('bk-o-pnpos', o.pageNumPos); sv('bk-o-cimgmode', o.coverImgMode); var ig = $('bk-img-grp'); if (ig) ig.classList.toggle('hidden', !bk.coverImage); sv('bk-o-format', o.format); var fh = $('bk-format-hint'); if (fh) fh.classList.toggle('hidden', o.format !== 'a5'); sv('bk-o-notes', o.notes); sv('bk-o-solper', o.solPer); sv('bk-o-solprint', o.solMode === 'print', true); var spg = $('bk-solper-grp'); if (spg) spg.classList.toggle('hidden', o.solMode !== 'print' || !o.solutions); var smg = $('bk-solmode-grp'); if (smg) smg.classList.toggle('hidden', !o.solutions);
  $('bk-accent').innerHTML = ACCENTS.map(function (c) { return '<button type="button" class="bk-swatch" style="background:' + c + '" aria-label="Akzentfarbe ' + (['Blau', 'Orange', 'Grün', 'Violett', 'Pink', 'Graublau'][ACCENTS.indexOf(c)] || c) + '" aria-pressed="' + (o.accent === c) + '" onclick="BK.setAccent(\'' + c + '\')"></button>'; }).join('');
  if (!keepTexts) {
    var types = TYPE_ORDER.filter(function (t) { return items.some(function (i) { return i.type === t; }); });
    var box = $('bk-rules-ui');
    if (box && !box.contains(document.activeElement)) box.innerHTML = types.map(function (t) {
      return '<div class="bk-rule"><label class="check-item"><input type="checkbox" ' + (!o.rulesOff[t] ? 'checked' : '') + ' onchange="BK.toggleRule(\'' + t + '\',this.checked)"><span>' + TYPE_LABEL[t] + '</span></label><textarea class="textarea-control" rows="5" oninput="BK.setRules(\'' + t + '\',this.value)" aria-label="Spielregeln ' + TYPE_LABEL[t] + '">' + esc(rulesFor(t).join('\n')) + '</textarea><button type="button" class="btn btn-sm" onclick="BK.resetRules(\'' + t + '\')">Standardtext wiederherstellen</button></div>';
    }).join('') || '<div class="bk-empty">Füge Rätsel hinzu, dann kannst du deren Anleitungen bearbeiten.</div>';
  }
  clearTimeout(thumbTimer); thumbTimer = setTimeout(renderThumbs, 150);
  bkSave();
}
var lastSvgs = [];
function renderThumbs() {
  var box = $('bk-thumbs');
  if (!bk.items.length) { box.innerHTML = ''; $('bk-pages').textContent = '0 Seiten'; lastSvgs = []; try { lastSvgs = renderAll().svgs.slice(0, 1); } catch (e) { lastSvgs = []; } return; }
  var r = renderAll(), a5 = bk.opts.format === 'a5'; lastSvgs = r.svgs;
  $('bk-pages').textContent = r.pages.length + ' Seiten' + (a5 ? ' · A5 (148 × 210 mm) · ' + r.pages.length / 4 + ' A4-Blätter' : ' · A4');
  var h = '', N = r.svgs.length;
  if (!a5) h = r.svgs.map(function (s, i) { return '<div class="bk-thumb" onclick="BK.zoom(' + i + ')">' + s + '<span>' + (i + 1) + '</span></div>'; }).join('');
  else {
    var groups = [[0]]; for (var i = 1; i < N; i += 2) groups.push(i + 1 < N ? [i, i + 1] : [i]);
    h = groups.map(function (g) {
      var cells = g.length === 2 ? g : (g[0] === 0 ? [-1, 0] : [g[0], -1]);
      return '<div class="bk-thumb bk-spread" onclick="BK.zoom(' + g.join(',') + ')">' + cells.map(function (k) { return k < 0 ? '<div class="pgv empty"></div>' : '<div class="pgv">' + r.svgs[k] + '</div>'; }).join('') + '<span>' + g.map(function (k) { return k + 1; }).join(' | ') + '</span></div>';
    }).join('');
  }
  box.innerHTML = h;
}
/* Meldungen: direkt über oder unter dem auslösenden Element, verschwinden nach 10 Sekunden */
var bkAnchor = null, bkAnchorRect = null, bkMsgEl = null, bkMsgTimer = null, bkMsgFor = null;
function bkRememberAnchor(e) {
  var t = e.target && e.target.closest ? e.target.closest('button, select, input, label, .bk-item, .bk-thumb') : null;
  if (!t) return; bkAnchor = t; var r = t.getBoundingClientRect(); bkAnchorRect = { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width };
}
document.addEventListener('click', bkRememberAnchor, true);
document.addEventListener('change', bkRememberAnchor, true);
function bkMsgPlace() {
  if (!bkMsgEl) return;
  var r = bkAnchor && bkAnchor.isConnected ? bkAnchor.getBoundingClientRect() : bkAnchorRect;
  var w = Math.min(440, window.innerWidth - 24); bkMsgEl.style.width = w + 'px';
  if (!r) { bkMsgEl.style.left = '12px'; bkMsgEl.style.top = '80px'; return; }
  var h = bkMsgEl.offsetHeight, bottomLimit = window.innerHeight - 96, left = r.left + r.width / 2 - w / 2;
  left = Math.max(12, Math.min(window.innerWidth - w - 12, left));
  var top = r.bottom + 8; if (top + h > bottomLimit) top = r.top - h - 8;
  top = Math.max(8, Math.min(top, bottomLimit - h));
  bkMsgEl.style.left = left + 'px'; bkMsgEl.style.top = top + 'px';
}
function bkMsgHide() { clearTimeout(bkMsgTimer); if (bkMsgEl) { bkMsgEl.remove(); bkMsgEl = null; } window.removeEventListener('scroll', bkMsgPlace, true); window.removeEventListener('resize', bkMsgPlace); }
/* Glas-Wähler wie in der unteren Leiste (statt Auswahlliste); opts = [[Wert, Text], …] */
function segHtml(label, opts, cur, fn) {
  return '<div class="segmented bk-seg-full" role="group" aria-label="' + label + '">' + opts.map(function (o) { return '<button type="button" class="seg-btn" data-v="' + o[0] + '" aria-pressed="' + (String(o[0]) === String(cur)) + '" onclick="if(document.activeElement)document.activeElement.blur();' + fn(o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>';
}
function bkStatus(msg, kind) { rsTopToast(msg, kind || 'info'); } /* Hinweis oben, wegwischbar (common.js) */

window.BK = {
  toggleItem: function (id, btn) { bkOpen[id] = !bkOpen[id]; var row = btn.parentNode; row.classList.toggle('open', !!bkOpen[id]); btn.setAttribute('aria-expanded', bkOpen[id] ? 'true' : 'false'); },
  closeAdd: function () { var sec = $('bk-add-sec'); if (sec) { sec.classList.add('hidden'); document.body.classList.remove('bk-noscroll'); var t = $('bk-add-toggle'); if (t) { t.setAttribute('aria-expanded', 'false'); t.focus(); } } },
  pick: function (selId, v) { var s = $(selId); if (!s) return; s.value = v; s.dispatchEvent(new Event('change')); },
  switchBooklet: function (id) {
    if (id === bk.id) return; bkSave();
    try { var d = JSON.parse(localStorage.getItem(BK_PRE + id) || 'null'); if (d) { setBk(d); bkIdx.current = id; idxSave(); } } catch (e) {}
    refreshUI(); bkStatus('Heft „' + bk.name + '“ geöffnet.', 'info');
  },
  newBooklet: function () { bkSave(); var f = freshBk('Heft ' + (bkIdx.list.length + 1)); setBk(f); bkSave(); refreshUI(); bkStatus('Neues Heft angelegt.', 'success'); },
  duplicateBooklet: function () { bkSave(); var c = JSON.parse(JSON.stringify(bk)); c.id = newId(); c.name = bk.name + ' (Kopie)'; setBk(c); bkSave(); refreshUI(); bkStatus('Heft dupliziert.', 'success'); },
  renameBooklet: function (v) { bk.name = v || 'Heft'; var e = bkIdx.list.filter(function (x) { return x.id === bk.id; })[0]; if (e) e.name = bk.name; var o = $('bk-sel').querySelector('option[value="' + bk.id + '"]'); if (o) o.textContent = bk.name; bkSave(); bkPillSync(); var nm = $('bk-name'); if (nm && document.activeElement !== nm) nm.value = bk.name; },
  renameDialog: function () {
    var old = document.getElementById('rs-confirm'); if (old) old.remove();
    var prev = document.activeElement, m = document.createElement('div');
    m.id = 'rs-confirm'; m.className = 'modal-backdrop rs-confirm'; m.setAttribute('data-open', 'true'); m.setAttribute('data-rs-confirm', '1'); m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    m.innerHTML = '<div class="modal-card"><h2 class="section-title">Heft umbenennen</h2><input class="input-control" type="text" maxlength="40" aria-label="Name des Hefts"><div class="rs-confirm-actions"><button type="button" class="btn" data-a="no">Abbrechen</button><button type="button" class="btn btn-primary" data-a="ok">Speichern</button></div></div>';
    var inp = m.querySelector('input'); inp.value = bk.name;
    function end(save) { document.removeEventListener('keydown', key, true); m.remove(); if (save) BK.renameBooklet(inp.value.trim()); if (prev && prev.focus) { try { prev.focus(); } catch (e) {} } }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); } else if (e.key === 'Enter' && document.activeElement === inp) { e.preventDefault(); end(true); } }
    m.addEventListener('click', function (e) { var a = e.target.getAttribute && e.target.getAttribute('data-a'); if (a === 'ok') end(true); else if (a === 'no' || e.target === m) end(false); });
    document.addEventListener('keydown', key, true); document.body.appendChild(m); inp.focus(); inp.select();
  },
  deleteBooklet: function () {
    var del = function () {
      try { localStorage.removeItem(BK_PRE + bk.id); } catch (e) {}
      bkIdx.list = bkIdx.list.filter(function (x) { return x.id !== bk.id; });
      var next = bkIdx.list[0], d = null;
      if (next) { try { d = JSON.parse(localStorage.getItem(BK_PRE + next.id) || 'null'); } catch (e) {} }
      if (d) setBk(d); else { setBk(freshBk('Mein Heft')); }
      bkSave(); refreshUI(); bkStatus('Heft gelöscht.', 'success');
    };
    rsConfirm('Das Heft „' + bk.name + '“ wird samt allen Rätseln endgültig gelöscht.', { title: 'Heft löschen?', ok: 'Löschen', danger: true }).then(function (v) { if (v) del(); });
  },
  exportBooklet: function () {
    bkSave(); var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ format: 'raetselheft', version: 2, booklet: bk })], { type: 'application/json' })); setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
    a.download = (bk.name || 'heft').replace(/[^\wäöüÄÖÜß-]+/g, '_') + '.raetselheft.json'; document.body.appendChild(a); a.click(); a.remove(); bkStatus('Heft als Datei gespeichert.', 'success');
  },
  /* gemeinsame Übernahme für „Aus Datei laden“ und Ziehen und Loslassen */
  importData: function (d, id) {
    bkSave(); var cut = d.items.length > BK_MAX; if (cut) d.items = d.items.slice(0, BK_MAX); d.id = id || newId(); d.name = (d.name || 'Importiertes Heft'); setBk(d); bkSave(); refreshUI(); bkStatus('Heft „' + bk.name + '“ geladen.' + (cut ? ' Es hatte mehr als ' + BK_MAX + ' Rätsel, nur die ersten ' + BK_MAX + ' wurden übernommen.' : ''), cut ? 'warning' : 'success');
  },
  importBooklet: function (inp) {
    var f = inp.files && inp.files[0]; if (!f) return; var fr = new FileReader();
    fr.onload = function () {
      try {
        var j = JSON.parse(fr.result), d = j.booklet || j; if (!Array.isArray(d.items)) throw new Error('Keine Heft-Datei');
        BK.importData(d);
      } catch (e) { bkStatus('Die Datei konnte nicht gelesen werden: ' + e.message, 'error'); }
      inp.value = '';
    };
    fr.readAsText(f);
  },
  addExtra: function (kind) {
    var t = { text: 'Vorwort', image: 'Bildseite', notes: 'Notizen', record: 'Rekordblatt' }[kind];
    bk.extras.push({ id: newId(), kind: kind, title: t, text: kind === 'text' ? 'Schreibe hier deinen Text. Leere Zeilen trennen Absätze.' : '', image: null, style: 'lines', pos: kind === 'text' ? 'front' : 'end' });
    refreshUI(); bkStatus(({ text: 'Textseite', image: 'Bildseite', notes: 'Notizseite', record: 'Rekordblatt' })[kind] + ' wurde ins Heft eingefügt.', 'success');
  },
  removeExtra: function (id) { bk.extras = bk.extras.filter(function (e) { return e.id !== id; }); refreshUI(); },
  moveExtra: function (id, dir) { var i = bk.extras.findIndex(function (e) { return e.id === id; }), j = i + dir; if (i < 0 || j < 0 || j >= bk.extras.length) return; var t = bk.extras[i]; bk.extras[i] = bk.extras[j]; bk.extras[j] = t; refreshUI(); },
  setExtra: function (id, key, val, rebuild) {
    var e = bk.extras.filter(function (x) { return x.id === id; })[0]; if (!e) return; e[key] = val;
    if (rebuild) { refreshUI(); return; }
    clearTimeout(thumbTimer); thumbTimer = setTimeout(function () { renderThumbs(); bkSave(); }, 300);
  },
  onExtraImage: function (id, inp) {
    var f = inp.files && inp.files[0]; if (!f) return;
    readImage(f, 1600, function (data) { BK.setExtra(id, 'image', data, true); });
  },
  init: function () { bkLoad(); BK.onGenType(); refreshUI(); },
  onGenType: function () {
    var t = $('bk-gen-type').value, sel = $('bk-gen-size'); var opw = $('bk-gen-op-wrap'); if (opw) opw.classList.toggle('hidden', t !== 'mauer');
    if (t === 'ws') { sel.disabled = false; sel.innerHTML = [10, 12, 14, 16, 20, 24, 30].map(function (s) { return '<option value="' + s + '"' + (s === 16 ? ' selected' : '') + '>' + s + '×' + s + '</option>'; }).join(''); } else {
      sel.disabled = false; var def = { sudoku: 9, binoxxo: 8, maze: 15, hitori: 8, magic: 4, mauer: 4 }[t];
      sel.innerHTML = BK_SIZES[t].map(function (s) { return '<option value="' + s + '"' + (s === def ? ' selected' : '') + '>' + (t === 'mauer' ? s + ' Zeilen' : s + '×' + s) + '</option>'; }).join('');
    }
    $('bk-gen-diff').disabled = (t === 'maze' || t === 'ws'); var gdw = $('bk-gen-diff').closest('.field-group'); if (gdw) gdw.classList.toggle('hidden', t === 'maze' || t === 'ws');
    $('bk-gen-note').textContent = t === 'mauer' ? 'Bei „Mal“ sind höchstens 4, bei „Geteilt“ höchstens 5 Zeilen möglich.' : '';
    var gb1 = $('bk-gen-btn'), gb3 = $('bk-ws-btns'); if (gb1) gb1.classList.toggle('hidden', t === 'ws'); if (gb3) gb3.classList.toggle('hidden', t !== 'ws');
    var wb = $('bk-ws-box'); if (wb) { wb.classList.toggle('hidden', t !== 'ws'); if (t === 'ws' && !$('bk-ws-words').value) BK.wsFromTab(); }
  },
  generateAdd: function () {
    var t = $('bk-gen-type').value, cnt = Math.max(1, Math.min(20, +$('bk-gen-count').value || 1)), size = +$('bk-gen-size').value, diff = +$('bk-gen-diff').value, btn = $('bk-gen-btn');
    var gbs = document.querySelectorAll('#bk-add-sec .bk-gb'); function gbOff(v) { for (var q = 0; q < gbs.length; q++) gbs[q].disabled = v; }
    if (!bkFree()) { bkStatus('Ein Rätselheft kann höchstens ' + BK_MAX + ' Rätsel enthalten.', 'warning'); return; }
    if (cnt > bkFree()) { cnt = bkFree(); bkStatus('Es passen nur noch ' + cnt + (cnt === 1 ? ' Rätsel' : ' Rätsel') + ' ins Heft (höchstens ' + BK_MAX + ').', 'info'); }
    gbOff(true); bkStatus('Rätsel werden erzeugt …', 'info');
    setTimeout(function () {
      var added = 0, failed = false;
      try {
        for (var i = 0; i < cnt; i++) {
          if (t === 'sudoku') {
            var sg = window.computeSubgrid(size), d = window.createSudokuPuzzleData(size, sg.subR, sg.subC, DIFF_KEYS[diff]);
            addItem('sudoku', { n: size, subR: sg.subR, subC: sg.subC, solution: d.solution, givens: d.givens }, diff); added++;
          } else if (t === 'binoxxo') {
            var b = bxCreate(size, diff); if (b) { addItem('binoxxo', b, diff); added++; }
          } else if (t === 'maze') { var mm = mazeCreate(size); addItem('maze', mm, mazeDiff(size, mm.h)); added++; }
          else if (NXT[t]) { var nd = NXT[t].create(size, diff, $('bk-gen-op') ? $('bk-gen-op').value : 'plus'); if (nd) { addItem(t, nd, diff); added++; } }
          else { var w = wsGenerate(size); if (w) { addItem('ws', w, wsDiff(w), ($('bk-ws-name').value || '').trim() || undefined); added++; } }
        }
      } catch (e) { failed = true; bkStatus('Fehler beim Erzeugen: ' + e.message + (added ? ' (' + added + ' Rätsel wurden vorher hinzugefügt.)' : ''), 'error'); }
      gbOff(false);
      if (added && !failed) bkStatus(added === cnt ? added + (added === 1 ? ' Rätsel hinzugefügt.' : ' Rätsel hinzugefügt.') : added + ' von ' + cnt + ' Rätseln hinzugefügt (die anderen konnten nicht erzeugt werden, bitte nochmal versuchen).', added === cnt ? 'success' : 'warning');
      else if (!added && !failed) bkStatus('Das Rätsel konnte nicht erzeugt werden. Bitte nochmal versuchen oder eine andere Größe wählen.', 'warning');
      refreshUI();
    }, 30);
  },
  aiWords: function (btn) {
    var n = parseInt($('bk-ai-count').value, 10), t = ($('bk-ai-theme').value || '').trim();
    if (!(n >= 1 && n <= 30)) { bkStatus('Bitte eine Anzahl von 1 bis 30 eingeben.', 'error'); return Promise.resolve(false); }
    if (t.length < 1 || t.length > 30) { bkStatus('Das Thema braucht 1 bis 30 Buchstaben.', 'error'); return Promise.resolve(false); }
    if (!window.RSAUTH || !RSAUTH.invoke) { bkStatus('Bitte melde dich an, um die KI zu nutzen.', 'error'); return Promise.resolve(false); }
    var old = btn.textContent, gbs = document.querySelectorAll('#bk-add-sec .bk-gb'), ok = false;
    for (var q = 0; q < gbs.length; q++) gbs[q].disabled = true; btn.textContent = 'Wörter werden erzeugt …';
    return RSAUTH.invoke('suchsel-woerter', { anzahl: n, thema: t }).then(function (r) {
      var d = r && r.data;
      if (!d || !d.ok) { bkStatus((d && d.error) || 'Die Wörter konnten nicht erzeugt werden.', 'error'); return; }
      $('bk-ws-words').value = d.woerter.join('\n'); ok = true;
      bkStatus('Wörter eingetragen: ' + d.woerter.length + ' Wörter zum Thema „' + t + '“.', 'success');
    }).catch(function () { bkStatus('Die Wörter konnten nicht erzeugt werden. Bitte versuche es erneut.', 'error'); })
      .then(function () { for (var q = 0; q < gbs.length; q++) gbs[q].disabled = false; btn.textContent = old; return ok; });
  },
  aiAdd: function (btn) { return BK.aiWords(btn).then(function (ok) { if (ok) BK.generateAdd(); }); },
  wsFromTab: function () { var A = window.appState; $('bk-ws-words').value = (A && A.ws && A.ws.wordsRaw) || ''; },
  addCurrent: function (type) {
    var A = window.appState, ok = false;
    if (!bkFree()) { bkStatus('Ein Rätselheft kann höchstens ' + BK_MAX + ' Rätsel enthalten.', 'warning'); return null; }
    if (type === 'sudoku') { var s = A.sudoku; if (s.solution.length) { addItem('sudoku', { n: s.size, subR: s.subR, subC: s.subC, solution: s.solution.map(function (r) { return r.slice(); }), givens: s.givens.map(function (r) { return r.slice(); }) }, Math.max(0, DIFF_KEYS.indexOf(s.difficulty))); ok = true; } }
    else if (type === 'ws') { var w = wsSnapshot(); if (w) { addItem('ws', w, wsDiff(w)); ok = true; } }
    else if (type === 'binoxxo') { var b = BX.current(); if (b) { addItem('binoxxo', { n: b.n, solution: b.solution, givens: b.givens }, b.diff); ok = true; } }
    else if (type === 'maze') { var m = MZ.current(); if (m) { addItem('maze', m, mazeDiff(m.n, m.h)); ok = true; } }
    else if (NXT[type]) { var cx = NXT[type].current(); if (cx) { addItem(type, JSON.parse(JSON.stringify(cx.data)), cx.diff); ok = true; } }
    if (ok) { refreshUI(); toast('Dein Rätsel wurde zum Rätselheft hinzugefügt (' + bk.items.length + ' im Heft).'); }
    return ok;
  },
  rename: function (id, v) { var it = bk.items.filter(function (i) { return i.id === id; })[0]; if (it) { it.name = v.trim() || it.name; refreshUI(); } },
  setDiff: function (id, v) { var it = bk.items.filter(function (i) { return i.id === id; })[0]; if (it) { it.diff = +v; var ok = bkSetPressed(id, 'Schwierigkeit', v); if (ok) { var row = document.querySelector('#bk-list .bk-item[data-id="' + id + '"]'), dp = row && row.querySelector('.bk-dp'); if (dp) { dp.className = 'bk-dp d' + it.diff; dp.textContent = DIFFS[it.diff]; } var ab = row && row.querySelector('.segmented[aria-label="Rätsel pro Seite"] .seg-btn[data-v="auto"]'); if (ab) ab.textContent = 'Auto (' + autoPer(it) + ')'; } bkKeepList = ok; try { refreshUI(); } finally { bkKeepList = false; } } },
  setPer: function (id, v) { var it = bk.items.filter(function (i) { return i.id === id; })[0]; if (it) { it.perPage = v; var ok = bkSetPressed(id, 'Rätsel pro Seite', v); bkKeepList = ok; try { refreshUI(); } finally { bkKeepList = false; } } },
  remove: function (id) { bk.items = bk.items.filter(function (i) { return i.id !== id; }); refreshUI(); },
  move: function (id, dir) {
    if (bk.opts.sort !== 'manual') { bk.items = displayItems(); bk.opts.sort = 'manual'; }
    var i = bk.items.findIndex(function (x) { return x.id === id; }), j = i + dir;
    if (i < 0 || j < 0 || j >= bk.items.length) return;
    var t = bk.items[i]; bk.items[i] = bk.items[j]; bk.items[j] = t; refreshUI();
  },
  setOpt: function (k, v) {
    bk.opts[k] = v; clearTimeout(thumbTimer);
    thumbTimer = setTimeout(function () { renderThumbs(); bkSave(); }, 250);
    if (k === 'coverSudoku' || k === 'coverArt' || k === 'coverUseImage') setTimeout(function () { refreshUI(true); }, 0);
    if (k === 'toc' || k === 'rules' || k === 'solutions' || k === 'solMode' || k === 'format') setTimeout(function () { refreshUI(); }, 0);
  },
  onCoverFile: function (inp) {
    var f = inp.files && inp.files[0]; if (!f) return;
    var fr = new FileReader();
    fr.onload = function () {
      var img = new Image();
      img.onload = function () {
        var sc = Math.min(1, 1400 / Math.max(img.width, img.height)), cv = document.createElement('canvas');
        cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
        var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0, cv.width, cv.height);
        bk.coverImage = cv.toDataURL('image/jpeg', 0.85); bk.opts.coverUseImage = true; bk.opts.coverArt = true; bk.opts.cover = true;
        inp.value = ''; refreshUI(true);
      };
      img.onerror = function () { bkStatus('Das Bild konnte nicht gelesen werden.', 'error'); };
      img.src = fr.result;
    };
    fr.readAsDataURL(f);
  },
  removeCoverImage: function () { bk.coverImage = null; bk.opts.coverUseImage = false; refreshUI(true); },
  newCoverSudoku: function () { bk.cover = null; refreshUI(true); },
  setAccent: function (c) { bk.opts.accent = c; refreshUI(true); },
  toggleRule: function (t, on) { bk.opts.rulesOff[t] = !on; refreshUI(true); },
  setRules: function (t, v) { bk.opts.rulesText[t] = v; clearTimeout(thumbTimer); thumbTimer = setTimeout(function () { renderThumbs(); bkSave(); }, 300); },
  resetRules: function (t) { delete bk.opts.rulesText[t]; var b = $('bk-rules-ui'); if (b) b.innerHTML = ''; refreshUI(); },
  deleteAllBooklets: function () {
    var doIt = function () {
      try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(BK_PRE) === 0) localStorage.removeItem(k); }); } catch (e) {}
      bkIdx = { current: null, list: [] }; setBk(freshBk('Mein Heft')); bkSave(); refreshUI(); bkStatus('Alle Hefte wurden gelöscht.', 'success');
    };
    rsConfirm('Alle ' + bkIdx.list.length + ' Hefte werden mit allen Rätseln und Einstellungen unwiderruflich gelöscht. Danach gibt es ein neues leeres Heft.', { title: 'Alle Hefte löschen?', ok: 'Alle löschen', danger: true }).then(function (v) { if (v) doIt(); });
  },
  clearAll: function () {
    var doIt = function () { bk.items = []; bk.counters = {}; bk.cover = null; refreshUI(); bkStatus('Das Heft wurde geleert.', 'success'); };
    if (!bk.items.length) { bkStatus('Das Heft ist bereits leer.', 'info'); return; }
    rsConfirm('Alle ' + bk.items.length + ' Rätsel werden aus dem Heft entfernt. Titel und Einstellungen bleiben erhalten.', { title: 'Alle Rätsel entfernen?', ok: 'Entfernen', danger: true }).then(function (v) { if (v) doIt(); });
  },
  zoom: function () {
    var idx = [].slice.call(arguments), d = document.createElement('div'); d.className = 'bk-zoom';
    d.innerHTML = idx.length === 1 ? '<div>' + lastSvgs[idx[0]] + '</div>' : '<div class="sp">' + idx.map(function (k) { return '<div>' + lastSvgs[k] + '</div>'; }).join('') + '</div>';
    d.onclick = function () { d.remove(); }; document.body.appendChild(d);
  },
  editCover: function () {
    if (!bk.opts.cover) { bkStatus('Die Titelseite ist ausgeschaltet.', 'warning'); return; }
    var d = document.createElement('div'); d.className = 'bk-zoom'; d.style.cursor = 'default';
    d.innerHTML = '<div class="bk-dlg panel cvedit" style="max-width:860px;display:grid;grid-template-columns:minmax(0,1fr) 240px;gap:16px;align-items:start"><div id="cv-stage" style="touch-action:none;text-align:center"></div><div><h3 class="section-title" style="margin:0 0 8px">Cover <strong>bearbeiten</strong></h3><p class="muted-note">Elemente mit Maus oder Finger verschieben. Mit dem Haken blendest du sie ein oder aus.</p><div id="cv-list" style="display:flex;flex-direction:column;gap:6px;margin:8px 0"></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-sm" id="cv-reset">Zurücksetzen</button><button type="button" class="btn btn-primary btn-sm" id="cv-done">Fertig</button></div></div></div>';
    document.body.appendChild(d);
    var stage = d.querySelector('#cv-stage'), list = d.querySelector('#cv-list');
    function paint() {
      ensureCover(); ACC = bk.opts.accent || '#2f6fed'; PW = 'width="210mm" height="296mm"';
      var pages = buildPages(); stage.innerHTML = renderPage(pages[0], pages);
      var sv = stage.querySelector('svg'); sv.style.cssText = 'width:100%;height:auto;display:block;max-height:78vh';
      list.innerHTML = coverReg.map(function (e) { return '<label class="check-item"><input type="checkbox" data-n="' + e.name + '"' + (elState(e.name).hide ? '' : ' checked') + '><span>' + esc(e.label) + (e.nomove ? '' : '') + '</span></label>'; }).join('');
      Array.prototype.forEach.call(stage.querySelectorAll('[data-el]'), function (g) { var n = g.getAttribute('data-el'); if (!(coverReg.filter(function (e) { return e.name === n; })[0] || {}).nomove) g.style.cursor = 'move'; });
    }
    function commit() { refreshUI(true); }
    list.addEventListener('change', function (e) { var n = e.target.getAttribute('data-n'); if (!n) return; var st = bk.opts.coverEl[n] = bk.opts.coverEl[n] || {}; st.hide = !e.target.checked; paint(); commit(); });
    d.querySelector('#cv-reset').onclick = function () { bk.opts.coverEl = {}; paint(); commit(); };
    d.querySelector('#cv-done').onclick = function () { d.remove(); };
    d.addEventListener('click', function (e) { if (e.target === d) d.remove(); });
    var drag = null;
    stage.addEventListener('pointerdown', function (e) {
      var g = e.target.closest && e.target.closest('[data-el]'); if (!g) return;
      var n = g.getAttribute('data-el'), reg = coverReg.filter(function (x) { return x.name === n; })[0]; if (reg && reg.nomove) return;
      var st = bk.opts.coverEl[n] = bk.opts.coverEl[n] || {};
      drag = { g: g, n: n, sx: e.clientX, sy: e.clientY, ox: st.dx || 0, oy: st.dy || 0, k: 210 / stage.querySelector('svg').getBoundingClientRect().width, st: st };
      try { stage.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault();
    });
    stage.addEventListener('pointermove', function (e) {
      if (!drag) return;
      drag.st.dx = +(drag.ox + (e.clientX - drag.sx) * drag.k).toFixed(1); drag.st.dy = +(drag.oy + (e.clientY - drag.sy) * drag.k).toFixed(1);
      drag.g.setAttribute('transform', 'translate(' + drag.st.dx + ' ' + drag.st.dy + ')');
    });
    var end = function () { if (!drag) return; drag = null; commit(); };
    stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
    paint();
  },
  buildPdfBlob: async function (onProgress) {
    var a5 = bk.opts.format === 'a5', lsc = window.rsHeftBegin && window.rsHeftBegin(), svgs; try { svgs = renderAll(null, true).svgs; } finally { if (window.rsHeftEnd) window.rsHeftEnd(lsc); } var sheets = sheetsFor(svgs, a5), ctx = { gs: {}, imgs: [] }, pages = [];
    var MM = 72 / 25.4, wmm = a5 ? 297 : 210, hmm = a5 ? 210 : 297, k = a5 ? 148.5 / 210 : 1;
    for (var i = 0; i < sheets.length; i++) {
      if (onProgress) onProgress(i + 1, sheets.length);
      var stream = 'q\n' + f2(MM) + ' 0 0 ' + f2(-MM) + ' 0 ' + f2(hmm * MM) + ' cm\n', used = {};
      for (var q = 0; q < sheets[i].length; q++) {
        var res = PDFX.convert(sheets[i][q], ctx);
        stream += 'q\n' + (a5 ? '1 0 0 1 ' + f2(q * 148.5) + ' 0 cm\n' + f2(k) + ' 0 0 ' + f2(k) + ' 0 0 cm\n' : '') + res.stream + 'Q\n';
        Object.keys(res.imgs).forEach(function (n) { used[n] = 1; });
      }
      stream += 'Q\n'; pages.push({ stream: stream, used: used });
      await new Promise(function (r) { setTimeout(r, 0); });
    }
    function f2(n) { return (+n.toFixed(4)).toString(); }
    var enc = new TextEncoder(), parts = [], offs = [], len = 0, nextObj = 1;
    var push = function (x) { var b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
    var pushLatin = function (s) { var b = new Uint8Array(s.length); for (var z = 0; z < s.length; z++) b[z] = s.charCodeAt(z) & 255; parts.push(b); len += b.length; };
    var objOf = function (n, body) { offs[n] = len; push(n + ' 0 obj\n' + body + '\nendobj\n'); };
    var N = pages.length, gsList = Object.keys(ctx.gs).map(function (kk) { return ctx.gs[kk]; });
    /* Objekt-Nummern: 1 Katalog, 2 Pages, 3 F1, 4 F2, dann GS, dann Bilder, dann je Seite 2 Objekte */
    var gsBase = 5, imBase = gsBase + gsList.length, pgBase = imBase + ctx.imgs.length, total = pgBase + 2 * N;
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    objOf(1, '<< /Type /Catalog /Pages 2 0 R >>');
    var kids = []; for (var p = 0; p < N; p++) kids.push((pgBase + 2 * p) + ' 0 R');
    objOf(2, '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + N + ' >>');
    objOf(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    objOf(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    gsList.forEach(function (g, j) { objOf(gsBase + j, '<< /Type /ExtGState /ca ' + f2(g.fa) + ' /CA ' + f2(g.sa) + ' >>'); });
    ctx.imgs.forEach(function (im, j) {
      var n = imBase + j; offs[n] = len; push(n + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.bytes.length + ' >>\nstream\n'); push(im.bytes); push('\nendstream\nendobj\n');
    });
    var gsRes = gsList.map(function (g, j) { return '/' + g.name + ' ' + (gsBase + j) + ' 0 R'; }).join(' ');
    pages.forEach(function (pg, p) {
      var n = pgBase + 2 * p, xo = ctx.imgs.map(function (im, j) { return pg.used[im.name] ? '/' + im.name + ' ' + (imBase + j) + ' 0 R' : ''; }).join(' ');
      objOf(n, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + f2(wmm * MM) + ' ' + f2(hmm * MM) + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /ExtGState << ' + gsRes + ' >> /XObject << ' + xo + ' >> >> /Contents ' + (n + 1) + ' 0 R >>');
      offs[n + 1] = len; push((n + 1) + ' 0 obj\n<< /Length ' + pg.stream.length + ' >>\nstream\n'); pushLatin(pg.stream); push('\nendstream\nendobj\n');
    });
    var xr = len, x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
    for (var z = 1; z < total; z++) x += ('0000000000' + offs[z]).slice(-10) + ' 00000 n \n';
    push(x + 'trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xr + '\n%%EOF');
    return new Blob(parts, { type: 'application/pdf' });
  },
  downloadPdf: function () {
    if (!bk.items.length) { bkStatus('Füge zuerst Rätsel hinzu.', 'warning'); return; }
    var a5 = bk.opts.format === 'a5';
    var go = function () {
      bkStatus('PDF wird erstellt …', 'info');
      BK.buildPdfBlob(function (i, n) { bkStatus('PDF wird erstellt … Seite ' + i + ' von ' + n, 'info'); }).then(function (blob) {
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000); a.download = (bk.opts.title || 'raetselheft').replace(/[^\wäöüÄÖÜß-]+/g, '_') + (a5 ? '_A5-Heft' : '') + '.pdf';
        document.body.appendChild(a); a.click(); a.remove();
        bkStatus(a5 ? 'PDF gespeichert (A4 quer). Beim Drucken: beidseitig und „An der kurzen Seite wenden“ aktivieren!' : 'PDF gespeichert.', 'success');
      }).catch(function (e) { bkStatus('PDF konnte nicht erstellt werden: ' + e.message, 'error'); });
    };
    if (!a5) { go(); return; }
    BK.dialog('<h3 class="section-title" style="margin:0 0 8px">PDF für den <strong>A5-Heftdruck</strong></h3><p>Das PDF hat A4-Querformat-Blätter mit je zwei A5-Seiten. Beim Drucken unbedingt:</p><ol style="margin:0;padding-left:20px;line-height:1.6"><li><b>Beidseitig drucken</b> (Duplex) aktivieren.</li><li><b>„An der kurzen Seite wenden“</b> (Short Edge) wählen.</li><li>Skalierung <b>100 %</b> (nicht „Anpassen“).</li><li>Blätter ineinanderlegen und in der Mitte falten.</li></ol>', go, 'PDF erstellen');
  },
  dialog: function (html, ok, label) {
    var old = document.getElementById('rs-confirm'); if (old) old.remove();
    var prev = document.activeElement, d = document.createElement('div');
    d.id = 'rs-confirm'; d.className = 'modal-backdrop rs-confirm'; d.setAttribute('data-open', 'true'); d.setAttribute('data-rs-confirm', '1'); d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
    d.innerHTML = '<div class="modal-card">' + html + '<div class="rs-confirm-actions"><button type="button" class="btn" data-a="no">Abbrechen</button><button type="button" class="btn btn-primary" data-a="ok">' + (label || 'Druckdialog öffnen') + '</button></div></div>';
    function end() { document.removeEventListener('keydown', key, true); d.remove(); if (prev && prev.focus) { try { prev.focus(); } catch (e) {} } }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); } }
    d.addEventListener('click', function (e) { var a = e.target.getAttribute && e.target.getAttribute('data-a'); if (a === 'ok') { end(); ok(); } else if (a === 'no' || e.target === d) end(); });
    document.addEventListener('keydown', key, true); document.body.appendChild(d);
  },
  printBooklet: function () {
    if (!bk.items.length) { bkStatus('Füge zuerst Rätsel hinzu.', 'warning'); return; }
    var go = function () { var lsc = window.rsHeftBegin && window.rsHeftBegin(), sv; try { sv = renderAll(null, true).svgs; } finally { if (window.rsHeftEnd) window.rsHeftEnd(lsc); } printSvgs(sv, bk.opts.format === 'a5'); };
    if (bk.opts.format !== 'a5') { go(); return; }
    BK.dialog('<h3 class="section-title" style="margin:0 0 8px">Wichtig für den <strong>A5-Heftdruck</strong></h3><ol style="margin:0;padding-left:20px;line-height:1.6"><li>Papierformat <b>A4</b>, Ausrichtung <b>Querformat</b>.</li><li><b>Beidseitig drucken</b> (Duplex) aktivieren.</li><li>Unbedingt <b>„An der kurzen Seite wenden“</b> (Short Edge / Kurze Kante) wählen – sonst stehen die Rückseiten auf dem Kopf.</li><li>Skalierung <b>100 %</b>, Ränder <b>Keine</b>.</li><li>Blätter in der Reihenfolge ineinanderlegen und <b>in der Mitte falten</b>.</li></ol>', go);
  },
  printWorksheet: function (type) {
    var cur = null;
    if (type === 'binoxxo') { var b = BX.current(); if (b) cur = { type: 'binoxxo', name: 'Binoxxo', diff: b.diff, data: { n: b.n, solution: b.solution, givens: b.givens } }; }
    if (type === 'maze') { var m = MZ.current(); if (m) cur = { type: 'maze', name: 'Labyrinth', diff: mazeDiff(m.n, m.h), data: m }; }
    if (NXT[type]) { var cn = NXT[type].current(); if (cn) cur = { type: type, name: TYPE_LABEL[type], diff: cn.diff, data: cn.data }; }
    if (!cur) return;
    cur.name = { binoxxo: 'Binoxxo', maze: 'Irrgarten' }[type] || cur.name;
    var saved = bk.opts.pageNumbers; bk.opts.pageNumbers = false;
    var svgs = renderAll([cur]).svgs; bk.opts.pageNumbers = saved;
    printSvgs(svgs);
  },
  downloadHtml: function () {
    if (!bk.items.length) { bkStatus('Füge zuerst Rätsel hinzu.', 'warning'); return; }
    var a5 = bk.opts.format === 'a5', lsc = window.rsHeftBegin && window.rsHeftBegin(), svgs; try { svgs = renderAll(null, true).svgs; } finally { if (window.rsHeftEnd) window.rsHeftEnd(lsc); }
    var html = '<!DOCTYPE html><html lang="de"><head><meta charset="UTF-8"><title>' + esc(bk.opts.title) + '</title><link href="' + location.origin + '/beta/css/fonts.css" rel="stylesheet"><style>' + (a5 ? '@page{size:A4 landscape;margin:0}.pg{width:297mm;height:209mm;display:flex}.pg svg{width:148.5mm;height:210mm}' : '@page{size:A4 portrait;margin:0}.pg{width:210mm;height:296mm}.pg svg{width:210mm;height:296mm}') + '.note{background:#fff3cd;color:#5c4400;font:14px Arial,sans-serif;padding:10px 14px;margin:0}@media print{.note{display:none}}html,body{margin:0;background:#888}.pg{margin:8mm auto;background:#fff;overflow:hidden;page-break-after:always;break-after:page}.pg svg{display:block}@media print{html,body{background:none}.pg{margin:0}}</style></head><body>' + (a5 ? '<p class="note"><b>A5-Heft drucken:</b> A4 Querformat, beidseitig drucken, <b>„An der kurzen Seite wenden“</b> aktivieren, Skalierung 100 %, Ränder keine. Blätter ineinanderlegen und in der Mitte falten.</p>' : '') + sheetsFor(svgs, a5).map(function (s) { return '<div class="pg">' + s.join('') + '</div>'; }).join('') + '</body></html>';
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' })); a.download = (bk.opts.title || 'raetselheft').replace(/[^\wäöüÄÖÜß-]+/g, '_') + '.html';
    document.body.appendChild(a); a.click(); a.remove();
  }
};
function sheetsFor(svgs, a5) {
  if (!a5) return svgs.map(function (s) { return [s]; });
  var N = svgs.length, out = [];
  for (var s = 0; s < N / 4; s++) { out.push([svgs[N - 1 - 2 * s], svgs[2 * s]]); out.push([svgs[2 * s + 1], svgs[N - 2 - 2 * s]]); }
  return out;
}
function printSvgs(svgs, a5) {
  var c = $('print-output-container'); c.innerHTML = '';
  sheetsFor(svgs, a5).forEach(function (pair) {
    var d = document.createElement('div'); d.className = a5 ? 'print-sheet-l' : 'print-page-sheet'; d.innerHTML = pair.join(''); c.appendChild(d);
  });
  var st = document.getElementById('dyn-page'); if (st) st.remove();
  if (a5) {
    st = document.createElement('style'); st.id = 'dyn-page'; st.textContent = '@page{size:A4 landscape;margin:0}@media print{html,body{width:297mm !important}}'; document.head.appendChild(st);
    window.addEventListener('afterprint', function () { var x = document.getElementById('dyn-page'); if (x) x.remove(); }, { once: true });
  }
  try { window.print(); bkStatus(a5 ? 'Druckdialog geöffnet. Bitte A4 quer, beidseitig und „An der kurzen Seite wenden“ aktivieren!' : 'Druckdialog geöffnet.', 'info'); } catch (e) { bkStatus('Direktdruck ist hier blockiert – nutze „Als PDF speichern“.', 'warning'); }
}
function toast(msg) { if (window.rsTopToast) rsTopToast(msg, 'success'); else bkStatus(msg, 'success'); }
