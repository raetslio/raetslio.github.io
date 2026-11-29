/* ======================================================================
   Raster-Zoom für alle Rätselarten (oben über dem Spielfeld)
   Sudoku und Suchsel haben ihren eigenen Regler; hier bekommen Binoxxo, Labyrinth, Hitori,
   Magisches Quadrat, Zahlenmauer und Rätslio denselben Regler (60 bis 200 %, je Rätselart gemerkt).
   Das Spielfeld wird mit CSS „zoom“ vergrößert und liegt in einem Rahmen, der bei Bedarf scrollt.
   ====================================================================== */
'use strict';
(function () {
  var VIEWS = { binoxxo: '.bx-wrap', labyrinth: '#mz-wrap', hitori: '.nx-wrap', magic: '.nx-wrap', mauer: '#mw-wrap', raetslio: '#rl-board' };
  function load(k) { try { var v = +localStorage.getItem('rs_zoom_' + k); return v >= 60 && v <= 200 ? v : 100; } catch (e) { return 100; } }
  function save(k, v) { try { localStorage.setItem('rs_zoom_' + k, String(v)); } catch (e) {} }
  Object.keys(VIEWS).forEach(function (k) {
    var view = document.getElementById('view-' + k); if (!view) return;
    var board = view.querySelector(VIEWS[k]), top = view.querySelector('.board-topbar'); if (!board || !top) return;
    var box = document.createElement('div'); box.className = 'rs-zoomscroll'; board.parentNode.insertBefore(box, board); box.appendChild(board);
    var bar = document.createElement('div'); bar.className = 'zoom-bar rs-zoombar';
    var id = 'zoom-' + k;
    bar.innerHTML = '<label for="' + id + '">Raster-Zoom:</label><input id="' + id + '" type="range" min="60" max="200" step="10" value="100"><span class="stat-pill" id="' + id + '-val">100 %</span>';
    top.parentNode.insertBefore(bar, top.nextSibling);
    var sl = bar.querySelector('input'), val = bar.querySelector('span');
    function apply(v) { board.style.zoom = v === 100 ? '' : String(v / 100); val.textContent = v + ' %'; sl.value = String(v); box.classList.toggle('rs-zoomed', v !== 100); }
    sl.addEventListener('input', function () { var v = +sl.value; apply(v); save(k, v); });
    val.title = 'Zurück auf 100 %'; val.addEventListener('dblclick', function () { apply(100); save(k, 100); });
    apply(load(k));
  });
})();
