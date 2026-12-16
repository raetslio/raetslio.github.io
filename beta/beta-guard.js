/* Wird nur in die Beta-Seiten (/beta/) eingefügt. Zeigt die Seite erst, wenn ein Oberadmin angemeldet ist. */
(function () {
  var URL_ = 'https://dnhjzlnbuqmyqgjxxygx.supabase.co', KEY = 'sb_publishable_BrUErzbAbLbrL2LXEPBiuQ_1ijwQtWQ';
  function go(u) { location.replace(u); }
  function msg(h, p) {
    show();
    document.body.innerHTML = '<div style="max-width:30rem;margin:15vh auto;padding:0 18px;font:16px/1.5 system-ui,sans-serif;text-align:center;color:#23272a"><h1 style="font-size:1.4rem">' + h + '</h1><p>' + p + '</p><p><a href="/start/" style="display:inline-block;padding:10px 20px;border-radius:12px;background:#3c5a6e;color:#fff;text-decoration:none;font-weight:600">Zur aktuellen Seite</a></p></div>';
  }
  function show() { var s = document.getElementById('beta-hide'); if (s) s.remove(); }
  function load(cb) {
    if (window.supabase && window.supabase.createClient) return cb();
    var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
    s.onload = cb; s.onerror = function () { msg('Beta nicht erreichbar', 'Die Anmeldung konnte nicht geladen werden. Prüfe deine Verbindung und lade die Seite neu.'); }; document.head.appendChild(s);
  }
  function call(token, action, extra) {
    var b = { action: action }; for (var k in (extra || {})) b[k] = extra[k];
    return fetch(URL_ + '/functions/v1/beta', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + token },
      body: JSON.stringify(b)
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.status = r.status; return j; }); });
  }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(iso) { try { return new Date(iso).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return iso; } }
  function localVal(d) { var p = function (n) { return ('0' + n).slice(-2); }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()); }
  /* Versionsübersicht: alle gespeicherten Versionen ansehen, veröffentlichen, planen, löschen, in der Beta ansehen */
  function panel(token) {
    var o = document.createElement('div');
    o.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#f5f6f5;color:#23272a;overflow:auto;font:15px/1.4 system-ui,sans-serif;-webkit-overflow-scrolling:touch';
    var st = 'border:0;border-radius:8px;padding:8px 12px;font:600 13px system-ui,sans-serif;cursor:pointer;';
    function b(txt, bg, col, id) { return '<button type="button" data-a="' + id + '" style="' + st + 'background:' + bg + ';color:' + col + '">' + txt + '</button>'; }
    var ix = null, plans = [], note = '';
    function paint() {
      var h = '<div style="max-width:640px;margin:0 auto;padding:14px 14px 40px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b style="flex:1;font-size:20px">Versionen</b>' + b('Aktualisieren', '#e3e6e8', '#23272a', 'reload') + b('Schließen', '#23272a', '#fff', 'close') + '</div>';
      if (note) h += '<div style="background:#fff3cd;border-radius:10px;padding:10px 12px;margin-bottom:10px">' + esc(note) + '</div>';
      if (!ix) h += '<p>Lädt …</p>';
      else if (!ix.versions.length) h += '<p>Noch keine Version gespeichert.</p>';
      else ix.versions.forEach(function (e) {
        var mine = plans.filter(function (p) { return p.version === e.v && p.status === 'pending'; }), fl = plans.filter(function (p) { return p.version === e.v && p.status === 'failed'; });
        h += '<div style="background:#fff;border-radius:14px;padding:12px 14px;margin-bottom:10px"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="font-size:18px">' + esc(e.v) + '</b>' +
          (ix.live === e.v ? '<span style="background:#3f6e49;color:#fff;border-radius:6px;padding:2px 7px;font-size:12px">Live</span>' : '') +
          (ix.beta === e.v ? '<span style="background:#d9946e;border-radius:6px;padding:2px 7px;font-size:12px">In Beta</span>' : '') + '</div>' +
          '<div style="color:#5c6468;font-size:13px;margin:2px 0 8px">' + esc(e.note || '') + (e.note ? ' · ' : '') + 'gespeichert ' + esc(fmt(e.added)) + '</div>';
        mine.forEach(function (p) { h += '<div style="background:#eef3ff;border-radius:8px;padding:6px 10px;margin-bottom:6px;font-size:13px">Geplant: ' + esc(fmt(p.run_at)) + ' <button type="button" data-a="unplan" data-id="' + esc(p.id) + '" style="' + st + 'background:#fff;color:#23272a;padding:3px 8px;margin-left:6px">Abbrechen</button></div>'; });
        fl.forEach(function (p) { h += '<div style="background:#fde2e2;border-radius:8px;padding:6px 10px;margin-bottom:6px;font-size:13px">Geplante Veröffentlichung fehlgeschlagen (' + esc(fmt(p.run_at)) + '): ' + esc(p.error || '') + '</div>'; });
        h += '<div style="display:flex;gap:6px;flex-wrap:wrap" data-v="' + esc(e.v) + '">' + b(ix.live === e.v ? 'Erneut veröffentlichen' : 'Jetzt veröffentlichen', '#3f6e49', '#fff', 'deploy') +
          b('Planen', '#e3e6e8', '#23272a', 'plan') + (ix.beta === e.v ? '' : b('In Beta ansehen', '#e3e6e8', '#23272a', 'preview')) + (ix.live === e.v ? '' : b('Löschen', '#fff', '#b3261e', 'delete')) + '</div>' +
          '<div data-plan="' + esc(e.v) + '" style="display:none;margin-top:8px;gap:6px;align-items:center;flex-wrap:wrap"><input type="datetime-local" style="font:15px system-ui;padding:6px;border-radius:8px;border:1px solid #c9ced1"> ' + b('Plan speichern', '#23272a', '#fff', 'plansave') + '</div></div>';
      });
      h += '<p style="color:#5c6468;font-size:12px">Geplante Veröffentlichungen starten auf die Minute genau, die Seite ist ca. 1–2 Minuten später live. Eine ältere Version zu veröffentlichen setzt die Seite auf diesen Stand zurück.</p></div>';
      o.innerHTML = h;
    }
    function load() {
      note = ''; paint();
      fetch('/versions/index.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : { live: null, beta: null, versions: [] }; }).catch(function () { return { live: null, beta: null, versions: [] }; })
        .then(function (j) { ix = j; paint(); });
      call(token, 'plans').then(function (j) { if (j && j.ok) { plans = j.plans || []; paint(); } else if (j && j.error) { note = j.error; paint(); } });
    }
    function act(a, v, extra, ask, okMsg) {
      if (ask && !confirm(ask)) return;
      note = 'Wird gestartet …'; paint();
      call(token, a, extra).then(function (j) {
        note = j && j.ok ? okMsg : 'Fehler: ' + ((j && j.error) || 'keine Antwort'); paint();
        setTimeout(function () { call(token, 'plans').then(function (q) { if (q && q.ok) { plans = q.plans || []; paint(); } }); }, 600);
      }).catch(function () { note = 'Fehler: keine Verbindung'; paint(); });
    }
    o.addEventListener('click', function (ev) {
      var t = ev.target.closest('button'); if (!t) return; var a = t.getAttribute('data-a'), box = t.closest('[data-v]'), v = box ? box.getAttribute('data-v') : '';
      if (a === 'close') { o.remove(); document.documentElement.style.overflow = ''; }
      else if (a === 'reload') load();
      else if (a === 'unplan') act('unplan', '', { id: t.getAttribute('data-id') }, 'Geplante Veröffentlichung abbrechen?', 'Plan abgebrochen.');
      else if (a === 'deploy') act('deploy', v, { version: v }, 'Version ' + v + ' jetzt für alle Nutzer veröffentlichen?', 'Wird veröffentlicht – in ca. 1–2 Minuten live. Tippe dann auf „Aktualisieren“.');
      else if (a === 'delete') act('delete', v, { version: v }, 'Version ' + v + ' endgültig löschen?', 'Wird gelöscht – in ca. 1 Minute weg. Tippe dann auf „Aktualisieren“.');
      else if (a === 'preview') act('preview', v, { version: v }, 'Version ' + v + ' in der Beta ansehen? Die Beta zeigt dann diese Version.', 'Beta wird umgestellt – in ca. 1 Minute fertig. Tippe dann auf „Aktualisieren“.');
      else if (a === 'plan') {
        var pv = o.querySelector('[data-plan="' + v + '"]'); pv.style.display = pv.style.display === 'flex' ? 'none' : 'flex';
        var inp = pv.querySelector('input'); if (!inp.value) { var d = new Date(); d.setDate(d.getDate() + 1); d.setHours(0, 0, 0, 0); inp.value = localVal(d); }
      } else if (a === 'plansave') {
        var pb = t.closest('[data-plan]'), pvv = pb.getAttribute('data-plan'), val = pb.querySelector('input').value, when = val ? new Date(val) : null;
        if (!when || isNaN(when.getTime())) { note = 'Bitte Datum und Uhrzeit wählen.'; paint(); return; }
        act('plan', pvv, { version: pvv, run_at: when.toISOString() }, 'Version ' + pvv + ' am ' + fmt(when.toISOString()) + ' veröffentlichen?', 'Geplant für ' + fmt(when.toISOString()) + '.');
      }
    });
    document.body.appendChild(o); document.documentElement.style.overflow = 'hidden'; load();
  }
  function bar(token, tester) {
    var b = document.createElement('div');
    b.style.cssText = 'position:fixed;top:0;left:0;right:0;height:34px;z-index:2147483646;display:flex;align-items:center;gap:8px;padding:0 10px;background:#d9946e;color:#23272a;font:600 13px system-ui,sans-serif;box-sizing:border-box';
    var t = document.createElement('span'); t.textContent = 'BETA' + (window.RS_VERSION ? ' ' + window.RS_VERSION : '') + (tester ? ' – Testversion' : ' – nur für dich sichtbar'); t.style.flex = '1'; t.style.whiteSpace = 'nowrap'; t.style.overflow = 'hidden'; t.style.textOverflow = 'ellipsis';
    var vb = document.createElement('button'); vb.type = 'button'; vb.textContent = 'Versionen';
    vb.style.cssText = 'border:0;border-radius:6px;padding:5px 10px;font:600 13px system-ui,sans-serif;background:#23272a;color:#fff;cursor:pointer';
    vb.onclick = function () { panel(token); };
    b.appendChild(t); if (!tester) b.appendChild(vb); /* Tester sehen keinen Versionen-Knopf (kein Veröffentlichen) */
    document.body.appendChild(b); document.documentElement.style.paddingTop = '34px';
    /* Versionsnummer aus der Liste (nicht aus dem Zwischenspeicher). Zeigt die Seite noch alte Dateien, wird der Speicher einmal geleert und neu geladen. */
    function fresh() {
      var jobs = [];
      try { if (navigator.serviceWorker) jobs.push(navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); })); } catch (e) {}
      try { if (window.caches) jobs.push(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); })); } catch (e) {}
      Promise.all(jobs).catch(function () {}).then(function () { location.reload(); });
    }
    fetch('/versions/index.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.beta) return;
      var stale = window.RS_VERSION && window.RS_VERSION !== j.beta, fl = 'rs_beta_fresh_' + j.beta, tried = false;
      try { tried = !!sessionStorage.getItem(fl); } catch (e) {}
      if (stale && !tried) { try { sessionStorage.setItem(fl, '1'); } catch (e) {} t.textContent = 'BETA ' + j.beta + ' – lädt neu …'; fresh(); return; }
      t.textContent = 'BETA ' + j.beta + (tester ? ' – Testversion · Abmelden erlaubt' : ' – nur für dich sichtbar · Abmelden erlaubt') + (stale ? ' (alte Dateien im Speicher)' : '');
      if (stale) { t.style.textDecoration = 'underline'; t.onclick = fresh; }
    }).catch(function () {});
  }
  /* Leiste im abgemeldeten Test-Modus der Beta */
  function barOut() {
    var b = document.createElement('div');
    b.style.cssText = 'position:fixed;top:0;left:0;right:0;height:34px;z-index:2147483646;display:flex;align-items:center;gap:8px;padding:0 10px;background:#d9946e;color:#23272a;font:600 13px system-ui,sans-serif;box-sizing:border-box';
    var t = document.createElement('span'); t.textContent = 'BETA – abgemeldet (Test-Ansicht)'; t.style.flex = '1'; t.style.whiteSpace = 'nowrap'; t.style.overflow = 'hidden'; t.style.textOverflow = 'ellipsis';
    var x = document.createElement('button'); x.type = 'button'; x.textContent = 'Beta verlassen';
    x.style.cssText = 'border:0;border-radius:6px;padding:5px 10px;font:600 13px system-ui,sans-serif;background:#23272a;color:#fff;cursor:pointer';
    x.onclick = function () { try { localStorage.removeItem('rs_beta_ok'); } catch (e) {} location.replace('/start/'); };
    b.appendChild(t); b.appendChild(x); document.body.appendChild(b); document.documentElement.style.paddingTop = '34px';
  }
  function start() {
    load(async function () {
      var sb = window.supabase.createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: false } });
      var s = null; try { s = (await sb.auth.getSession()).data.session; } catch (e) {}
      if (!s) {
        /* Abgemeldet: Hat ein Oberadmin die Beta in den letzten 12 Stunden geöffnet, bleibt die Beta sichtbar (zum Testen der Anmeldeseite). Alle Aktionen brauchen weiter die Anmeldung. */
        var ok = 0; try { ok = +localStorage.getItem('rs_beta_ok') || 0; } catch (e) {}
        if (ok && Date.now() - ok < 12 * 36e5) { show(); barOut(); return; }
        return go('/login/?next=' + encodeURIComponent(location.pathname + location.search) + location.hash);
      }
      var j; try { j = await call(s.access_token, 'check'); } catch (e) { return msg('Beta nicht erreichbar', 'Keine Verbindung zum Server. Lade die Seite neu.'); }
      if (!j || !j.ok) return (j && j.status === 401 ? go('/login/?next=' + encodeURIComponent(location.pathname + location.search)) : msg('Kein Zugriff auf die Beta', 'Die Beta ist nur für Oberadmins und Beta-Tester sichtbar. Du bist mit einem Konto angemeldet, das dafür nicht freigeschaltet ist' + (j && j.status ? ' (Antwort ' + j.status + (j.error ? ': ' + String(j.error).replace(/[<>&]/g, '') : '') + ')' : '') + '.'));
      try { localStorage.setItem('rs_beta_ok', String(Date.now())); } catch (e) {}
      show(); bar(s.access_token, j.role === 'tester');
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
