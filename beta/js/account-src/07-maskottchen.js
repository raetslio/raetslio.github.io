/* Maskottchen antippen: Login-Maskottchen hüpft 1x, die oberen Maskottchen hüpfen 1x (pro Tippen) */
(function () {
  function jg(svg) { var s = svg.querySelector('.rsm-sway'); if (!s) return null; if (s.parentNode.classList && s.parentNode.classList.contains('rsm-jg')) return s.parentNode; var w = document.createElementNS('http://www.w3.org/2000/svg', 'g'); w.setAttribute('class', 'rsm-jg'); s.parentNode.insertBefore(w, s); w.appendChild(s); return w; }
  window.rsmJg = jg;
  function restart(el, cls) { el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls); }
  document.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var card = t.closest('.rs-mascot-card');
    if (card) {
      var g = card.querySelector('.rsm-hi-g'); if (!g) return;
      restart(g, 'rsm-hi-once'); restart(card, 'rsm-card-hop');
      g.addEventListener('animationend', function f() { g.classList.remove('rsm-hi-once'); card.classList.remove('rsm-card-hop'); g.removeEventListener('animationend', f); });
      return;
    }
    var top = t.closest('.rs-mascot-top'); if (!top) return;
    var svg = top.querySelector('svg'); if (!svg) return;
    var w = jg(svg); if (!w) return;
    restart(w, 'rsm-hopg'); svg.classList.remove('rsm-sd-hop'); void svg.getBoundingClientRect(); svg.classList.add('rsm-sd-hop');
    w.addEventListener('animationend', function f() { w.classList.remove('rsm-hopg'); svg.classList.remove('rsm-sd-hop'); w.removeEventListener('animationend', f); });
  });
})();

/* Rätsel gelöst: das obere Maskottchen freut sich (hüpft sanft, Konfetti fällt, Mund offen). Erkennt grüne Erfolgsmeldungen mit „gelöst“ usw., aber nur kurz nach einer Eingabe des Nutzers (nicht beim Laden). */
(function () {
  var lastIn = 0, busy = false, RE = /gelöst|Glückwunsch|Geschafft|erfolgreich gefunden|Ziel erreicht/i;
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (n) { document.addEventListener(n, function () { lastIn = Date.now(); }, true); });
  function celebrate() {
    if (busy || window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var tops = document.querySelectorAll('.rs-mascot-top'); if (!tops.length) return;
    busy = true; var undo = [];
    tops.forEach(function (top) {
      var svg = top.querySelector('svg'); if (!svg || !top.offsetParent) return;
      var mouth = svg.querySelector('.rsm-mouth'), eyes = svg.querySelectorAll('.rsm-eye');
      var d = mouth && mouth.getAttribute('d');
      if (mouth) { mouth.setAttribute('d', 'M56 138Q70 156 84 138Z'); mouth.style.fill = '#27404f'; }
      eyes.forEach(function (e) { e.style.animation = 'none'; e.style.transform = 'translateY(-3px)'; });
      var conf = document.createElement('div'); conf.className = 'rsm-conf'; var C = ['#fff', '#d9946e', '#fff', '#d9946e', '#fff', '#d9946e', '#fff'];
      for (var i = 0; i < 48; i++) { var p = document.createElement('i'); p.style.left = (2 + ((i * 37) % 96)) + '%'; p.style.background = C[i % 7]; p.style.animationDelay = ((i % 7) * 0.17) + 's'; p.style.animationDuration = (1.1 + (i % 5) * 0.15) + 's'; if (i % 3 === 0) { p.style.width = '5px'; p.style.height = '8px'; } conf.appendChild(p); }
      top.appendChild(conf); var w = window.rsmJg(svg); if (w) w.classList.add('rsm-cele'); svg.classList.add('rsm-sd-cele');
      undo.push(function () { if (w) w.classList.remove('rsm-cele'); svg.classList.remove('rsm-sd-cele'); conf.remove(); if (mouth) { mouth.setAttribute('d', d); mouth.style.fill = ''; } eyes.forEach(function (e) { e.style.animation = ''; e.style.transform = ''; }); });
    });
    setTimeout(function () { undo.forEach(function (u) { u(); }); busy = false; }, 4800);
  }
  /* Für common.js: Lösungs-Meldungen nicht als Hinweis oben zeigen, sondern unter dem Maskottchen lassen */
  window.rsIsSolvedMsg = function (el) { return el.classList.contains('success') && RE.test(el.textContent || '') && Date.now() - lastIn < 4000 && !!vis() && shown(el); };
  /* Nur Meldungen der gerade sichtbaren Rätselseite zählen (nicht die ausgeblendeter Rätselarten) */
  function shown(el) { return !!(el && el.offsetParent !== null && !el.classList.contains('rs-toast')); }
  function vis() { var a = document.querySelectorAll('.rs-mascot-top'); for (var i = 0; i < a.length; i++) if (a[i].offsetParent) return a[i]; return null; }
  function moveMsg(b) {
    var top = vis(); if (!top || b._rsMark) return;
    var m = document.createComment('rsm'); b.parentNode.insertBefore(m, b); b._rsMark = m;
    top.parentNode.insertBefore(b, top.nextSibling);
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); top.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
  }
  function unmoveMsg(b) { var m = b._rsMark; if (!m) return; b._rsMark = null; if (m.parentNode) { m.parentNode.insertBefore(b, m); m.remove(); } }
  function scan(el) {
    var b = el && el.closest && el.closest('.feedback-banner'); if (!b) return;
    var ok = b.classList.contains('success') && !b.classList.contains('hidden') && RE.test(b.textContent || '');
    if (!ok) { b._rsSolved = false; unmoveMsg(b); return; }
    if (!shown(b)) { /* alte Meldung einer ausgeblendeten Rätselart: nicht feiern, nicht verschieben, still ausblenden */
      if (!b.classList.contains('rs-toast') && !b._rsMark) b.classList.add('hidden'); return; }
    var now = Date.now(), fresh = now - lastIn < 4000;
    if (b._rsSolved && !(fresh && now - (b._rsAt || 0) > 1500)) return; /* gleiche Meldung erneut nach neuer Eingabe: nochmal feiern */
    b._rsSolved = true; b._rsAt = now;
    if (fresh) { celebrate(); /* Ausnahme: Lösungs-Meldung sitzt unter dem feiernden Maskottchen (Seite scrollt hoch) und verschwindet nach 10 s */
      moveMsg(b); clearTimeout(b._rsH); b._rsH = setTimeout(function () { b.classList.add('hidden'); unmoveMsg(b); }, 10000); }
  }
  new MutationObserver(function (ms) { ms.forEach(function (m) { scan(m.target.nodeType === 3 ? m.target.parentNode : m.target); }); })
    .observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
})();
