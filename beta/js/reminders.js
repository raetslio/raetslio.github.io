/* Erinnerungen: Mitteilung zu selbst gewählten Uhrzeiten (Web-Push) mit roter 1 am App-Symbol.
   Bereich in den Einstellungen („Erinnerungen“). Wird nur angezeigt, wenn das Gerät es kann (RSREM.supported()). */
(function () {
  var ua = navigator.userAgent || '';
  var iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var standalone = !!((window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone);
  var canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  var DEF = 'Zeit für ein Rätsel';
  var st = { times: ['18:00'], message: '', custom: false, enabled: false, loaded: false, busy: false, note: '', kind: 'info' };
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function b64u(s) { var t = s.replace(/-/g, '+').replace(/_/g, '/'); t += '==='.slice((t.length + 3) % 4); var r = atob(t), u = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) u[i] = r.charCodeAt(i); return u; }
  function enc(buf) { var s = ''; new Uint8Array(buf).forEach(function (c) { s += String.fromCharCode(c); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function call(action, body) { return window.RSAUTH && RSAUTH.remCall ? RSAUTH.remCall(action, body || {}) : Promise.resolve({ ok: false, error: 'Nicht angemeldet.' }); }

  /* Rote 1 am App-Symbol löschen, sobald die App geöffnet ist */
  function clearBadge() { try { if (navigator.clearAppBadge) navigator.clearAppBadge().catch(function () {}); } catch (e) {} }
  clearBadge();
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') clearBadge(); });

  /* Gerät kann es (oder könnte es nach „Zum Home-Bildschirm“, iPhone/iPad)? Sonst Bereich ausblenden. */
  var macSafari = /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/.test(ua);
  function supported() { return (iOS && (canPush || !standalone)) || (macSafari && canPush); }
  function needInstall() { return iOS && !standalone; }

  function say(t, k) { st.note = t || ''; st.kind = k || 'info'; var o = $('rem-msg'); if (o) { o.textContent = st.note; o.className = 'feedback-banner ' + st.kind + (st.note ? '' : ' hidden'); } }

  function html() {
    if (needInstall()) {
      return '<div class="panel-subblock"><span class="label">Erst zum Home-Bildschirm hinzufügen</span>' +
        '<p class="muted-note">Auf iPhone und iPad funktionieren Mitteilungen nur, wenn Rätslio als App auf dem Home-Bildschirm liegt (ab iOS 16.4). So geht’s:</p>' +
        '<ol class="muted-note" style="padding-left:20px;line-height:1.6"><li>Öffne diese Seite in <b>Safari</b>.</li><li>Tippe unten auf das <b>Teilen-Symbol</b> (Quadrat mit Pfeil nach oben).</li><li>Wähle <b>„Zum Home-Bildschirm“</b> und dann <b>„Hinzufügen“</b>.</li><li>Öffne Rätslio über das neue <b>Symbol auf dem Home-Bildschirm</b> und geh wieder zu Einstellungen &rarr; Erinnerungen.</li></ol></div>';
    }
    var denied = canPush && Notification.permission === 'denied';
    var h = '<div id="rem-msg" class="feedback-banner info hidden" role="status" aria-live="polite"></div>';
    if (denied) h += '<div class="feedback-banner warning">Mitteilungen sind für Rätslio blockiert. Erlaube sie in den Einstellungen deines Geräts (bzw. des Browsers) und öffne diese Seite neu.</div>';
    h += '<div class="panel-subblock"><label style="display:flex;gap:10px;align-items:flex-start"><input type="checkbox" id="rem-on" style="margin-top:3px"' + (st.enabled ? ' checked' : '') + (denied || st.busy ? ' disabled' : '') + ' onchange="RSREM.toggle(this.checked)"><span><b>Tägliche Erinnerung</b><span class="muted-note" style="display:block">Rätslio schickt dir zu deinen Uhrzeiten eine Mitteilung. Am App-Symbol erscheint eine rote 1, bis du die App öffnest.</span></span></label></div>';
    h += '<div class="panel-subblock"><span class="label">Uhrzeiten</span>';
    st.times.forEach(function (t, i) { h += '<div style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="time" class="input-control" style="max-width:150px" value="' + esc(t) + '" onchange="RSREM.setTime(' + i + ',this.value)" aria-label="Uhrzeit ' + (i + 1) + '">' + (st.times.length > 1 ? '<button type="button" class="btn btn-sm" onclick="RSREM.delTime(' + i + ')" aria-label="Uhrzeit entfernen">Entfernen</button>' : '') + '</div>'; });
    if (st.times.length < 5) h += '<button type="button" class="btn btn-sm" onclick="RSREM.addTime()">+ Uhrzeit hinzufügen</button>';
    h += '</div><div class="panel-subblock"><span class="label">Nachricht</span>' +
      '<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" style="margin-top:3px"' + (st.custom ? ' checked' : '') + ' onchange="RSREM.setCustom(this.checked)"><span>Eigene Nachricht statt des Standardtexts<span class="muted-note" style="display:block">Standard: „' + esc(DEF) + '“</span></span></label>' +
      (st.custom ? '<div class="field-group"><textarea id="rem-text" class="input-control" rows="2" maxlength="120" placeholder="' + esc(DEF) + '" oninput="RSREM.setMsg(this.value)">' + esc(st.message) + '</textarea></div>' : '') + '</div>' +
      '<div class="panel-subblock"><button type="button" class="btn btn-primary" id="rem-save" onclick="RSREM.save()"' + (denied || st.busy ? ' disabled' : '') + '>Speichern</button> <button type="button" class="btn btn-sm" onclick="RSREM.test()"' + (st.enabled ? '' : ' disabled') + '>Testmitteilung senden</button></div>';
    return h;
  }
  function paint() { var m = $('acct-rem'); if (m) { m.innerHTML = html(); if (st.note) say(st.note, st.kind); } }

  async function subscribe() {
    var perm = Notification.permission; if (perm === 'default') perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Mitteilungen wurden nicht erlaubt.');
    var reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
    if (!sub) { var k = await call('key'); if (!k || !k.ok || !k.key) throw new Error('Der Benachrichtigungsdienst ist noch nicht erreichbar.'); sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(k.key) }); }
    var j = sub.toJSON(), r = await call('subscribe', { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, ua: navigator.userAgent });
    if (!r || !r.ok) throw new Error((r && r.error) || 'Gerät konnte nicht angemeldet werden.');
  }
  async function persist(on) {
    var r = await call('rem_set', { enabled: on, times: st.times.filter(Boolean), message: st.custom ? st.message : '', tz: (Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin') });
    if (!r || !r.ok) throw new Error((r && r.error) || 'Speichern fehlgeschlagen.');
  }

  /* Änderungen sofort speichern, nacheinander, damit der neueste Stand gewinnt */
  var timer = null, queue = Promise.resolve();
  function flush() {
    if (!timer) return; clearTimeout(timer); timer = null;
    queue = queue.then(function () { return persist(st.enabled); })
      .then(function () { say(st.enabled ? 'Gespeichert.' : 'Gespeichert. Die Erinnerung ist noch ausgeschaltet.', 'success'); })
      .catch(function (e) { say(e.message || 'Speichern fehlgeschlagen.', 'error'); });
  }
  function auto() { if (!st.loaded) return; clearTimeout(timer); timer = setTimeout(flush, 600); }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });

  window.RSREM = {
    supported: supported,
    html: html,
    mount: async function () {
      paint();
      if (st.loaded || needInstall()) return;
      var r = await call('rem_get');
      st.loaded = !!(r && r.ok);
      if (!st.loaded) say((r && r.error) || 'Deine Erinnerungen konnten nicht geladen werden.', 'error');
      if (r && r.ok && r.rem) { st.enabled = !!r.rem.enabled; st.times = (r.rem.times && r.rem.times.length) ? r.rem.times : st.times; st.message = r.rem.message || ''; st.custom = !!st.message; }
      paint();
    },
    setTime: function (i, v) { if (v) { st.times[i] = v; auto(); } },
    addTime: function () { if (st.times.length < 5) { st.times.push('12:00'); paint(); auto(); } },
    delTime: function (i) { if (st.times.length > 1) { st.times.splice(i, 1); paint(); auto(); } },
    setCustom: function (on) { st.custom = !!on; paint(); auto(); },
    setMsg: function (v) { st.message = String(v || '').slice(0, 120); auto(); },
    toggle: async function (on) {
      st.busy = true;
      try {
        if (on) { await subscribe(); await persist(true); st.enabled = true; st.busy = false; paint(); say('Erinnerung ist an.', 'success'); }
        else { await persist(false); try { var reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (sub) { await call('unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); } } catch (e) {} st.enabled = false; st.busy = false; paint(); say('Erinnerung ist aus.', 'success'); }
      } catch (e) { st.busy = false; st.enabled = !on; paint(); say(e.message || 'Das hat nicht geklappt.', 'error'); }
    },
    save: async function () {
      st.busy = true;
      try { if (st.enabled) { await subscribe(); } await persist(st.enabled); st.busy = false; paint(); say('Gespeichert.', 'success'); }
      catch (e) { st.busy = false; paint(); say(e.message || 'Speichern fehlgeschlagen.', 'error'); }
    },
    test: async function () {
      say('Testmitteilung wird gesendet …', 'info');
      var r = await call('rem_test', { message: st.custom ? st.message : '' });
      if (r && r.ok && r.sent > 0) say('Gesendet. Sie sollte gleich ankommen.', 'success'); else say((r && r.errors && r.errors[0]) || (r && r.error) || 'Senden fehlgeschlagen.', 'error');
    }
  };
})();
