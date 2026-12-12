/* Lieblings-Rätselart: steht unten in der Leiste (statt „Rätslio“), im Menü und auf der Startseite zuerst. Wird mit dem Konto synchronisiert; bei angepasster Leiste (Einstellungen > Darstellung) gilt es nur für Menü und Startseite. */
(function () {
  var KEY = 'rs_fav';
  var NAMES = { raetslio: 'Rätslio', sudoku: 'Sudoku', binoxxo: 'Binoxxo', mauer: 'Zahlenmauer', labyrinth: 'Labyrinth', magic: 'Magisches Quadrat', wortsuche: 'Suchsel', hitori: 'Hitori' };
  function get() { var v = ''; try { v = (window.rsNav && rsNav.getFav && rsNav.getFav()) || localStorage.getItem(KEY) || ''; } catch (e) {} return NAMES[v] ? v : 'raetslio'; }
  function apply() {
    var f = get(); if (f === 'raetslio') f = '';
    // Startseite: Kachel zuerst (innerhalb der Rätselarten-Kacheln)
    var tiles = [].slice.call(document.querySelectorAll('.st-tile'));
    tiles.forEach(function (t) { t.__k = t.getAttribute('data-key'); if (!t.__o) t.__o = t.parentNode; });
    var grid = tiles.length && document.querySelector('.st-tile[data-key="sudoku"]'); grid = grid && grid.parentNode;
    if (grid) {
      var ord = tiles.filter(function (t) { return t.parentNode === grid; });
      if (!grid.__orig) grid.__orig = ord.slice();
      var list = grid.__orig.slice();
      if (f && !(window.rsNav && rsNav.hasOrder())) list.sort(function (a, b) { return (b.__k === f) - (a.__k === f); });
      list.forEach(function (t) { grid.appendChild(t); });
    }
    // Menü links: Tab zuerst unter „Rätselarten“
    var tabs = [].slice.call(document.querySelectorAll('#rs-drawer .nav-tab[id^="tab-"]')).filter(function (b) { return NAMES[b.id.slice(4)] && b.id !== 'tab-raetslio'; });
    if (tabs.length) {
      var par = tabs[0].parentNode;
      if (!par.__orig) par.__orig = tabs.slice();
      var lbl = [].slice.call(par.querySelectorAll('.rs-drawer-label'))[0];
      var l2 = par.__orig.slice(); if (f && !(window.rsNav && rsNav.hasOrder())) l2.sort(function (a, b) { return (b.id === 'tab-' + f) - (a.id === 'tab-' + f); });
      var ref = lbl ? lbl.nextSibling : par.__orig[0];
      l2.forEach(function (b) { par.insertBefore(b, ref); });
    }
    try { if (window.rsNav) rsNav.applyOrder(); } catch (e) {}
    // Untere Leiste: Favorit statt „Rätslio“
    if (window.rsNav && rsNav.hasBar()) return;
    var nav = document.getElementById('rs-appnav'); if (!nav) return;
    var btn = nav.querySelector('button[data-fav], button[data-tab="raetslio"]'); if (!btn) return;
    if (!btn.__o) btn.__o = { html: btn.innerHTML, tab: 'raetslio', click: btn.getAttribute('onclick') };
    if (f) {
      var src = document.querySelector('#tab-' + f + ' svg'), t = document.querySelector('.st-tile[data-key="' + f + '"] svg');
      var svg = (src || t); var sh = svg ? svg.outerHTML : '';
      btn.innerHTML = sh + '<span>' + NAMES[f].replace('Magisches Quadrat', 'Magisch') + '</span>';
      btn.setAttribute('data-tab', f); btn.setAttribute('data-fav', '1'); btn.setAttribute('onclick', "switchMode('" + f + "')");
      btn.setAttribute('aria-label', NAMES[f]);
    } else {
      btn.innerHTML = btn.__o.html; btn.setAttribute('data-tab', 'raetslio'); btn.removeAttribute('data-fav');
      btn.setAttribute('onclick', btn.__o.click); btn.removeAttribute('aria-label');
    }
    try { if (window.RSSTART && RSSTART.render) RSSTART.render(); } catch (e) {}
  }
  function set(v) { try { if (v && NAMES[v] && v !== 'raetslio') localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch (e) {} try { if (window.rsNav && rsNav.setFav) rsNav.setFav(v); } catch (e) {} apply(); }
  window.rsFav = { get: get, set: set, apply: apply, names: NAMES };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply); else apply();
  window.addEventListener('load', apply);
})();
