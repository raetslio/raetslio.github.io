/* Update-Prüfung: fragt jede Minute die Version in Supabase ab. Ist sie neuer als diese Seite, deckt ein schlafendes Pünktchen alles ab.
   Wartet, bis der Nutzer gerade nichts tippt/spielt (30 s Ruhe), spätestens aber 5 Minuten. Knopf lädt den neuesten Stand (Cache leeren). */
(function () {
  var URL_ = 'https://dnhjzlnbuqmyqgjxxygx.supabase.co/functions/v1/version', KEY = 'sb_publishable_BrUErzbAbLbrL2LXEPBiuQ_1ijwQtWQ';
  var found = '', since = 0, lastAct = 0, de = document.documentElement;
  ['pointerdown', 'keydown', 'input', 'touchstart'].forEach(function (e) { window.addEventListener(e, function () { lastAct = Date.now(); }, { passive: true, capture: true }); });
  function num(v) { var p = String(v || '').split('.'); return (+p[0] || 0) * 1e6 + (+p[1] || 0) * 1e3 + (+p[2] || 0); }
  function typing() { var a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || !!(a && a.isContentEditable); }
  function show() {
    if (document.getElementById('rs-sleep') || !document.body) return;
    var d = document.createElement('div'); d.id = 'rs-sleep'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-labelledby', 'rs-sleep-t');
    d.innerHTML = '<svg viewBox="0 0 140 180" aria-hidden="true"><defs><radialGradient id="rssl-g" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#f0b690"/><stop offset="1" stop-color="#d9946e"/></radialGradient></defs><ellipse class="gs" cx="70" cy="172" rx="30" ry="5"/><g class="body"><path class="hk" d="M38 44C38 22 54 12 70 12C86 12 100 23 100 39C100 58 82 64 74 74C70 80 70 86 70 94"/><circle cx="70" cy="128" r="38" fill="url(#rssl-g)"/><ellipse cx="54" cy="108" rx="10" ry="5" fill="#fff" opacity=".35"/><path class="lid" d="M49 124q9 7 18 0"/><path class="lid" d="M73 124q9 7 18 0"/><ellipse class="m" cx="70" cy="146" rx="4" ry="3"/></g><text class="z" x="104" y="96" font-size="16">z</text><text class="z z2" x="112" y="80" font-size="20">z</text><text class="z z3" x="120" y="62" font-size="24">Z</text></svg><div class="t" id="rs-sleep-t">Pünktchen ist eingeschlafen</div><div class="s">Es gibt eine neuere Version von Rätslio. Tippe auf den Knopf, um sie zu laden.</div><button type="button" class="btn btn-primary">Neueste Version laden</button>';
    var b = d.querySelector('button');
    b.addEventListener('click', function () {
      b.disabled = true; b.textContent = 'Lädt …';
      var go = function () { try { var u = new URL(location.href); u.searchParams.set('_u', Date.now()); location.replace(u.toString()); } catch (e) { location.reload(); } };
      var jobs = [];
      try { if (window.caches) jobs.push(caches.keys().then(function (k) { return Promise.all(k.map(function (n) { return caches.delete(n); })); })); } catch (e) {}
      try { if (navigator.serviceWorker) jobs.push(navigator.serviceWorker.getRegistrations().then(function (r) { return Promise.all(r.map(function (x) { return x.unregister(); })); })); } catch (e) {}
      Promise.all(jobs).then(go, go); setTimeout(go, 4000);
    });
    document.body.appendChild(d); de.classList.add('rs-sleep');
  }
  function tick() {
    if (!found || de.classList.contains('rs-sleep')) return;
    if (!since) since = Date.now();
    var calm = Date.now() - lastAct > 30000 && !typing();
    if (calm || Date.now() - since > 300000) show();
  }
  function check() {
    if (de.classList.contains('rs-sleep') || !window.RS_VERSION) return;
    fetch(URL_ + '?t=' + Date.now(), { method: 'POST', cache: 'no-store', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: '{}' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j && j.ok && num(j.version) > num(window.RS_VERSION)) { found = j.version; } tick(); })
      .catch(function () {});
  }
  setInterval(check, 60000); setInterval(tick, 5000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
  window.addEventListener('online', check);
  setTimeout(check, 4000);
})();
