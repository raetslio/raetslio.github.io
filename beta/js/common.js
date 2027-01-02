/* ======================================================================
   Gemeinsame Hilfen der Erweiterungen
   Icons, Schwierigkeitsnamen, Rätselarten-Beschriftungen und Namenslisten fürs Heft.
   Ab hier läuft der Code im strikten Modus ('use strict').
   ====================================================================== */
'use strict';

var ICON = function (p) { return '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + p + '"/></svg>'; };
var IC_UP = ICON('M6 15l6-6 6 6'), IC_DN = ICON('M6 9l6 6 6-6'), IC_X = ICON('M18 6L6 18M6 6l12 12');
var DIFFS = ['Leicht', 'Mittel', 'Schwer', 'Experte'];
/* Suchsel und Labyrinth haben keine einstellbare Schwierigkeit: sie wird dort nirgends angezeigt */
function hasDiff(type) { return type !== 'ws' && type !== 'maze'; }
var DIFF_KEYS = ['leicht', 'mittel', 'schwer', 'experte'];
var TYPE_LABEL = { raetslio: 'Rätslio', sudoku: 'Sudoku', ws: 'Suchsel', binoxxo: 'Binoxxo', maze: 'Labyrinth', hitori: 'Hitori', mauer: 'Zahlenmauer', magic: 'Magisches Quadrat', escape: 'Escape' };
var TYPE_ORDER = ['sudoku', 'ws', 'binoxxo', 'maze', 'hitori', 'magic', 'mauer'];
var NAME_POOL = {
  sudoku: ['Zahlenreise', 'Neun Felder', 'Zahlenmosaik', 'Stille Quadrate', 'Ziffernzauber', 'Der Zahlenwächter', 'Kopfnuss', 'Ordnung im Gitter', 'Zahlengarten', 'Quadratur', 'Denkpause', 'Feldforschung'],
  ws: ['Buchstabenmeer', 'Wörterwald', 'Versteckspiel', 'Spurensuche', 'Wortschatzkiste', 'Buchstabensalat', 'Verflixte Wörter', 'Der Wortfinder', 'Lesezeichen', 'Buchstabenbeet', 'Wortjagd', 'Sucher und Finder'],
  binoxxo: ['Kreuz und Kreis', 'Tic und Tac', 'Doppelt gemoppelt', 'Ping und Pong', 'Zwei Gesichter', 'Gleichgewicht', 'Null und Kreuz', 'Die Balance', 'Paarlauf', 'Hin und Her', 'Ausgleich', 'Schwarz auf Weiß'],
  maze: ['Der Irrgarten', 'Im Heckenlabyrinth', 'Wege im Nebel', 'Der Minotaurus', 'Verflixte Gänge', 'Der Weg hinaus', 'Schlossgarten', 'Verlaufen verboten', 'Irrwege', 'Die Kreuzung', 'Zickzackpfad', 'Goldener Ausgang'],
  hitori: ['Schwarz-Weiß-Spiel', 'Wegstreichen', 'Doppelgänger', 'Schatten im Gitter', 'Unter dem Strich', 'Streichkonzert', 'Zahlenfinsternis', 'Tintenfleck', 'Versteckte Zahlen', 'Durchgestrichen', 'Der Zensor', 'Zahlenjagd'],
  mauer: ['Die Zahlenpyramide', 'Steine stapeln', 'Mauerbau', 'Von unten nach oben', 'Pyramidenrätsel', 'Der Turmbau', 'Stein auf Stein', 'Rechenmauer', 'Ziegelwerk', 'Die Mauer', 'Gipfelsturm', 'Rechenpyramide'],
  magic: ['Magische Summe', 'Zauberquadrat', 'Das Zahlenquadrat', 'Gleiche Summen', 'Merlins Quadrat', 'Magisches Gitter', 'Quadratischer Zauber', 'Die magische Zahl', 'Summenzauber', 'Alles gleich', 'Dürers Quadrat', 'Zahlenmagie']
};
function $(id) { return document.getElementById(id); }
function rnd(n) { return Math.floor(Math.random() * n); }
function shuf(a) { for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function banner(el, msg, kind) {
  if (!el) return;
  if (!msg) { el.classList.add('hidden'); return; }
  el.className = 'feedback-banner ' + (kind || 'info');
  el.textContent = msg;
}

/* Einheitliche Rückmeldung bei Aktionen (alle Rätselarten) */
function rsMsg(id, msg, kind, ms) {
  var el = document.getElementById(id); if (!el) return;
  var t = el.querySelector('span') || el;
  el.className = 'feedback-banner ' + (kind || 'info'); t.textContent = msg;
  clearTimeout(el._rsT); /* Ausblenden nach 10 s übernimmt die schwebende Meldung (unten) */
}
function rsRun(btn, fn, fbId) {
  if (btn.disabled) return;
  var old = btn.innerHTML; btn.disabled = true; btn.setAttribute('aria-busy', 'true');
  rsMsg(fbId, 'Rätsel wird erstellt …', 'info');
  function done() { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.innerHTML = old; }
  setTimeout(function () {
    var r;
    try { r = fn(); } catch (e) { rsMsg(fbId, 'Das Rätsel konnte nicht erstellt werden. Bitte versuche es noch einmal.', 'error'); return done(); }
    Promise.resolve(r).then(function (v) {
      /* Erfolg nur, wenn wirklich ein Rätsel erstellt wurde (false = abgebrochen) */
      if (v === false) { var el = document.getElementById(fbId); if (el && !el.classList.contains('error')) el.classList.add('hidden'); }
      else rsMsg(fbId, 'Rätsel erfolgreich erstellt.', 'success', 2500);
      done();
    }, function () { rsMsg(fbId, 'Das Rätsel konnte nicht erstellt werden. Bitte versuche es noch einmal.', 'error'); done(); });
  }, 30);
}
function rsAddToBook(key, fbId) {
  try {
    if (BK.addCurrent(key) === false) { rsMsg(fbId, 'Es gibt noch kein Rätsel zum Hinzufügen. Erstelle zuerst eins.', 'error', 4000); return; }
    /* Bestätigung kommt als Hinweis oben (BK.addCurrent → toast) */ }
  catch (e) { rsMsg(fbId, 'Das Rätsel konnte nicht zum Heft hinzugefügt werden.', 'error'); }
}

/* Einheitliche Prüf-Rückmeldung für alle Rätselarten */
function rsCheck(id, wrong, empty, solved, hint, detail) {
  if (solved) return rsMsg(id, 'Alle Einträge sind korrekt. Das Rätsel ist gelöst!', 'success');
  if (wrong) return rsMsg(id, (wrong === 1 ? '1 Fehler' : wrong + ' Fehler') + ' (rot markiert).' + (empty ? ' Noch ' + empty + ' offen.' : '') + (detail ? ' ' + detail : ''), 'error');
  rsMsg(id, hint || ('Alle bisherigen Einträge sind korrekt – noch ' + empty + ' offen.'), 'info');
}

/* ======================================================================
   Barrierefreiheit: Bestätigungsdialog, Fokusführung, Tastaturbedienung
   ====================================================================== */
(function () {
  var FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  function visible(el) { return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length); }
  function focusables(root) { return Array.prototype.filter.call(root.querySelectorAll(FOCUSABLE), visible); }

  /* Verständlicher Bestätigungsdialog (Ersatz für confirm): gibt ein Promise<boolean> zurück.
     Vorausgewählt ist immer "Abbrechen", Escape und Klick daneben brechen ab. */
  window.rsConfirm = function (text, opt) {
    opt = opt || {};
    return new Promise(function (resolve) {
      var prev = document.activeElement, old = document.getElementById('rs-confirm'); if (old) old.remove();
      var m = document.createElement('div');
      m.id = 'rs-confirm'; m.className = 'modal-backdrop rs-confirm'; m.setAttribute('data-open', 'true'); m.setAttribute('data-rs-confirm', '1');
      m.setAttribute('role', 'alertdialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'rs-confirm-t'); m.setAttribute('aria-describedby', 'rs-confirm-d');
      var card = document.createElement('div'); card.className = 'modal-card';
      var h = document.createElement('h2'); h.id = 'rs-confirm-t'; h.className = 'section-title'; h.textContent = opt.title || 'Bist du sicher?';
      var p = document.createElement('p'); p.id = 'rs-confirm-d'; p.textContent = text;
      var row = document.createElement('div'); row.className = 'rs-confirm-actions';
      var no = document.createElement('button'); no.type = 'button'; no.className = 'btn'; no.textContent = opt.cancel || 'Abbrechen';
      var ok = document.createElement('button'); ok.type = 'button'; ok.className = 'btn ' + (opt.danger ? 'rs-danger' : 'btn-primary'); ok.textContent = opt.ok || 'OK';
      row.appendChild(no); row.appendChild(ok); card.appendChild(h); card.appendChild(p); card.appendChild(row); m.appendChild(card);
      function end(v) { document.removeEventListener('keydown', key, true); m.remove(); if (prev && prev.focus) { try { prev.focus(); } catch (e) {} } resolve(v); }
      function key(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); }
        else if (e.key === 'Tab') { var f = focusables(m); if (!f.length) return; var i = f.indexOf(document.activeElement);
          if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
      }
      no.onclick = function () { end(false); }; ok.onclick = function () { end(true); };
      m.onclick = function (e) { if (e.target === m) end(false); };
      document.addEventListener('keydown', key, true);
      document.body.appendChild(m); no.focus();
    });
  };

  /* Eingabedialog im gleichen Stil wie rsConfirm (Ersatz für prompt): gibt ein Promise<string|null> zurück. */
  window.rsPrompt = function (text, opt) {
    opt = opt || {};
    return new Promise(function (resolve) {
      var prev = document.activeElement, old = document.getElementById('rs-confirm'); if (old) old.remove();
      var m = document.createElement('div');
      m.id = 'rs-confirm'; m.className = 'modal-backdrop rs-confirm'; m.setAttribute('data-open', 'true'); m.setAttribute('data-rs-confirm', '1');
      m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
      var card = document.createElement('div'); card.className = 'modal-card';
      var h = document.createElement('h2'); h.className = 'section-title'; h.textContent = opt.title || 'Eingabe';
      var p = document.createElement('p'); p.textContent = text;
      var inp = document.createElement('input'); inp.type = 'text'; inp.className = 'input-control'; inp.maxLength = opt.max || 120; inp.value = opt.value || ''; inp.setAttribute('aria-label', opt.title || 'Eingabe');
      var row = document.createElement('div'); row.className = 'rs-confirm-actions';
      var no = document.createElement('button'); no.type = 'button'; no.className = 'btn'; no.textContent = opt.cancel || 'Abbrechen';
      var ok = document.createElement('button'); ok.type = 'button'; ok.className = 'btn btn-primary'; ok.textContent = opt.ok || 'OK';
      row.appendChild(no); row.appendChild(ok); card.appendChild(h); card.appendChild(p); card.appendChild(inp); card.appendChild(row); m.appendChild(card);
      function end(v) { document.removeEventListener('keydown', key, true); m.remove(); if (prev && prev.focus) { try { prev.focus(); } catch (e) {} } resolve(v); }
      function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(null); } else if (e.key === 'Enter' && document.activeElement === inp) { e.preventDefault(); end(inp.value); } }
      no.onclick = function () { end(null); }; ok.onclick = function () { end(inp.value); };
      m.onclick = function (e) { if (e.target === m) end(null); };
      document.addEventListener('keydown', key, true);
      document.body.appendChild(m); inp.focus();
    });
  };

  /* Vorhandene Dialoge: Fokus hinein, Tab bleibt im Dialog, Escape schließt, Fokus kehrt zurück */
  var returnTo = null;
  function openModal() { return Array.prototype.filter.call(document.querySelectorAll('.modal-backdrop[data-open="true"]'), function (m) { return !m.hasAttribute('data-rs-confirm'); }).pop(); }
  function watch() {
    var mo = new MutationObserver(function (list) {
      list.forEach(function (r) {
        var m = r.target; if (m.hasAttribute('data-rs-confirm')) return;
        if (m.getAttribute('data-open') === 'true') {
          if (!returnTo) returnTo = r.oldValue === 'true' ? null : document.activeElement;
          setTimeout(function () { var f = focusables(m.querySelector('.modal-card') || m); if (f[0] && !m.contains(document.activeElement)) f[0].focus(); }, 30);
        } else if (returnTo) { var t = returnTo; returnTo = null; if (t && t.focus && document.contains(t)) try { t.focus(); } catch (e) {} }
      });
    });
    document.querySelectorAll('.modal-backdrop').forEach(function (m) { mo.observe(m, { attributes: true, attributeFilter: ['data-open'], attributeOldValue: true }); });
  }
  document.addEventListener('keydown', function (e) {
    var m = openModal(); if (!m) return;
    if (e.key === 'Escape' && !/^\/beta\/beta\/login\/?/.test(location.pathname)) { e.preventDefault(); m.setAttribute('data-open', 'false'); }
    else if (e.key === 'Tab') { var f = focusables(m); if (!f.length) return; var i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
  });

  /* "Zum Inhalt springen" für Tastatur- und Screenreader-Nutzer */
  function skip() {
    if (document.querySelector('.rs-skip')) return;
    var a = document.createElement('a'); a.className = 'rs-skip'; a.href = '#'; a.textContent = 'Zum Inhalt springen';
    a.addEventListener('click', function (e) { e.preventDefault(); var mn = document.querySelector('main:not(.hidden)'); if (mn) { mn.setAttribute('tabindex', '-1'); mn.focus(); mn.scrollIntoView(); } });
    document.body.insertBefore(a, document.body.firstChild);
  }
  function init() { skip(); watch(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

/* ======================================================================
   Meldungen (Rückmeldungen nach Aktionen) erscheinen direkt über oder unter
   dem Knopf, der sie auslöst, und verschwinden nach 10 Sekunden.
   Gilt für alle Rätselseiten, Rätselheft, Lösen und Verläufe.
   ====================================================================== */
(function () {
  var anc = null, ancRect = null, ancT = 0, list = [], busy = false;
  function remember(e) {
    var t = e.target && e.target.closest ? e.target.closest('button, select, input, label, a, [role="button"]') : null;
    if (!t || t.closest('.feedback-banner')) return;
    anc = t; ancT = Date.now(); var r = t.getBoundingClientRect(); ancRect = { top: r.top, bottom: r.bottom, left: r.left, width: r.width };
  }
  document.addEventListener('click', remember, true);
  document.addEventListener('change', remember, true);
  /* Hinweis oben am Bildschirm (wie eine Mitteilung auf dem iPhone): mehrere Hinweise stapeln sich untereinander */
  function place(el) {
    var w = Math.min(440, window.innerWidth - 24); el.style.width = w + 'px';
    el.style.left = Math.max(12, (window.innerWidth - w) / 2) + 'px';
    var off = 10, me = list.indexOf(el);
    list.forEach(function (o, i) { if (o !== el && i < me && o.classList.contains('rs-float') && !o.classList.contains('hidden')) off += o.offsetHeight + 8; });
    el.style.top = 'calc(env(safe-area-inset-top, 0px) + ' + off + 'px)';
  }
  function hide(el, dir) {
    clearTimeout(el._rsF);
    if (!el.classList.contains('rs-float')) return;
    function fin() { el.classList.remove('rs-float'); el.classList.add('hidden'); el.style.width = el.style.left = el.style.top = el.style.transform = el.style.opacity = el.style.transition = ''; again(); }
    if (dir === undefined) return fin();
    el.style.transition = 'transform .2s, opacity .2s'; el.style.opacity = '0';
    el.style.transform = dir === 'up' ? 'translateY(-120px)' : 'translateX(' + (dir === 'right' ? 400 : -400) + 'px)';
    setTimeout(fin, 200);
  }
  /* Wischen (nach oben, links oder rechts) oder Tippen schiebt den Hinweis weg */
  function swipe(el) {
    var sx = 0, sy = 0, dx = 0, dy = 0, drag = false;
    el.addEventListener('pointerdown', function (e) { drag = true; sx = e.clientX; sy = e.clientY; dx = dy = 0; clearTimeout(el._rsF); el.style.transition = 'none'; try { el.setPointerCapture(e.pointerId); } catch (x) {} });
    el.addEventListener('pointermove', function (e) {
      if (!drag) return; dx = e.clientX - sx; dy = Math.min(0, e.clientY - sy);
      el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      el.style.opacity = String(Math.max(.2, 1 - Math.max(Math.abs(dx) / 220, Math.abs(dy) / 90)));
    });
    function end() {
      if (!drag) return; drag = false;
      if (Math.abs(dx) < 4 && dy > -4) return hide(el, 'up');
      if (Math.abs(dx) > 70 && Math.abs(dx) >= Math.abs(dy)) return hide(el, dx > 0 ? 'right' : 'left');
      if (dy < -35) return hide(el, 'up');
      el.style.transition = 'transform .2s, opacity .2s'; el.style.transform = ''; el.style.opacity = '';
      el._rsF = setTimeout(function () { hide(el, 'up'); }, 10000);
    }
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  /* Meldung wird als eigener Hinweis direkt unter <body> gezeigt (nie abgeschnitten, wegwischbar); die Zeile im Rätsel bleibt versteckt */
  function float(el) {
    if (el.classList.contains('hidden')) return;
    var msg = (el.textContent || '').trim(); if (!msg) return;
    if (window.rsIsSolvedMsg && rsIsSolvedMsg(el)) return; /* gelöst: Meldung bleibt unter dem feiernden Maskottchen */
    var kind = 'info'; ['success', 'error', 'warning', 'info'].some(function (k) { if (el.classList.contains(k)) { kind = k; return true; } });
    busy = true; el.classList.add('hidden'); busy = false;
    if (window.rsTopToast) rsTopToast(msg, kind);
  }
  function eligible(el) { var v = el.closest && el.closest('main[id^="view-"]'); return !!v && v.id !== 'view-support' && v.id !== 'view-start' && !el.classList.contains('feedback-banner-compact'); }
  function onMut(muts) {
    if (busy) return;
    muts.forEach(function (m) {
      var n = m.target.nodeType === 1 ? m.target : m.target.parentElement; var el = n && n.closest ? n.closest('.feedback-banner') : null;
      if (el && eligible(el) && (el.textContent || '').trim()) float(el);
    });
  }
  function start() { if (window.MutationObserver) new MutationObserver(onMut).observe(document.body, { childList: true, characterData: true, subtree: true }); }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  function again() { list.forEach(function (e) { if (e.classList.contains('rs-float') && !e.classList.contains('hidden')) place(e); }); }
  window.addEventListener('scroll', again, true); window.addEventListener('resize', again);
})();

/* Hinweis oben am Bildschirm (z. B. „zum Rätselheft hinzugefügt“): per Wischen wegschieben, verschwindet nach 10 s */
function rsTopToast(msg, kind, link) {
  var old = document.getElementById('rs-toast'); if (old) old.remove();
  var d = document.createElement('div'); d.id = 'rs-toast'; d.className = 'feedback-banner ' + (kind || 'success') + ' rs-toast'; d.setAttribute('role', 'status'); d.setAttribute('aria-live', 'polite');
  d.textContent = msg;
  if (link) {
    var a = document.createElement('a'); a.href = link.href; a.textContent = link.text; a.style.cssText = 'color:inherit;text-decoration:underline;font-weight:700';
    var sp = document.createElement('span'); sp.append(msg, a, link.after || ''); d.textContent = ''; d.appendChild(sp);
  }
  document.body.appendChild(d);
  var t = setTimeout(close, 10000), sx = 0, sy = 0, dx = 0, dy = 0, drag = false;
  function close() { clearTimeout(t); d.style.transition = 'transform .2s, opacity .2s'; d.style.opacity = '0'; setTimeout(function () { d.remove(); }, 200); }
  d.addEventListener('pointerdown', function (e) { if (e.target.tagName === 'A') return; drag = true; sx = e.clientX; sy = e.clientY; dx = dy = 0; d.style.transition = 'none'; try { d.setPointerCapture(e.pointerId); } catch (x) {} });
  d.addEventListener('pointermove', function (e) { if (!drag) return; dx = e.clientX - sx; dy = Math.min(0, e.clientY - sy); d.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; d.style.opacity = String(Math.max(.2, 1 - Math.max(Math.abs(dx) / 220, Math.abs(dy) / 90))); });
  function end() { if (!drag) return; drag = false; if (Math.abs(dx) > 70 || dy < -35) { d.style.transition = 'transform .2s, opacity .2s'; d.style.transform = 'translate(' + (dx > 0 ? 400 : dx < 0 ? -400 : 0) + 'px,' + (dy < -35 && Math.abs(dx) <= 70 ? -120 : dy) + 'px)'; close(); } else { d.style.transition = 'transform .2s, opacity .2s'; d.style.transform = 'none'; d.style.opacity = '1'; if (Math.abs(dx) < 4 && dy > -4) close(); } }
  d.addEventListener('pointerup', end); d.addEventListener('pointercancel', end);
}

/* Test: Vibration am iPhone. Safari vibriert nur, wenn der Finger selbst einen Schalter (<input switch>) trifft; deshalb liegt
   ein fast unsichtbarer Schalter über jedem Knopf mit data-haptic und gibt den Tipp an den Knopf weiter. */
(function () {
  var ua = navigator.userAgent;
  if (!(/iPhone|iPod/.test(ua))) return;
  Array.prototype.forEach.call(document.querySelectorAll('[data-haptic]'), function (btn) {
    var wrap = document.createElement('div'), sw = document.createElement('input');
    wrap.style.cssText = 'position:relative;overflow:hidden;border-radius:14px';
    sw.type = 'checkbox'; sw.setAttribute('switch', ''); sw.setAttribute('aria-hidden', 'true'); sw.tabIndex = -1;
    sw.style.cssText = '-webkit-appearance:auto;appearance:auto;position:absolute;left:50%;top:50%;margin:0;z-index:2;opacity:.011;touch-action:manipulation';
    btn.parentNode.insertBefore(wrap, btn); wrap.appendChild(btn); wrap.appendChild(sw);
    function fit() {
      if (!btn.offsetWidth || !sw.offsetWidth) return;
      sw.style.transform = 'translate(-50%,-50%) scale(' + btn.offsetWidth / sw.offsetWidth + ',' + btn.offsetHeight / sw.offsetHeight + ')';
    }
    if (window.ResizeObserver) new ResizeObserver(fit).observe(btn);
    fit();
    sw.addEventListener('click', function (e) { e.stopPropagation(); btn.click(); });
  });
})();
