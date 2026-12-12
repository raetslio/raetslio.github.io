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
  function call(token, action) {
    return fetch(URL_ + '/functions/v1/beta', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + token },
      body: JSON.stringify({ action: action })
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.status = r.status; return j; }); });
  }
  function bar(token) {
    var b = document.createElement('div');
    b.style.cssText = 'position:fixed;top:0;left:0;right:0;height:34px;z-index:2147483647;display:flex;align-items:center;gap:8px;padding:0 10px;background:#d9946e;color:#23272a;font:600 13px system-ui,sans-serif;box-sizing:border-box';
    var t = document.createElement('span'); t.textContent = 'BETA – nur für dich sichtbar'; t.style.flex = '1'; t.style.whiteSpace = 'nowrap'; t.style.overflow = 'hidden'; t.style.textOverflow = 'ellipsis';
    function btn(txt, bg, col) { var x = document.createElement('button'); x.type = 'button'; x.textContent = txt; x.style.cssText = 'border:0;border-radius:6px;padding:5px 10px;font:600 13px system-ui,sans-serif;background:' + bg + ';color:' + col; return x; }
    var dep = btn('Deploy', '#3f6e49', '#fff'), dis = btn('Verwerfen', '#fff', '#23272a');
    function run(action, ask, okMsg) {
      if (!confirm(ask)) return;
      dep.disabled = dis.disabled = true; t.textContent = 'Wird gestartet …';
      call(token, action).then(function (j) {
        if (j && j.ok) t.textContent = okMsg;
        else { t.textContent = 'Fehler: ' + ((j && j.error) || 'keine Antwort'); dep.disabled = dis.disabled = false; }
      }).catch(function () { t.textContent = 'Fehler: keine Verbindung'; dep.disabled = dis.disabled = false; });
    }
    dep.onclick = function () { run('deploy', 'Jetzt für alle Nutzer veröffentlichen?', 'Wird veröffentlicht – in ca. 1–2 Minuten live. Diese Beta verschwindet dann.'); };
    dis.onclick = function () { run('discard', 'Beta verwerfen? Die Änderungen gehen verloren.', 'Beta wird verworfen.'); };
    b.appendChild(t); b.appendChild(dep); b.appendChild(dis);
    document.body.appendChild(b); document.documentElement.style.paddingTop = '34px';
  }
  function start() {
    load(async function () {
      var sb = window.supabase.createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: false } });
      var s = null; try { s = (await sb.auth.getSession()).data.session; } catch (e) {}
      if (!s) return go('/login/?next=' + encodeURIComponent(location.pathname + location.search) + location.hash);
      var j; try { j = await call(s.access_token, 'check'); } catch (e) { return msg('Beta nicht erreichbar', 'Keine Verbindung zum Server. Lade die Seite neu.'); }
      if (!j || !j.ok) return (j && j.status === 401 ? go('/login/?next=' + encodeURIComponent(location.pathname + location.search)) : msg('Kein Zugriff auf die Beta', 'Die Beta ist nur für Oberadmins sichtbar. Du bist mit einem Konto angemeldet, das dafür nicht freigeschaltet ist' + (j && j.status ? ' (Antwort ' + j.status + (j.error ? ': ' + String(j.error).replace(/[<>&]/g, '') : '') + ')' : '') + '.'));
      show(); bar(s.access_token);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
