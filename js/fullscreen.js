/* Vollbildmodus für Rätsel: Das Spielfeld wird groß und mittig gezeigt (echter Vollbildmodus, wo der Browser ihn erlaubt),
   darunter klein Prüfen, Lösung anzeigen und Neues Rätsel. Oben links Beenden, oben rechts die Rätsel-Einstellungen als Fenster.
   Gelöst: Fenster mit feierndem Maskottchen und OK (siehe js/account-src/07-maskottchen.js). Das Spielfeld wird nur verschoben, nicht kopiert. */
(function () {
  var BOARD = '#sudoku-grid, #ws-stage, #bx-grid, #ht-grid, #mg-grid, #mz-wrap, #rl-board, #mw-wrap';
  var HIDE = /Eingaben leeren|Weg löschen|Zum Heft|Neu mischen/i;
  var ov = null, st = null, panel = null, pMark = null, nMark = null, newBtn = null, setMark = null, setBody = null, modal = null, raf = 0, ro = null, mo = null;
  var ICON_IN = '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  var ICON_X = '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var ICON_SET = '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';

  function active() { return !!ov; }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
  function txt(b) { return (b.textContent || '').replace(/\s+/g, ' ').trim(); }

  function fit() {
    if (!ov || !panel) return;
    var b = panel.querySelector(BOARD); if (!b) return;
    b.style.zoom = '1';
    var w = Math.max(b.scrollWidth, b.offsetWidth), h = Math.max(b.scrollHeight, b.offsetHeight);
    if (!w || !h) return;
    var extra = panel.offsetHeight - b.offsetHeight;
    var top = ov.querySelector('.rs-fs-bar').offsetHeight;
    var aw = ov.clientWidth - 24, ah = ov.clientHeight - top - extra - 28;
    var s = Math.max(0.4, Math.min(aw / w, ah / h, 5));
    b.style.zoom = String(Math.round(s * 100) / 100);
  }
  function schedule() { if (raf) cancelAnimationFrame(raf); raf = requestAnimationFrame(function () { raf = 0; fit(); }); }

  function openSettings() {
    if (modal || !panel) return;
    var view = panel.closest('main'); var d = view && view.querySelector('details.rs-settings'); setBody = d && d.querySelector('.rs-settings-body');
    if (!setBody) return;
    setMark = document.createComment('rs-set'); setBody.parentNode.insertBefore(setMark, setBody);
    modal = el('div', 'modal-backdrop rs-fs-modal'); modal.setAttribute('data-open', 'true'); modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true');
    var card = el('div', 'modal-card rs-fs-setcard'); var h = el('h2', 'section-title', 'Rätsel-<strong>Einstellungen</strong>');
    var row = el('div', 'rs-confirm-actions'); var ok = el('button', 'btn btn-primary', 'Fertig'); ok.type = 'button'; row.appendChild(ok);
    card.appendChild(h); card.appendChild(setBody); card.appendChild(row); modal.appendChild(card); ov.appendChild(modal);
    ok.onclick = closeSettings; modal.onclick = function (e) { if (e.target === modal) closeSettings(); }; ok.focus();
  }
  function closeSettings() {
    if (!modal) return;
    if (setMark && setMark.parentNode) { setMark.parentNode.insertBefore(setBody, setMark); setMark.remove(); }
    modal.remove(); modal = null; setBody = null; setMark = null; schedule();
  }

  /* Gelöst-Fenster: feierndes Maskottchen, Text der Erfolgsmeldung, OK. */
  function win(text) {
    if (!ov) return;
    var old = ov.querySelector('.rs-fs-win'); if (old) old.remove();
    var m = el('div', 'modal-backdrop rs-fs-modal rs-fs-win'); m.setAttribute('data-open', 'true'); m.setAttribute('role', 'alertdialog'); m.setAttribute('aria-modal', 'true');
    var card = el('div', 'modal-card rs-fs-wincard');
    var src = document.querySelector('.rs-mascot-top'), mas = null;
    if (src) { mas = src.cloneNode(true); mas.classList.remove('rs-mascot-konto'); mas.removeAttribute('aria-hidden'); mas.setAttribute('aria-hidden', 'true'); card.appendChild(mas); }
    var p = el('p', 'rs-fs-wintext'); p.textContent = text || 'Geschafft!';
    var row = el('div', 'rs-confirm-actions'); var ok = el('button', 'btn btn-primary', 'OK'); ok.type = 'button'; row.appendChild(ok);
    card.appendChild(p); card.appendChild(row); m.appendChild(card); ov.appendChild(m);
    var stop = false;
    ok.onclick = function () { stop = true; m.remove(); };
    ok.focus();
    if (mas && window.rsCelebrate) window.rsCelebrate(mas, function () { return !stop && m.isConnected; });
  }

  function enter(pn) {
    if (ov || !pn) return;
    panel = pn; ov = el('div', 'rs-fs'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Vollbild');
    var bar = el('div', 'rs-fs-bar');
    var ex = el('button', 'btn rs-fs-icon', ICON_X); ex.type = 'button'; ex.setAttribute('aria-label', 'Vollbild beenden'); ex.title = 'Vollbild beenden';
    var se = el('button', 'btn rs-fs-icon', ICON_SET); se.type = 'button'; se.setAttribute('aria-label', 'Rätsel-Einstellungen'); se.title = 'Rätsel-Einstellungen';
    bar.appendChild(ex); bar.appendChild(el('span', 'rs-fs-sp')); bar.appendChild(se);
    st = el('div', 'rs-fs-stage');
    pMark = document.createComment('rs-fs'); panel.parentNode.insertBefore(pMark, panel); panel.classList.add('rs-fs-panel'); st.appendChild(panel);
    /* „Neues Rätsel“ in die Reihe unter dem Spielfeld holen, überflüssige Knöpfe ausblenden */
    var view = pMark.parentNode.closest ? pMark.parentNode.closest('main') : null; var np = view && view.querySelector('.rs-actionbar .rs-primary');
    var btns = panel.querySelectorAll('.btn'), reveal = null, i;
    for (i = 0; i < btns.length; i++) { if (HIDE.test(txt(btns[i]))) btns[i].classList.add('rs-fs-off'); if (!reveal && /Lösung/.test(txt(btns[i]))) reveal = btns[i]; }
    var row = reveal ? reveal.parentNode : null;
    if (np && row) { nMark = document.createComment('rs-fs-n'); np.parentNode.insertBefore(nMark, np); newBtn = np; row.appendChild(np); np.classList.add('rs-fs-new'); }
    ov.appendChild(bar); ov.appendChild(st); document.body.appendChild(ov); document.body.classList.add('rs-fs-on');
    ex.onclick = leave; se.onclick = openSettings;
    ov.addEventListener('keydown', function (e) { if (e.key === 'Escape' && modal) { e.stopPropagation(); closeSettings(); } }, true);
    try { var r = ov.requestFullscreen ? ov.requestFullscreen({ navigationUI: 'hide' }) : (ov.webkitRequestFullscreen && ov.webkitRequestFullscreen()); if (r && r.catch) r.catch(function () {}); } catch (e) {}
    if (window.ResizeObserver) { ro = new ResizeObserver(schedule); ro.observe(ov); }
    mo = new MutationObserver(schedule); mo.observe(panel, { childList: true, subtree: true });
    window.addEventListener('resize', schedule); schedule(); setTimeout(schedule, 250); ex.focus();
  }

  function leave() {
    if (!ov) return;
    closeSettings();
    var b = panel.querySelector(BOARD); if (b) b.style.zoom = '';
    if (ro) { ro.disconnect(); ro = null; } if (mo) { mo.disconnect(); mo = null; } window.removeEventListener('resize', schedule);
    Array.prototype.forEach.call(panel.querySelectorAll('.rs-fs-off'), function (x) { x.classList.remove('rs-fs-off'); });
    if (newBtn && nMark && nMark.parentNode) { newBtn.classList.remove('rs-fs-new'); nMark.parentNode.insertBefore(newBtn, nMark); nMark.remove(); }
    panel.classList.remove('rs-fs-panel'); if (pMark && pMark.parentNode) { pMark.parentNode.insertBefore(panel, pMark); pMark.remove(); }
    var o = ov; ov = null; st = null; panel = null; newBtn = null; nMark = null; pMark = null; document.body.classList.remove('rs-fs-on');
    var fe = document.fullscreenElement || document.webkitFullscreenElement;
    if (fe) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) {} }
    o.remove();
  }

  function onFsChange() { if (ov && !(document.fullscreenElement || document.webkitFullscreenElement) && ov.dataset.real === '1') leave(); }
  document.addEventListener('fullscreenchange', function () { if (ov && (document.fullscreenElement || document.webkitFullscreenElement)) ov.dataset.real = '1'; onFsChange(); });
  document.addEventListener('webkitfullscreenchange', function () { if (ov && (document.fullscreenElement || document.webkitFullscreenElement)) ov.dataset.real = '1'; onFsChange(); });

  function addButtons() {
    var ps = document.querySelectorAll('main[id^="view-"] > .main-column > section.panel[aria-label^="Interaktiv"], main[id^="view-"] section.panel[aria-label^="Interaktiv"]');
    Array.prototype.forEach.call(ps, function (p) {
      var bar = p.querySelector('.board-topbar'); if (!bar || bar.querySelector('.rs-fs-open')) return;
      var b = el('button', 'btn rs-fs-open', ICON_IN + '<span>Vollbild</span>'); b.type = 'button'; b.title = 'Vollbild'; b.setAttribute('aria-label', 'Vollbild');
      b.onclick = function () { enter(p); }; bar.appendChild(b);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addButtons); else addButtons();
  window.rsFs = { active: active, win: win, leave: leave };
})();
