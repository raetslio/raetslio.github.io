/* Maskottchen antippen: Login-Maskottchen hüpft 1x, die oberen Maskottchen winken 1x (pro Tippen) */
(function () {
  function restart(el, cls) { el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls); }
  document.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var card = t.closest('.rs-mascot-card');
    if (card) {
      var g = card.querySelector('.rsm-hi-g'); if (!g) return;
      restart(g, 'rsm-hi-once');
      g.addEventListener('animationend', function f() { g.classList.remove('rsm-hi-once'); g.removeEventListener('animationend', f); });
      return;
    }
    var top = t.closest('.rs-mascot-top'); if (!top) return;
    var svg = top.querySelector('svg'); var sway = svg && svg.querySelector('.rsm-sway'); if (!sway) return;
    var arm = svg.querySelector('.rsm-arm-once');
    if (!arm) {
      var ns = 'http://www.w3.org/2000/svg', w = document.createElementNS(ns, 'g');
      w.setAttribute('transform', 'translate(104 118)');
      w.innerHTML = '<g class="rsm-arm-once"><path d="M0 0L26 -8" stroke="#d9946e" stroke-width="11" stroke-linecap="round"/><circle cx="30" cy="-9" r="9" fill="#d9946e"/></g>';
      sway.appendChild(w); arm = w.firstChild;
    }
    restart(arm, 'rsm-waving');
    arm.addEventListener('animationend', function f() { arm.classList.remove('rsm-waving'); arm.removeEventListener('animationend', f); });
  });
})();
