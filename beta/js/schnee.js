/* Winterschnee: fällt jedes Jahr vom 1.12. bis einschließlich 10.2. (Gerätedatum), ohne liegenzubleiben. Ausschalten über die Schneeflocke oben. */
(function () {
  var now = new Date(), m = now.getMonth() + 1;
  if (!(m === 12 || m === 1 || (m === 2 && now.getDate() <= 10))) return;
  function start() {
    var KEY = 'rs_snow', pref = null, on, c, g, b, F = [], W = 0, H = 0, last = 0, t = 0, raf = 0;
    try { pref = localStorage.getItem(KEY); } catch (e) {}
    /* Ohne eigene Wahl bleibt der Schnee bei „Bewegung reduzieren“ aus */
    on = pref ? pref === '1' : !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    var st = document.createElement('style');
    st.textContent = '#rs-snow{position:fixed;left:0;top:0;pointer-events:none;z-index:2147483000}'
      + '#rs-snowbtn{width:40px;height:40px;flex:none;padding:8px;border:0;background:none;color:inherit;cursor:pointer}'
      + '#rs-snowbtn.rs-snow-fix{position:fixed;top:calc(env(safe-area-inset-top,0px) + 10px);right:10px;z-index:2147483001}'
      + 'html.rs-beta #rs-snowbtn.rs-snow-fix{top:calc(env(safe-area-inset-top,0px) + 44px)}'
      + '@media print{#rs-snow,#rs-snowbtn{display:none!important}}';
    document.head.appendChild(st);
    c = document.createElement('canvas'); c.id = 'rs-snow'; c.setAttribute('aria-hidden', 'true');
    g = c.getContext('2d');
    b = document.createElement('button'); b.type = 'button'; b.id = 'rs-snowbtn';
    document.body.appendChild(c);

    function flake(y) {
      var z = Math.random();
      return { x: Math.random() * W, y: y === undefined ? Math.random() * H : y, r: .5 + z * 1.2, v: 16 + z * 30 + Math.random() * 6,
        a: 6 + Math.random() * 16, f: .5 + Math.random() * 1.1, p: Math.random() * 7, o: .35 + z * .55 };
    }
    function size() {
      var d = window.devicePixelRatio || 1;
      W = window.innerWidth; H = window.innerHeight;
      c.width = W * d; c.height = H * d; c.style.width = W + 'px'; c.style.height = H + 'px';
      g.setTransform(d, 0, 0, d, 0, 0);
      var n = Math.min(160, Math.max(40, Math.round(W * H / 6000)));
      while (F.length < n) F.push(flake());
      F.length = n;
    }
    function tick(ms) {
      var dt = Math.min(.05, (ms - (last || ms)) / 1000); last = ms; t += dt;
      var wind = 5 * Math.sin(t * .23) + 3 * Math.sin(t * .61);
      g.clearRect(0, 0, W, H);
      g.fillStyle = document.documentElement.getAttribute('data-theme') === 'dark' ? '#fff' : '#9db4c8';
      for (var i = 0; i < F.length; i++) {
        var f = F[i];
        f.y += f.v * dt;
        f.x = (f.x + (Math.sin(t * f.f + f.p) * f.a + wind) * dt + W) % W;
        if (f.y > H + 4) f = F[i] = flake(-5);
        g.globalAlpha = f.o; g.beginPath(); g.arc(f.x, f.y, f.r, 0, 7); g.fill();
      }
      raf = requestAnimationFrame(tick);
    }
    function apply() {
      cancelAnimationFrame(raf); last = 0;
      c.style.display = on ? '' : 'none';
      if (on) raf = requestAnimationFrame(tick);
      var label = on ? 'Schnee ausschalten' : 'Schnee einschalten';
      b.setAttribute('aria-label', label); b.title = label; b.setAttribute('aria-pressed', String(on));
      b.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5M3 10.8l3.6-1.3-.7-3.8M21 13.2l-3.6 1.3.7 3.8M3 13.2l3.6 1.3-.7 3.8M21 10.8l-3.6-1.3.7-3.8"/>'
        + (on ? '' : '<path d="M4 3l16 18" stroke-width="2.4"/>') + '</svg>';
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
      on = !on;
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
    size(); place(); apply();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
