/* Winterschnee (nur Dunkelmodus): jedes Jahr vom 1.12. bis einschließlich 10.2. (Gerätedatum). Er bleibt auf der unteren Leiste liegen.
   Im Hellmodus ist die Schneeflocke oben durchgestrichen; Antippen wechselt in den Dunkelmodus und schaltet den Schnee ein. */
(function () {
  var now = new Date(), m = now.getMonth() + 1;
  if (!(m === 12 || m === 1 || (m === 2 && now.getDate() <= 10))) return;
  function start() {
    var KEY = 'rs_snow', pref = null, on, c, g, b, F = [], B = [], W = 0, H = 0, last = 0, t = 0, raf = 0;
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
      + 'body.rs-menu-open #rs-snowbtn.rs-snow-fix{z-index:80}' /* unter dem Menü links */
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
      return { x: Math.random() * W, y: y === undefined ? Math.random() * H : y, r: .9 + z * z * 1.7, v: 18 + z * 30 + Math.random() * 8, k: Math.random() * 6 | 0, w: (Math.random() - .5) * 1.6,
        a: 6 + Math.random() * 16, f: .5 + Math.random() * 1.1, p: Math.random() * 7, o: .5 + z * .45 };
    }
    function size() {
      var d = window.devicePixelRatio || 1;
      var de = document.documentElement; W = de.clientWidth || window.innerWidth; /* innerWidth schrumpft beim Zoomen */ H = Math.max(de.clientHeight, window.innerHeight, (window.screen && window.screen.height) || 0);
      c.width = Math.round(W * d); c.height = Math.round(H * d); c.style.width = c.width / d + 'px'; c.style.height = c.height / d + 'px'; /* genau 1 Bildpunkt je Gerätepixel */
      g.setTransform(d, 0, 0, d, 0, 0);
      var n = Math.min(110, Math.max(28, Math.round(W * H / 6000)));
      while (F.length < n) F.push(flake());
      F.length = n;
    }

    /* fester Schneehaufen auf der unteren Leiste: runde, unterschiedlich hohe Hügel; er wächst nicht */
    var h = new Float32Array(0);
    var cc = document.createElement('canvas'), cg = cc.getContext('2d');
    cc.id = 'rs-snowcap'; cc.setAttribute('aria-hidden', 'true');
    function fit(q) {
      var w = Math.ceil(q.r.width) + 1;
      if (w === h.length) return;
      h = new Float32Array(w);
      for (var i = 0; i < w; i++) {
        /* überall ähnlich viel Schnee, nur kleine, unregelmäßige Hügel */
        var y = 8.5 + 1.6 * Math.sin(i / 14 + .6) + 1.1 * Math.sin(i / 7.3 + 2) + .9 * Math.sin(i / 31 + 4);
        /* läuft erst kurz vor den Enden aus */
        var e = Math.max(0, Math.min(1, (Math.min(i, w - 1 - i) - 3) / (q.R * .9)));
        h[i] = y * Math.sin(e * Math.PI / 2);
      }
    }
    function geo() {
      var n = document.getElementById('rs-appnav'); if (!n || !n.getClientRects().length) return null;
      /* Leiste relativ zur Zeichenfläche messen: stimmt auch beim Zoomen */
      var a = n.getBoundingClientRect(), o = c.getBoundingClientRect(), r = { left: a.left - o.left, right: a.right - o.left, top: a.top - o.top, bottom: a.bottom - o.top, width: a.width, height: a.height };
      return { n: n, r: r, R: Math.min(parseFloat(getComputedStyle(n).borderTopLeftRadius) || 0, r.height / 2) };
    }
    function topY(q, x) { var d = Math.min(x - q.r.left, q.r.right - x); return d < q.R ? q.r.top + q.R - Math.sqrt(Math.max(0, q.R * q.R - (q.R - d) * (q.R - d))) : q.r.top; }
    function cap(q) {
      var n = q.n, P = 24, d = window.devicePixelRatio || 1, w = q.r.width, ch = q.R + P;
      if (cc.parentNode !== n) n.appendChild(cc);
      n.classList.add('rs-snowy');
      cc.style.left = -n.clientLeft + 'px'; cc.style.top = (-n.clientTop - P) + 'px'; cc.style.width = Math.round(w * d) / d + 'px'; cc.style.height = Math.round(ch * d) / d + 'px';
      if (cc.width !== Math.round(w * d) || cc.height !== Math.round(ch * d)) { cc.width = Math.round(w * d); cc.height = Math.round(ch * d); }
      cg.setTransform(d, 0, 0, d, 0, 0); cg.clearRect(0, 0, w, ch);
      var loc = { r: { left: 0, right: w, top: P }, R: q.R }, N = h.length, i;
      var gr = cg.createLinearGradient(0, P - 14, 0, P + 9);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(.75, '#f7fafd'); gr.addColorStop(1, '#dce7f2');
      cg.fillStyle = gr; cg.beginPath();
      for (i = 3; i < N - 3; i++) cg.lineTo(i, topY(loc, i) - h[i]);
      /* Unterkante hängt ungleichmäßig leicht über den Rand */
      for (i = N - 4; i >= 3; i--) {
        var e = Math.max(0, Math.min(1, (Math.min(i, N - 1 - i) - q.R * .8) / 26));
        cg.lineTo(i, topY(loc, i) + .8 + e * (1.6 + 2.6 * Math.pow(Math.max(0, Math.sin(i / 17 + 1) * Math.sin(i / 41 + 2)), .6) + 1.2 * Math.max(0, Math.sin(i / 7.5))));
      }
      cg.closePath(); cg.fill();
    }
    /* je 6 unregelmäßige Flocken (kleine Kristallklumpen) einmal vorzeichnen */
    /* Anmeldeseite (auch als Karte): nie Schnee, kein Schneeflocken-Knopf */
    var loginOnly = /\/login\/?(index\.html)?$/.test(location.pathname);
    var rgb = '255,255,255', soft = [0, 1, 2, 3, 4, 5].map(function () {
        var k = document.createElement('canvas'); k.width = k.height = 48;
        var x = k.getContext('2d');
        for (var i = 0; i < 7; i++) {
          var a = Math.random() * 6.28, q = i ? 4 + Math.random() * 10 : 0, px = 24 + Math.cos(a) * q, py = 24 + Math.sin(a) * q * .8;
          var rr = i ? 3 + Math.random() * 4.5 : 9;
          x.fillStyle = 'rgb(' + rgb + ')'; x.beginPath(); x.arc(px, py, rr, 0, 6.2832); x.fill(); /* harte Kante statt Verlauf, damit die Flocken scharf sind */
        }
        return k;
    });
    function tick(ms) {
      var dt = Math.min(.05, (ms - (last || ms)) / 1000); last = ms; t += dt;
      var wind = 5 * Math.sin(t * .23) + 3 * Math.sin(t * .61);
      g.clearRect(0, 0, W, H);
      var q = geo();
      if (q) fit(q);
      for (var i = 0; i < F.length; i++) {
        var f = F[i];
        var py = f.y;
        f.y += f.v * dt;
        f.x = (f.x + (Math.sin(t * f.f + f.p) * f.a + Math.sin(t * f.f * 2.7 + f.p * 3) * f.a * .35 + wind) * dt + W) % W;
        /* wer die Leiste berührt, bleibt dort liegen und fliegt nicht weiter */
        if (q && f.x >= q.r.left && f.x <= q.r.right && f.y < q.r.bottom) {
          var lx = Math.round(f.x - q.r.left);
          if (f.y >= topY(q, f.x) - (h[lx] || 0)) {
            f = F[i] = flake(-5);
          }
        }
        if (f.y > H + 4) f = F[i] = flake(-5);
        g.globalAlpha = f.o; var d = f.r * 4.6; g.save(); g.translate(f.x, f.y); g.rotate(t * f.w + f.p); g.drawImage(soft[f.k], -d / 2, -d / 2, d, d); g.restore();
      }
      if (q) {
        cap(q);
        /* Fläche der Leiste freiräumen: Flocken liegen nie über ihr */
        var l = q.r.left, rt = q.r.right, tp = q.r.top, bt = q.r.bottom, R = q.R;
        g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.beginPath();
        g.moveTo(l + R, tp); g.arcTo(rt, tp, rt, bt, R); g.arcTo(rt, bt, l, bt, R); g.arcTo(l, bt, l, tp, R); g.arcTo(l, tp, rt, tp, R); g.fill();
        g.globalCompositeOperation = 'source-over';
        /* unter der Leiste schneit es weiter: eigene Flocken, die hinter der Leiste hervorkommen */
        var low = q.r.bottom, m = H - low > 8 ? Math.round(W * (H - low) / 6000) : 0;
        while (B.length < m) B.push(flake(low + Math.random() * (H - low)));
        B.length = m;
        for (var j = 0; j < m; j++) {
          var u = B[j];
          u.y += u.v * dt; u.x = (u.x + (Math.sin(t * u.f + u.p) * u.a + wind) * dt + W) % W;
          if (u.y > H + 4) u = B[j] = flake(low);
          var du = u.r * 4.6; g.globalAlpha = u.o; g.drawImage(soft[u.k], u.x - du / 2, u.y - du / 2, du, du);
        }
      }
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
      var dark = isDark(), calm = still(), active = !loginOnly && on && dark && !calm;
      shown = state();
      b.style.display = !loginOnly && !calm && (dark || canSwitch) ? '' : 'none';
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
