/* Display beim Rätseln anlassen (Screen Wake Lock). Zeit zählt ab der letzten Eingabe. Gilt pro Gerät. */
'use strict';
(function () {
  var KEY = 'rs_awake', STD = [0, 1, 2, 5, 10, 30, 60, -1], mem = null, lock = null, busy = false, failed = false, last = Date.now();
  var can = !!(navigator.wakeLock && navigator.wakeLock.request);
  function get() { var v = mem; try { var s = localStorage.getItem(KEY); if (s !== null) v = +s; } catch (e) {} return v === null || !(v >= 0 || v === -1) ? 5 : v; }
  function set(v) { mem = v; try { localStorage.setItem(KEY, String(v)); } catch (e) {} last = Date.now(); tick(); }
  /* Nur auf Rätsel-Seiten, bei Lösen, im Rätselheft und in der Druckvorschau */
  var WHERE = ['sudoku', 'wortsuche', 'binoxxo', 'raetslio', 'hitori', 'magic', 'mauer', 'labyrinth', 'escape', 'loesen', 'heft'];
  function puzzling() {
    if (document.body.classList.contains('rs-konto') || document.querySelector('#acct-modal[data-open="true"]')) return false; /* Einstellungen */
    if (document.querySelector('#print-modal[data-open="true"]')) return true;
    return WHERE.some(function (w) { var v = document.getElementById('view-' + w); return !!v && v.getClientRects().length > 0; });
  }
  function wanted() { var m = get(); return can && m !== 0 && !document.hidden && (m === -1 || Date.now() - last < m * 60000) && puzzling(); }
  function tick() {
    if (!wanted()) { if (lock) { lock.release().catch(function () {}); lock = null; } return; }
    if (lock || busy) return;
    busy = true;
    navigator.wakeLock.request('screen').then(function (l) {
      busy = false; failed = false; lock = l;
      l.addEventListener('release', function () { if (lock === l) { lock = null; setTimeout(tick, 250); } });
      if (!wanted()) tick();
    }, function () { busy = false; failed = true; });
  }
  function act() { last = Date.now(); tick(); }
  ['pointerdown', 'pointerup', 'keydown', 'input', 'touchstart', 'click'].forEach(function (n) { document.addEventListener(n, act, { capture: true, passive: true }); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) last = Date.now(); tick(); });
  setInterval(tick, 2000);

  function label(m) { return m === -1 ? 'Nie ausgehen' : m === 0 ? 'Aus' : m === 60 ? '1 Stunde' : m + (m === 1 ? ' Minute' : ' Minuten') + (m === 5 ? ' (Standard)' : ''); }
  function info(from) {
    var m = document.createElement('div');
    m.id = 'sc-info-card'; m.className = 'modal-backdrop rs-confirm'; m.setAttribute('data-open', 'true');
    m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'awake-info-t');
    m.innerHTML = '<div class="modal-card"><button type="button" class="sc-info-x" aria-label="Schließen">×</button><h2 id="awake-info-t" class="section-title">Hinweise</h2>'
      + '<p>Gilt auf diesen Seiten: alle Rätsel-Seiten (Rätslio, Sudoku, Binoxxo, Zahlenmauer, Labyrinth, Magisches Quadrat, Suchsel, Hitori, Escape), Lösen, Rätselheft und Druckvorschau. Nicht auf Start, Verlauf, Support oder in den Einstellungen.</p>'
      + '<p>Nach Ablauf der Zeit kann die Bildschirmsperre deines Geräts noch dazukommen. Eine Website kann das Display nicht selbst ausschalten.</p>'
      + '<p>Das Display kann trotzdem ausgehen:</p><ul><li>im Stromsparmodus oder bei schwachem Akku</li><li>in einem älteren Browser (in der iPhone-Home-Bildschirm-App erst ab iOS 18.4)</li>'
      + '<li>wenn du die Seitentaste drückst</li><li>wenn du in eine andere App oder einen anderen Tab wechselst</li></ul></div>';
    var x = m.querySelector('.sc-info-x');
    function end() { document.removeEventListener('keydown', key, true); m.remove(); from.focus(); }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); } else if (e.key === 'Tab') { e.preventDefault(); x.focus(); } }
    x.onclick = end; m.onclick = function (e) { if (e.target === m) end(); };
    document.addEventListener('keydown', key, true);
    document.body.appendChild(m); x.focus();
  }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-awake-info]'); if (b) { e.preventDefault(); info(b); } });

  window.rsAwake = {
    get: get,
    html: function () {
      var v = get(), own = STD.indexOf(v) < 0;
      var opts = STD.map(function (m) { return '<option value="' + m + '"' + (!own && v === m ? ' selected' : '') + '>' + label(m) + '</option>'; }).join('') + '<option value="own"' + (own ? ' selected' : '') + '>Eigene Zeit …</option>';
      return '<div class="panel-subblock"><span class="label">Display beim Rätseln anlassen <button type="button" class="sc-info" data-awake-info aria-label="Hinweise zum Display" title="Hinweise" aria-haspopup="dialog">i</button></span><select class="select-control" aria-label="Display beim Rätseln anlassen" onchange="rsAwake.pick(this)">' + opts + '</select>' +
        '<label style="display:' + (own ? 'block' : 'none') + ';margin-top:8px">Minuten (1 bis 1440)<input type="number" class="select-control" inputmode="numeric" min="1" max="1440" step="1" value="' + (own ? v : 15) + '" onchange="rsAwake.own(this)"></label>' +
        '<p class="muted-note">' + (can ? 'Die Zeit zählt ab deiner letzten Eingabe. Auf welchen Seiten sie gilt, steht beim „i“.' + (failed ? ' Gerade hat dein Gerät es abgelehnt.' : '') : 'Dieser Browser kann das Display leider nicht anlassen. Aktualisiere ihn oder dein Gerät.') + ' Gilt nur auf diesem Gerät.</p></div>';
    },
    pick: function (s) {
      var box = s.parentNode.querySelector('label'), own = s.value === 'own';
      box.style.display = own ? 'block' : 'none';
      if (own) this.own(box.querySelector('input')); else set(+s.value);
    },
    own: function (i) { var m = Math.min(1440, Math.max(1, Math.round(+i.value) || 15)); i.value = m; set(m); }
  };
})();
