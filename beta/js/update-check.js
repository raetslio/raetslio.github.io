/* Update-Prüfung (manuell): Die Seite aktualisiert sich NICHT von selbst. Unter Einstellungen > Version gibt es zwei Knöpfe: „Nach Update suchen“ und „Jetzt aktualisieren“.
   Einmal pro Woche wird automatisch geprüft und gemerkt, seit wann eine neuere Version bekannt ist. Erst wenn das 14 Tage her ist, schläft das Pünktchen ein (Vollbild mit Knopf). */
(function () {
  var URL_ = 'https://dnhjzlnbuqmyqgjxxygx.supabase.co/functions/v1/version', KEY = 'sb_publishable_BrUErzbAbLbrL2LXEPBiuQ_1ijwQtWQ';
  var found = '', de = document.documentElement, LS = 'rs_upd_seen', LC = 'rs_upd_last', WAIT = 14 * 864e5;
  function num(v) { var p = String(v || '').split('.'); return (+p[0] || 0) * 1e6 + (+p[1] || 0) * 1e3 + (+p[2] || 0); }
  /* Holt alle wichtigen Dateien ausdrücklich frisch vom Server (am Zwischenspeicher des Browsers vorbei), leert die App-Speicher und lädt neu. */
  function refresh() {
    var go = function () { try { var u = new URL(location.href); u.searchParams.set('_u', Date.now()); location.replace(u.toString()); } catch (e) { location.reload(); } };
    var done = false, fin = function () { if (!done) { done = true; go(); } };
    setTimeout(fin, 8000);
    var urls = [location.href, '/beta/app-body.html'];
    try { Array.prototype.forEach.call(document.querySelectorAll('link[rel=stylesheet][href]'), function (l) { urls.push(l.href); }); } catch (e) {}
    var fresh = function (u) { return fetch(u, { cache: 'reload' }).then(function (r) { return r.ok && /app-body\.html/.test(u) ? r.text() : ''; }).catch(function () { return ''; }); };
    var step = Promise.resolve();
    try { if (navigator.serviceWorker) step = navigator.serviceWorker.getRegistrations().then(function (r) { return Promise.all(r.map(function (x) { return x.unregister(); })); }).catch(function () {}); } catch (e) {}
    step = step.then(function () { try { if (window.caches) return caches.keys().then(function (k) { return Promise.all(k.map(function (n) { return caches.delete(n); })); }); } catch (e) {} }).catch(function () {});
    step.then(function () { return Promise.all(urls.map(fresh)); }).then(function (res) {
      var html = res.filter(Boolean)[0] || '', re = /<script[^>]+src="([^"]+)"/g, m, js = [];
      while ((m = re.exec(html))) js.push(m[1]);
      return Promise.all(js.map(function (u) { return fetch(u, { cache: 'reload' }).catch(function () {}); }));
    }).then(fin, fin);
  }
  function show() {
    if (document.getElementById('rs-sleep')) return;
    var d = document.createElement('div'); d.id = 'rs-sleep'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-labelledby', 'rs-sleep-t');
    d.innerHTML = '<svg viewBox="0 0 140 180" aria-hidden="true"><defs><radialGradient id="rssl-g" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#f0b690"/><stop offset="1" stop-color="#d9946e"/></radialGradient></defs><ellipse class="gs" cx="70" cy="172" rx="30" ry="5"/><g class="body"><path class="hk" d="M38 44C38 22 54 12 70 12C86 12 100 23 100 39C100 58 82 64 74 74C70 80 70 86 70 94"/><circle cx="70" cy="128" r="38" fill="url(#rssl-g)"/><ellipse cx="54" cy="108" rx="10" ry="5" fill="#fff" opacity=".35"/><path class="lid" d="M49 124q9 7 18 0"/><path class="lid" d="M73 124q9 7 18 0"/><ellipse class="m" cx="70" cy="146" rx="4" ry="3"/></g><text class="z" x="104" y="96" font-size="16">z</text><text class="z z2" x="112" y="80" font-size="20">z</text><text class="z z3" x="120" y="62" font-size="24">Z</text></svg><div class="t" id="rs-sleep-t">Pünktchen ist eingeschlafen</div><div class="s">Es gibt eine neuere Version von Rätslio. Tippe auf den Knopf, um sie zu laden.</div><button type="button" class="btn btn-primary">Neueste Version laden</button>';
    var b = d.querySelector('button');
    b.addEventListener('click', function () { b.disabled = true; b.textContent = 'Lädt …'; refresh(); });
    de.appendChild(d); de.classList.add('rs-sleep');
  }
  function seen(v) { try { var o = JSON.parse(localStorage.getItem(LS) || 'null'); if (v === undefined) return o; if (v === null) { localStorage.removeItem(LS); return null; } if (!o || o.v !== v) { o = { v: v, t: Date.now() }; localStorage.setItem(LS, JSON.stringify(o)); } return o; } catch (e) { return null; } }
  function sleepCheck() { if (!found || de.classList.contains('rs-sleep')) return; var o = seen(); if (o && o.v === found && Date.now() - o.t > WAIT) show(); }
  /* Fragt die neueste Version ab. Antwort: { ok, newer, version } */
  function check() {
    if (!window.RS_VERSION) return Promise.resolve({ ok: false });
    return fetch(URL_ + '?t=' + Date.now(), { method: 'POST', cache: 'no-store', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: '{}' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.ok) return { ok: false };
        try { localStorage.setItem(LC, String(Date.now())); } catch (e) {}
        if (num(j.version) > num(window.RS_VERSION)) { found = j.version; seen(found); sleepCheck(); return { ok: true, newer: true, version: found }; }
        found = ''; seen(null); return { ok: true, newer: false, version: window.RS_VERSION };
      }).catch(function () { return { ok: false }; });
  }
  function lastTxt() {
    var t = 0; try { t = +localStorage.getItem(LC) || 0; } catch (e) {}
    if (!t) return 'Noch nicht geprüft';
    var d = new Date(t), now = new Date(), hm = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    return 'Zuletzt geprüft: ' + (d.toDateString() === now.toDateString() ? 'heute, ' + hm : d.toLocaleDateString('de-DE') + ', ' + hm);
  }
  function el(i) { return document.getElementById(i); }
  function paint() {
    var st = el('upd-st'), b2 = el('upd-b2'), h = el('upd-hint'); if (!st) return;
    st.textContent = found ? 'Neue Version ' + found + ' verfügbar' : lastTxt();
    if (b2) b2.classList.toggle('on', !!found);
    if (h) h.textContent = found ? 'Tippe auf „Jetzt aktualisieren“, um sie zu laden.' : 'Rätslio aktualisiert sich nicht von selbst. Tippe auf „Nach Update suchen“.';
  }
  window.RSUPD = {
    check: check, update: refresh, paint: paint,
    statusText: function () { return found ? 'Neue Version ' + found + ' verfügbar' : lastTxt(); },
    hintText: function () { return found ? 'Tippe auf „Jetzt aktualisieren“, um sie zu laden.' : 'Rätslio aktualisiert sich nicht von selbst. Tippe auf „Nach Update suchen“.'; },
    isNewer: function () { return !!found; },
    checkUi: function () {
      var st = el('upd-st'), b1 = el('upd-b1'); if (!st || (b1 && b1.disabled)) return;
      if (b1) b1.disabled = true; st.textContent = 'Suche läuft…';
      check().then(function (r) {
        if (b1) b1.disabled = false;
        if (!r.ok) { st.textContent = 'Prüfung fehlgeschlagen. Prüfe deine Verbindung.'; return; }
        paint(); if (!r.newer) { st.textContent = 'Du hast die neueste Version'; var h = el('upd-hint'); if (h) h.textContent = lastTxt() + '.'; }
      });
    },
    updateUi: function () {
      var st = el('upd-st'), h = el('upd-hint');
      if (!found) { if (h) h.textContent = 'Gerade ist keine neue Version bekannt. Suche zuerst nach einem Update.'; return; }
      if (st) st.textContent = 'Wird aktualisiert…'; refresh();
    }
  };
  /* Im Hintergrund nur merken, seit wann es eine neuere Version gibt (kein Neuladen, kein Hinweis vor Ablauf von 14 Tagen). */
  /* Automatisch höchstens einmal pro Woche prüfen (beim Öffnen der Seite), damit niemand dauerhaft auf einer alten Version hängt. */
  function weekly() { var t = 0; try { t = +localStorage.getItem(LC) || 0; } catch (e) {} if (Date.now() - t > 7 * 864e5) check(); }
  var o0 = seen(); if (o0 && num(o0.v) > num(window.RS_VERSION)) found = o0.v; else if (o0) seen(null);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) weekly(); });
  setInterval(sleepCheck, 60000); setInterval(weekly, 36e5);
  setTimeout(function () { weekly(); sleepCheck(); }, 4000);
})();
