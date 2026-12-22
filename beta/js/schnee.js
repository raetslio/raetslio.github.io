/* Winterschnee (nur Dunkelmodus): jedes Jahr vom 1.12. bis einschließlich 10.2. (Gerätedatum). Er bleibt auf der unteren Leiste liegen.
   Im Hellmodus ist die Schneeflocke oben durchgestrichen; Antippen wechselt in den Dunkelmodus und schaltet den Schnee ein. */
(function () {
  var now = new Date(), m = now.getMonth() + 1;
  if (!(m === 12 || m === 1 || (m === 2 && now.getDate() <= 10))) return;
  function start() {
    var KEY = 'rs_snow', pref = null, on, c, g, b, F = [], W = 0, H = 0, last = 0, t = 0, raf = 0;
    try { pref = localStorage.getItem(KEY); } catch (e) {}
    on = pref ? pref === '1' : true;
    /* „Bewegung reduzieren“ (Gerät oder Rätslio-Einstellung): Schnee und Schneeflocke komplett ausblenden */
    var mqStill = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    function still() {
      var calm = false;
      try { calm = localStorage.getItem('rs_calm') === '1'; } catch (e) {}
      return !!(mqStill && mqStill.matches) || calm || document.documentElement.classList.contains('rs-calm');
    }
    var st = document.createElement('style');
    st.textContent = '#rs-snow{position:fixed;left:0;top:0;pointer-events:none;z-index:2147483000}'
      + '#rs-snowbtn{width:40px;height:40px;flex:none;padding:8px;border:0;background:none;color:inherit;cursor:pointer}'
      + '#rs-snowbtn.rs-snow-fix{position:fixed;top:calc(env(safe-area-inset-top,0px) + 10px);right:10px;z-index:2147483001}'
      + 'html.rs-beta #rs-snowbtn.rs-snow-fix{top:calc(env(safe-area-inset-top,0px) + 44px)}'
      + '#rs-snowcap{position:absolute;pointer-events:none;z-index:5;margin:0}'
      + '.rs-appnav.rs-snowy{overflow:visible!important}'
      + '@media print{#rs-snowcap{display:none!important}}'
      + '@media print{#rs-snow,#rs-snowbtn{display:none!important}}';
    document.head.appendChild(st);
    c = document.createElement('canvas'); c.id = 'rs-snow'; c.setAttribute('aria-hidden', 'true');
    g = c.getContext('2d');
    b = document.createElement('button'); b.type = 'button'; b.id = 'rs-snowbtn';
    document.body.appendChild(c);

    function flake(y) {
      var z = Math.random();
      return { x: Math.random() * W, y: y === undefined ? Math.random() * H : y, r: .7 + z * z * 1.5, v: 18 + z * 30 + Math.random() * 8, k: Math.random() * 6 | 0, w: (Math.random() - .5) * 1.6,
        a: 6 + Math.random() * 16, f: .5 + Math.random() * 1.1, p: Math.random() * 7, o: .5 + z * .45 };
    }
    function size() {
      var d = window.devicePixelRatio || 1;
      W = window.innerWidth; H = window.innerHeight;
      c.width = W * d; c.height = H * d; c.style.width = W + 'px'; c.style.height = H + 'px';
      g.setTransform(d, 0, 0, d, 0, 0);
      var n = Math.min(240, Math.max(60, Math.round(W * H / 2667)));
      while (F.length < n) F.push(flake());
      F.length = n;
    }

    /* liegender Schnee wie bei Claude: glatte Sichel auf der Oberkante, spitze Enden auf den Rundungen */
    var age = 0, cc = document.createElement('canvas'), cg = cc.getContext('2d');
    cc.id = 'rs-snowcap'; cc.setAttribute('aria-hidden', 'true');
    function geo() {
      var n = document.getElementById('rs-appnav'); if (!n || !n.getClientRects().length) return null;
      var r = n.getBoundingClientRect();
      return { n: n, r: r, R: Math.min(parseFloat(getComputedStyle(n).borderTopLeftRadius) || 0, r.height / 2) };
    }
    function topY(q, x) { var d = Math.min(x - q.r.left, q.r.right - x); return d < q.R ? q.r.top + q.R - Math.sqrt(Math.max(0, q.R * q.R - (q.R - d) * (q.R - d))) : q.r.top; }
    function cap(q) {
      /* eigene Fläche IN der Leiste, damit die Decke beim Überscrollen (iPhone) fest mitwandert */
      var n = q.n, P = 12, d = window.devicePixelRatio || 1, w = q.r.width, h = q.R + P;
      if (cc.parentNode !== n) n.appendChild(cc);
      n.classList.add('rs-snowy');
      cc.style.left = -n.clientLeft + 'px'; cc.style.top = (-n.clientTop - P) + 'px'; cc.style.width = w + 'px'; cc.style.height = h + 'px';
      if (cc.width !== Math.round(w * d) || cc.height !== Math.round(h * d)) { cc.width = Math.round(w * d); cc.height = Math.round(h * d); }
      cg.setTransform(d, 0, 0, d, 0, 0); cg.clearRect(0, 0, w, h);
      var r = { left: 0, right: w, top: P }, R = q.R, a0 = .2, pts = [], i, a, T = 1.2 + 5.8 * (1 - Math.exp(-age / 9));
      for (i = 0; i <= 24; i++) { a = a0 + (Math.PI / 2 - a0) * i / 24; pts.push([r.left + R - R * Math.cos(a), r.top + R - R * Math.sin(a), -Math.cos(a), -Math.sin(a)]); }
      for (var x = r.left + R + 3; x < r.right - R; x += 3) pts.push([x, r.top, 0, -1]);
      for (i = 24; i >= 0; i--) { a = a0 + (Math.PI / 2 - a0) * i / 24; pts.push([r.right - R + R * Math.cos(a), r.top + R - R * Math.sin(a), Math.cos(a), -Math.sin(a)]); }
      var len = [0]; for (i = 1; i < pts.length; i++) len[i] = len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      var L = len[len.length - 1];
      cg.beginPath();
      pts.forEach(function (p, i) {
        var s = len[i], e = Math.min(1, Math.min(s, L - s) / (R * 1.15)), k = Math.sin(e * Math.PI / 2);
        var w = 1 + .09 * Math.sin(s / 23) + .06 * Math.sin(s / 9.5 + 2) + .04 * Math.sin(s / 51 + 1);
        var h = T * k * w;
        cg.lineTo(p[0] + p[2] * h * .6, p[1] + p[3] * h);
      });
      for (i = pts.length - 1; i >= 0; i--) cg.lineTo(pts[i][0], pts[i][1] + .8);
      cg.closePath();
      cg.fillStyle = '#e9eaeb'; cg.fill();
    }
    /* je 6 unregelmäßige Flocken (kleine Kristallklumpen) einmal vorzeichnen */
    var rgb = '255,255,255', soft = [0, 1, 2, 3, 4, 5].map(function () {
        var k = document.createElement('canvas'); k.width = k.height = 48;
        var x = k.getContext('2d');
        for (var i = 0; i < 7; i++) {
          var a = Math.random() * 6.28, q = i ? 4 + Math.random() * 10 : 0, px = 24 + Math.cos(a) * q, py = 24 + Math.sin(a) * q * .8;
          var rr = i ? 4 + Math.random() * 6 : 12, gr = x.createRadialGradient(px, py, 0, px, py, rr);
          gr.addColorStop(0, 'rgba(' + rgb + ',1)'); gr.addColorStop(.6, 'rgba(' + rgb + ',.85)'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
          x.fillStyle = gr; x.fillRect(px - rr, py - rr, rr * 2, rr * 2);
        }
        return k;
    });
    function tick(ms) {
      var dt = Math.min(.05, (ms - (last || ms)) / 1000); last = ms; t += dt;
      var wind = 5 * Math.sin(t * .23) + 3 * Math.sin(t * .61);
      g.clearRect(0, 0, W, H);
      var q = geo();
      if (q) age += dt;
      for (var i = 0; i < F.length; i++) {
        var f = F[i];
        f.y += f.v * dt;
        f.x = (f.x + (Math.sin(t * f.f + f.p) * f.a + Math.sin(t * f.f * 2.7 + f.p * 3) * f.a * .35 + wind) * dt + W) % W;
        if (q && f.x > q.r.left + 3 && f.x < q.r.right - 3 && f.y > topY(q, f.x) - 3 && f.y < topY(q, f.x) + 9) f = F[i] = flake(-5);
        if (f.y > H + 4) f = F[i] = flake(-5);
        g.globalAlpha = f.o; var d = f.r * 4.6; g.save(); g.translate(f.x, f.y); g.rotate(t * f.w + f.p); g.drawImage(soft[f.k], -d / 2, -d / 2, d, d); g.restore();
      }
      if (q) cap(q);
      raf = requestAnimationFrame(tick);
    }
    /* dunkel = Seitenhintergrund ist dunkel (gilt für gewählte Darstellung und Geräteeinstellung) */
    function isDark() {
      var els = [document.body, document.documentElement];
      for (var i = 0; i < els.length; i++) {
        var v = (getComputedStyle(els[i]).backgroundColor.match(/[\d.]+/g) || []).map(Number);
        if (v.length >= 3 && v[3] !== 0) return (v[0] + v[1] + v[2]) / (getComputedStyle(els[i]).backgroundColor.indexOf('color(') === 0 ? 3 / 255 : 3) < 110;
      }
      return document.documentElement.getAttribute('data-theme') === 'dark';
    }
    /* Seiten ohne umschaltbare Darstellung zeigen im Hellen keinen Knopf */
    var canSwitch = typeof window.applyTheme === 'function' || Array.prototype.some.call(document.scripts, function (x) { return x.textContent.indexOf('data-theme') > -1; });
    function goDark() {
      if (typeof window.applyTheme === 'function' && typeof appState !== 'undefined') {
        applyTheme('dark');
        if (typeof schedulePersist === 'function') schedulePersist();
      } else {
        document.documentElement.setAttribute('data-theme', 'dark');
        try { localStorage.setItem('rs_theme', 'dark'); } catch (e) {}
      }
    }
    var shown = null;
    function state() { return [on, isDark(), still()].join(); }
    function sync() { if (state() !== shown) apply(); }
    function apply() {
      cancelAnimationFrame(raf); last = 0;
      var dark = isDark(), calm = still(), active = on && dark && !calm;
      shown = state();
      b.style.display = !calm && (dark || canSwitch) ? '' : 'none';
      c.style.display = active ? '' : 'none';
      if (!active) { cc.remove(); var nv = document.getElementById('rs-appnav'); if (nv) nv.classList.remove('rs-snowy'); }
      if (active) raf = requestAnimationFrame(tick);
      var label = active ? 'Schnee ausschalten' : 'Schnee einschalten';
      b.setAttribute('aria-label', label); b.title = label; b.setAttribute('aria-pressed', String(active));
      b.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5M3 10.8l3.6-1.3-.7-3.8M21 13.2l-3.6 1.3.7 3.8M3 13.2l3.6 1.3-.7 3.8M21 10.8l-3.6-1.3.7-3.8"/>'
        + (active ? '' : '<path d="M4 3l16 18" stroke-width="2.4"/>') + '</svg>';
    }
    /* Knopf in die Kopfzeile (links neben den Drucker), ohne sichtbare Kopfzeile fest oben rechts */
    function place() {
      var h = document.querySelector('header.site-header .header-controls');
      var inHead = !!(h && h.parentNode.getClientRects().length && !document.body.classList.contains('rs-login') && !document.body.classList.contains('rs-konto'));
      var host = inHead ? h : document.body;
      if (b.parentNode !== host) host.insertBefore(b, inHead ? h.firstChild : null);
      b.classList.toggle('rs-snow-fix', !inHead);
    }
    b.addEventListener('click', function () {
      if (isDark()) on = !on; else { on = true; goDark(); }
      try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {}
      apply();
    });
    var queued = false;
    new MutationObserver(function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () { queued = false; place(); });
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', size);
    new MutationObserver(function () { setTimeout(sync, 0); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    if (mqStill && mqStill.addEventListener) mqStill.addEventListener('change', sync);
    if (window.matchMedia) { var mq = matchMedia('(prefers-color-scheme: dark)'); if (mq.addEventListener) mq.addEventListener('change', function () { setTimeout(sync, 50); }); }
    window.addEventListener('load', sync); setTimeout(sync, 600);
    size(); place(); apply();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
