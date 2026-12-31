/* Display beim Rätseln anlassen (Screen Wake Lock): an oder deaktiviert. Gilt pro Gerät. */
'use strict';
(function () {
  var KEY = 'rs_awake', mem = null, lock = null, busy = false, failed = false;
  var can = !!(navigator.wakeLock && navigator.wakeLock.request);
  function get() { var v = mem; try { var s = localStorage.getItem(KEY); if (s !== null) v = s; } catch (e) {} return v !== '0'; }
  function set(v) { mem = v; try { localStorage.setItem(KEY, v); } catch (e) {} tick(); }
  /* Nur auf Rätsel-Seiten, bei Lösen, im Rätselheft und in der Druckvorschau */
  var WHERE = ['sudoku', 'wortsuche', 'binoxxo', 'raetslio', 'hitori', 'magic', 'mauer', 'labyrinth', 'escape', 'loesen', 'heft'];
  function puzzling() {
    if (document.body.classList.contains('rs-konto') || document.querySelector('#acct-modal[data-open="true"]')) return false; /* Einstellungen */
    if (document.querySelector('#print-modal[data-open="true"]')) return true;
    return WHERE.some(function (w) { var v = document.getElementById('view-' + w); return !!v && v.getClientRects().length > 0; });
  }
  function wanted() { return can && get() && !document.hidden && puzzling(); }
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
  function act() { tick(); }
  ['pointerdown', 'pointerup', 'keydown', 'input', 'touchstart', 'click'].forEach(function (n) { document.addEventListener(n, act, { capture: true, passive: true }); });
  document.addEventListener('visibilitychange', function () { tick(); });
  setInterval(tick, 2000);

  function info(from) {
    var m = document.createElement('div');
    m.id = 'sc-info-card'; m.className = 'modal-backdrop rs-confirm'; m.setAttribute('data-open', 'true');
    m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'awake-info-t');
    m.innerHTML = '<div class="modal-card"><button type="button" class="sc-info-x" aria-label="Schließen">×</button><h2 id="awake-info-t" class="section-title">Hinweise</h2>'
      + '<p>„Display geht nie aus“ gilt auf diesen Seiten: alle Rätsel-Seiten (Rätslio, Sudoku, Binoxxo, Zahlenmauer, Labyrinth, Magisches Quadrat, Suchsel, Hitori, Escape), Lösen, Rätselheft und Druckvorschau. Nicht auf Start, Verlauf, Support oder in den Einstellungen.</p>'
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
      var on = get();
      return '<div class="panel-subblock"><span class="label">Display beim Rätseln <button type="button" class="sc-info" data-awake-info aria-label="Hinweise zum Display" title="Hinweise" aria-haspopup="dialog">i</button></span>' +
        '<select class="select-control" aria-label="Display beim Rätseln" onchange="rsAwake.pick(this)"><option value="1"' + (on ? ' selected' : '') + '>Display geht nie aus</option><option value="0"' + (on ? '' : ' selected') + '>Deaktiviert</option></select>' +
        '<p class="muted-note">' + (can ? (failed ? 'Gerade hat dein Gerät es abgelehnt. ' : '') : 'Dieser Browser kann das Display leider nicht anlassen. ') + 'Gilt nur auf diesem Gerät.</p></div>';
    },
    pick: function (s) { set(s.value); }
  };
})();
