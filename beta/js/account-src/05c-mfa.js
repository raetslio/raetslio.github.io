  /* ---------- Zwei-Faktor-Anmeldung: Authenticator-App (TOTP) mit Wiederherstellungscodes, Code per E-Mail, Bestätigung auf anderem Gerät ---------- */
  /* E-Mail-Code und Gerätebestätigung prüft die Edge Function "twofa" (supabase/twofa.sql). Der Server hebt die Sitzung erst danach auf aal2,
     deshalb gelten dieselben Sperren wie bei der Authenticator-App (Datenbank, Supabase, Funktionen). */
  /* Supabase-MFA (Authentication > MFA > TOTP muss aktiv sein). Wiederherstellungscodes: Edge Function "mfa-recovery" + supabase/mfa.sql.
     Wer einen Zweitfaktor hat, muss ihn nach JEDER Anmeldeart (Passwort, Code per E-Mail, Google, GitHub, Passkey) bestätigen (Sitzungsstufe aal2). */
  var mfaDone = false, mfaSess = null, mfaEnr = null, mfaCodes = null, mfaAskFor = '', mfaPw = '', mfaMail = false, mfaHasPw = null, mfaCapT = '';
  var FNP = location.pathname.indexOf('/beta/') === 0 ? 'beta-' : '', TF_NAME = 'rs-server-2fa'; /* in der Beta laufen die geteilten Funktionen als Kopie */
  var mfaM = null, mfaCur = '', mfaPrev = '', mfaDev = null, mfaSent = false, mfaPoll = null, mfaPollBusy = false, tfTimer = null, tfVis = false, tfBusy = false, tfShown = {};
  function mfaErr(e) {
    var c = e && e.code, m = (e && e.message) || '';
    if (c === 'mfa_verification_failed' || /invalid.*(totp|code)/i.test(m)) return 'Der Code stimmt nicht. Prüfe die Uhrzeit deines Geräts und gib den aktuellen Code ein.';
    if (/mfa.*(not enabled|disabled)|enroll.*not.*enabled/i.test(c + ' ' + m)) return 'Die Zwei-Faktor-Anmeldung ist in Supabase noch nicht aktiviert (Authentication → Sign In / Providers → Multi-Factor).';
    return err(e);
  }
  async function tfCall(action, extra) {
    try { var r = await sb.functions.invoke('twofa', { body: Object.assign({ action: action }, extra || {}) }); return r.data || { ok: false, error: 'Keine Antwort vom Server.' }; }
    catch (x) { return { ok: false, error: 'Der Dienst ist nicht erreichbar. Ist die Funktion „twofa“ bereitgestellt?' }; }
    finally { try { if (extra && extra.captchaToken && window.turnstile) window.turnstile.reset(); } catch (e) {} }
  }
  /* Neue Tokens vom Server (Sitzung ist jetzt aal2) übernehmen */
  async function tfApply(t) {
    if (!t || !t.access_token || !t.refresh_token) return null;
    var r; try { r = await sb.auth.setSession({ access_token: t.access_token, refresh_token: t.refresh_token }); } catch (x) { return null; }
    var s = r && r.data && r.data.session; if (s && user) user = s.user; return s || null;
  }
  async function mfaCheck(session) {
    if (mfaSess && (view === 'mfa' || view === 'mfarec')) { mfaSess = session; return; } /* Fenster ist schon offen */
    var a; try { a = await sb.auth.mfa.getAuthenticatorAssuranceLevel(); } catch (x) { a = {}; }
    var d = a && a.data, md = (session && session.user && session.user.user_metadata) || {};
    var lvl2 = !!d && d.currentLevel === 'aal2', need = !!d && d.nextLevel === 'aal2' && !lvl2;
    var legacy = !lvl2 && !need && md.otp_required === true; /* Altbestand: früherer E-Mail-Code wird beim ersten Aufruf übernommen */
    if (need || legacy) {
      var st = await tfCall('state'), own = null;
      if (!st.ok) { var f0 = await mfaFactors(); if (f0.ver) st = { ok: true, needs: true, totp: true, email: false, device: false, others: 0, to: '' }; } /* Rückfall: nur Authenticator */
      if (!st.ok) { await mfaFailClosed(st.error || 'Die Zwei-Faktor-Prüfung ist gerade nicht erreichbar.'); return; }
      if (st.tokens) { var s2 = await tfApply(st.tokens); if (s2) session = s2; }
      if (st.needs && !st.passed) {
        mfaM = { totp: !!st.totp, email: !!st.email, device: !!st.device, others: st.others || 0, to: st.to || '' }; mfaDev = null; mfaSent = false; mfaPrev = '';
        user = null; mfaSess = session; mfaDone = false; view = 'mfa';
        if (!ON_LOGIN) { toLogin(); return; }
        var m = $('acct-modal'); if (m) m.setAttribute('data-open', 'true');
        mfaGo(mfaM.device ? 'device' : mfaM.totp ? 'totp' : 'email'); return;
      }
    }
    mfaDone = true; loggedIn(session);
  }
  async function mfaFailClosed(text) {
    try { await sb.auth.signOut({ scope: 'local' }); } catch (x) {}
    mfaDone = false; mfaSess = null; view = 'login'; loggedIn(null); msg(text, 'error');
  }
  async function mfaFactors() {
    var r; try { r = await sb.auth.mfa.listFactors(); } catch (x) { return { ver: null, all: [] }; }
    var all = (r.data && r.data.all) || [];
    return { ver: all.filter(function (f) { return f.factor_type === 'totp' && f.status === 'verified' && f.friendly_name !== TF_NAME; })[0] || null, all: all };
  }
  /* Andere Geräte: Auf diesem (voll angemeldeten) Gerät erscheint eine Anfrage, wenn sich ein weiteres Gerät per „OK“ bestätigen lassen will. */
  function tfWatch() {
    if (tfTimer || !user || !sb) return;
    if (!(user.factors || []).some(function (x) { return x.friendly_name === TF_NAME && x.status === 'verified'; })) return; /* kein Zweitfaktor E-Mail/Gerät aktiv */
    async function tick() {
      if (tfBusy || document.hidden) return;
      if (!user) { clearInterval(tfTimer); tfTimer = null; return; }
      tfBusy = true;
      try {
        var r = await tfCall('devlist');
        if (r.ok && r.device === false) { clearInterval(tfTimer); tfTimer = null; return; }
        var c = r.ok && r.list && r.list[0]; if (!c || tfShown[c.id]) return; tfShown[c.id] = 1;
        var yes = await rsConfirm('Jemand meldet sich mit ' + c.info + ' bei deinem Konto an. Auf dem anderen Gerät wird die Zahl ' + c.num + ' angezeigt. Bestätige nur, wenn du das gerade selbst bist und die Zahl stimmt.', { title: 'Anmeldung bestätigen?', ok: 'OK, das bin ich', cancel: 'Nein, das war ich nicht' });
        var a = await tfCall('devanswer', { id: c.id, ok: !!yes });
        if (!a.ok && a.error) { try { await rsConfirm(a.error, { title: 'Hinweis', ok: 'OK', cancel: 'Schließen' }); } catch (x) {} }
      } finally { tfBusy = false; }
    }
    tfTimer = setInterval(tick, 6000); if (!tfVis) { tfVis = true; document.addEventListener('visibilitychange', function () { if (!document.hidden && tfTimer) tick(); }); } tick();
  }
  function mfaCapDraw() {
    mfaCapT = ''; if (!capOn() || mfaMail || !$('acct-mfa-cap')) return;
    function draw() { var c = $('acct-mfa-cap'); if (!c || !window.turnstile) return; try { window.turnstile.render(c, { sitekey: TURNSTILE_SITE_KEY, language: 'de', callback: function (t) { mfaCapT = t; if (mfaHasPw === false && !mfaMail && mfaAskFor) RSAUTH.mfaMailSend(); }, 'expired-callback': function () { mfaCapT = ''; }, 'error-callback': function () { mfaCapT = ''; } }); } catch (e) {} }
    if (!window.turnstile && !document.querySelector('script[src*="turnstile/v0/api.js"]')) { var sc = document.createElement('script'); sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; sc.async = true; document.head.appendChild(sc); }
    if (window.turnstile) draw(); else { var n = 0, iv = setInterval(function () { if (window.turnstile || ++n > 40) { clearInterval(iv); draw(); } }, 250); }
  }
  async function mfaCall(action, extra) {
    try { var r = await sb.functions.invoke(FNP + 'mfa-recovery', { body: Object.assign({ action: action }, extra || {}) }); return r.data || { ok: false, error: 'Keine Antwort vom Server.' }; }
    catch (x) { return { ok: false, error: 'Der Dienst ist nicht erreichbar. Ist die Funktion „mfa-recovery“ bereitgestellt?' }; }
    finally { try { if (extra && extra.captchaToken && window.turnstile) window.turnstile.reset(); } catch (e) {} }
  }
  function mfaCodesHtml() {
    return '<p class="muted-note"><b>Wiederherstellungscodes.</b> Jeder Code funktioniert nur einmal und ersetzt den Authenticator, falls du dein Handy verlierst. Speichere sie jetzt an einem sicheren Ort (z. B. Passwörter-App oder ausgedruckt). Sie werden nur dieses eine Mal angezeigt.</p>' +
      '<div style="font-family:ui-monospace,Menlo,monospace;display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0;user-select:all">' + mfaCodes.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '</div>' +
      '<button type="button" class="btn btn-sm" onclick="RSAUTH.mfaCopy()">Kopieren</button> <button type="button" class="btn btn-sm" onclick="RSAUTH.mfaSave()">Als Datei speichern</button> <button type="button" class="btn btn-primary btn-sm" onclick="RSAUTH.mfaCodesDone()">Ich habe sie gesichert</button>';
  }
  function mfaEnrollHtml() {
    return '<p class="muted-note">1. Scanne den QR-Code mit einer Authenticator-App (am iPhone z. B. die App „Passwörter“, Google Authenticator oder Microsoft Authenticator). 2. Gib den 6-stelligen Code ein.</p>' +
      '<img src="' + esc(mfaEnr.qr) + '" alt="QR-Code für die Authenticator-App" width="180" height="180" style="background:#fff;padding:6px;border-radius:8px;display:block;margin:8px 0">' +
      '<p class="muted-note">Kein Scan möglich (z. B. am selben iPhone)? <a href="' + esc(mfaEnr.uri) + '">In der Authenticator-App öffnen</a> oder den Schlüssel von Hand eintragen:<br><code style="overflow-wrap:anywhere;user-select:all">' + esc(mfaEnr.secret) + '</code></p>' +
      field('acct-mfa-new', 'Code aus der App', 'text', 'one-time-code') +
      '<button type="button" class="btn btn-primary btn-sm" onclick="RSAUTH.mfaConfirm()">Bestätigen und aktivieren</button> <button type="button" class="btn btn-sm" onclick="RSAUTH.mfaCancel()">Abbrechen</button>';
  }
  async function mfaLoad() {
    var box = $('acct-mfabox'); if (!box || !user || !sb) return;
    var head = '<div class="panel-subblock"><span style="font-weight:600">Zwei-Faktor-Anmeldung</span>';
    if (mfaCodes) { box.innerHTML = head + mfaCodesHtml() + '</div>'; return; }
    if (mfaAskFor) {
      var tx = { start: 'Zum Aktivieren der Authenticator-App', codes: 'Zum Erneuern der Wiederherstellungscodes', off: 'Zum Ausschalten der Authenticator-App', email_on: 'Zum Aktivieren des Codes per E-Mail', email_off: 'Zum Ausschalten des Codes per E-Mail', dev_on: 'Zum Aktivieren der Bestätigung auf einem anderen Gerät', dev_off: 'Zum Ausschalten der Bestätigung auf einem anderen Gerät' }[mfaAskFor];
      var nopw = mfaHasPw === false && !mfaMail;
      box.innerHTML = head + '<p class="muted-note">' + tx + ' ' + (mfaMail ? 'bitte den Code aus der E-Mail eingeben.</p>' + field('acct-mfa-pw', 'Code aus der E-Mail', 'text', 'one-time-code') : nopw ? 'senden wir dir einen Code per E-Mail. Bitte bestätige kurz das Captcha.</p>' + (capOn() ? '<div id="acct-mfa-cap" style="display:flex;justify-content:center;min-height:65px;margin:4px 0"></div>' : '') : 'bitte dein Passwort eingeben.</p>' + field('acct-mfa-pw', 'Passwort', 'password', 'current-password') + (capOn() ? '<div id="acct-mfa-cap" style="display:flex;justify-content:center;min-height:65px;margin:4px 0"></div>' : '')) +
        (nopw ? '' : '<button type="button" class="btn btn-primary btn-sm" onclick="RSAUTH.mfaPwGo()">Weiter</button> ') + '<button type="button" class="btn btn-sm" onclick="RSAUTH.mfaPwCancel()">Abbrechen</button></div>';
      mfaCapDraw(); var pi = $('acct-mfa-pw'); if (pi) { pi.focus(); pi.addEventListener('keydown', function (e) { if (e.key === 'Enter') RSAUTH.mfaPwGo(); }); }
      return;
    }
    if (mfaEnr) { box.innerHTML = head + mfaEnrollHtml() + '</div>'; var i = $('acct-mfa-new'); if (i) i.setAttribute('inputmode', 'numeric'); return; }
    var f = await mfaFactors(), tf = await tfCall('state'); box = $('acct-mfabox'); if (!box || mfaEnr || mfaCodes) return;
    if (tf.ok && tf.tokens) await tfApply(tf.tokens);
    var tok = !!tf.ok, em = tok && !!tf.email, dv = tok && !!tf.device, left = null;
    if (f.ver) { var st = await mfaCall('status'); left = st && st.ok ? st.remaining : null; box = $('acct-mfabox'); if (!box || mfaEnr || mfaCodes) return; }
    function row(title, text, btns) { return '<div style="margin:12px 0 0;padding-top:10px;border-top:1px solid rgba(128,128,128,.25)"><b>' + title + '</b><p class="muted-note" style="margin:4px 0 8px">' + text + '</p>' + btns + '</div>'; }
    function bt(t, a) { return '<button type="button" class="btn btn-sm" onclick="RSAUTH.mfaAsk(\'' + a + '\')">' + t + '</button> '; }
    var h = head + '<p class="muted-note">Schützt dein Konto auch dann, wenn jemand dein Passwort kennt. Du brauchst nur eine der aktiven Möglichkeiten. Empfohlen.</p>';
    h += row('Authenticator-App', f.ver ? 'Aktiv.' + (left === null ? '' : ' Noch <b>' + left + '</b> Wiederherstellungscode' + (left === 1 ? '' : 's') + (left < 3 ? ' – erzeuge bald neue.' : '.')) : 'Nicht eingerichtet. Ein 6-stelliger Code aus einer App (z. B. Google Authenticator).', f.ver ? bt('Neue Wiederherstellungscodes', 'codes') + bt('Ausschalten', 'off') : bt('Einrichten', 'start'));
    h += row('Code per E-Mail', !tok ? 'Gerade nicht verfügbar.' : em ? 'Aktiv. Du bekommst bei der Anmeldung einen Code an deine E-Mail-Adresse.' : 'Nicht aktiv. Bei der Anmeldung schicken wir dir einen Code per E-Mail.', !tok ? '' : em ? bt('Ausschalten', 'email_off') : bt('Aktivieren', 'email_on'));
    h += row('Auf anderem Gerät bestätigen', !tok ? 'Gerade nicht verfügbar.' : dv ? 'Aktiv. Bei der Anmeldung tippst du auf einem anderen angemeldeten Gerät auf „OK“.' : (f.ver || em) ? 'Nicht aktiv. Du bestätigst die Anmeldung mit einem Tipp auf „OK“ auf einem anderen Gerät, auf dem du schon angemeldet bist.' : 'Dafür brauchst du zusätzlich die Authenticator-App oder den Code per E-Mail.', !tok ? '' : dv ? bt('Ausschalten', 'dev_off') : (f.ver || em) ? bt('Aktivieren', 'dev_on') : '');
    box.innerHTML = h + '</div>'; tfWatch();
  }
  function mfaOpts() {
    var all = [['device', 'Auf einem anderen Gerät bestätigen'], ['totp', 'Code aus der Authenticator-App eingeben'], ['email', 'Code per E-Mail erhalten']];
    return all.filter(function (o) { return mfaM && mfaM[o[0]] && o[0] !== mfaPrev; });
  }
  function mfaStopPoll() { if (mfaPoll) { clearInterval(mfaPoll); mfaPoll = null; } }
  function mfaView(body, t) {
    if (view === 'mfa') {
      var more = '<button type="button" class="btn btn-sm" onclick="RSAUTH.mfaMore()">Weitere Optionen</button>', ab = '<button type="button" class="btn btn-sm" onclick="RSAUTH.mfaAbort()">Abbrechen</button>';
      t.textContent = 'Zweiter Faktor';
      if (mfaCur === 'more') {
        var os = mfaOpts();
        body.innerHTML = '<p class="muted-note">Wie möchtest du dich bestätigen?</p>' + (os.length ? os.map(function (o) { return '<button type="button" class="btn" onclick="RSAUTH.mfaGo(\'' + o[0] + '\')">' + o[1] + '</button>'; }).join('') : '<p class="muted-note"><b>Es gibt keine andere Option.</b></p>') +
          '<button type="button" class="btn btn-sm" onclick="RSAUTH.mfaBackOpt()">Zurück</button>' + ab;
        return true;
      }
      if (mfaCur === 'device') {
        var dv = mfaDev, tx;
        if (!dv) tx = '<p class="muted-note">Anfrage wird gesendet …</p>';
        else if (dv.err) tx = '<p class="muted-note">' + esc(dv.err) + '</p>';
        else if (!dv.others) tx = '<p class="muted-note"><b>Du bist gerade auf keinem anderen Gerät angemeldet.</b> Wähle unter „Weitere Optionen“ eine andere Möglichkeit.</p>';
        else if (dv.state === 'denied') tx = '<p class="muted-note">Die Anmeldung wurde auf dem anderen Gerät abgelehnt.</p><button type="button" class="btn" onclick="RSAUTH.mfaDevStart()">Erneut senden</button>';
        else if (dv.state === 'expired') tx = '<p class="muted-note">Die Anfrage ist abgelaufen.</p><button type="button" class="btn" onclick="RSAUTH.mfaDevStart()">Erneut senden</button>';
        else tx = '<p class="muted-note">Wir haben eine Anfrage an deine anderen angemeldeten Geräte geschickt. Öffne Rätslio dort und tippe auf <b>OK</b>. Es muss die Zahl <b style="font-size:1.3em;letter-spacing:2px">' + esc(dv.num) + '</b> angezeigt werden.</p>';
        body.innerHTML = '<p class="muted-note">Bestätige die Anmeldung auf einem anderen Gerät, auf dem du schon angemeldet bist.</p>' + tx + more + ab;
        return true;
      }
      if (mfaCur === 'email') {
        body.innerHTML = (mfaSent ? '<p class="muted-note">Wir haben einen 6-stelligen Code an <b>' + esc(mfaM.to) + '</b> geschickt. Er gilt 10 Minuten.</p>' + field('acct-mfa-mail', 'Code aus der E-Mail', 'text', 'one-time-code') +
            '<button type="button" class="btn btn-primary" onclick="RSAUTH.mfaMailLogin()">Anmelden</button><button type="button" class="btn btn-sm" onclick="RSAUTH.mfaMailGo()">Neuen Code senden</button>'
          : '<p class="muted-note">Wir senden einen 6-stelligen Code an <b>' + esc(mfaM.to) + '</b>.</p><button type="button" class="btn btn-primary" onclick="RSAUTH.mfaMailGo()">Code senden</button>') + more + ab;
        var ei = $('acct-mfa-mail'); if (ei) { ei.setAttribute('inputmode', 'numeric'); ei.focus(); ei.addEventListener('keydown', function (e) { if (e.key === 'Enter') RSAUTH.mfaMailLogin(); }); }
        return true;
      }
      body.innerHTML = '<p class="muted-note">Öffne deine Authenticator-App und gib den 6-stelligen Code für Rätslio ein.</p>' + field('acct-mfa', 'Code aus der App', 'text', 'one-time-code') +
        '<button type="button" class="btn btn-primary" onclick="RSAUTH.mfaLogin()">Anmelden</button>' + more + '<button type="button" class="btn btn-sm" onclick="RSAUTH.mfaRecView()">Handy verloren? Wiederherstellungscode</button>' + ab;
      var oi = $('acct-mfa'); if (oi) { oi.setAttribute('inputmode', 'numeric'); oi.focus(); oi.addEventListener('keydown', function (e) { if (e.key === 'Enter') RSAUTH.mfaLogin(); }); }
      return true;
    }
    if (view === 'mfarec') {
      t.textContent = 'Wiederherstellungscode';
      body.innerHTML = '<p class="muted-note">Gib einen deiner Wiederherstellungscodes ein. Er wird danach ungültig und der Authenticator wird entfernt; richte ihn anschließend unter „Einstellungen“ neu ein.</p>' + field('acct-mfarec', 'Wiederherstellungscode', 'text', 'off', 'XXXXX-XXXXX') +
        '<button type="button" class="btn btn-primary" onclick="RSAUTH.mfaRecUse()">Code einlösen</button><button type="button" class="btn btn-sm" onclick="RSAUTH.mfaBack()">Zurück</button><button type="button" class="btn btn-sm" onclick="RSAUTH.mfaAbort()">Abbrechen</button>';
      return true;
    }
    return false;
  }
  /* Zweiten Faktor erfolgreich abgeschlossen: neue Tokens übernehmen und anmelden */
  async function mfaFinish(tokens) {
    mfaStopPoll();
    var s = await tfApply(tokens);
    if (!s) { msg('Die Sitzung konnte nicht übernommen werden. Bitte melde dich neu an.', 'error'); return; }
    mfaDone = true; mfaSess = null; mfaDev = null; view = 'login'; loggedIn(s); msg('Angemeldet.', 'success'); sync();
  }
  Object.assign(RSAUTH, {
    mfaGo: function (m) {
      if (m !== 'device') mfaStopPoll();
      if (m !== 'device' && mfaCur === 'more' && mfaPrev === 'device' && m !== 'more') mfaDev = null;
      mfaCur = m; mfaSent = false; msg(''); render();
      if (m === 'device') RSAUTH.mfaDevStart();
      else if (m === 'totp') msg('Jetzt noch den 6-stelligen Code aus deiner Authenticator-App eingeben.', 'info');
      else if (m === 'email') msg('');
    },
    mfaMore: function () { mfaPrev = mfaCur; mfaCur = 'more'; msg(''); render(); },
    mfaBackOpt: function () { mfaCur = mfaPrev || 'totp'; mfaPrev = ''; msg(''); render(); },
    mfaDevStart: async function () {
      mfaStopPoll(); mfaDev = null; render(); msg('');
      var r = await tfCall('devstart'); if (view !== 'mfa' || !(mfaCur === 'device' || mfaCur === 'more')) return;
      if (!r.ok) { mfaDev = { err: r.error || 'Die Anfrage konnte nicht gesendet werden.' }; render(); return; }
      mfaDev = { others: r.others || 0, id: r.id, num: r.num, state: 'wait' }; render();
      if (!r.id) return;
      var id = r.id;
      mfaPoll = setInterval(async function () {
        if (mfaPollBusy) return; mfaPollBusy = true;
        try {
          var c = await tfCall('devcheck', { id: id });
          if (!mfaDev || mfaDev.id !== id || view !== 'mfa') { mfaStopPoll(); return; }
          if (c.ok && c.status === 'approved' && c.tokens) { await mfaFinish(c.tokens); return; }
          if (c.ok && (c.status === 'denied' || c.status === 'expired')) { mfaStopPoll(); mfaDev.state = c.status; render(); }
          else if (!c.ok && c.error) { mfaStopPoll(); mfaDev = { err: c.error }; render(); }
        } finally { mfaPollBusy = false; }
      }, 2500);
    },
    mfaMailGo: async function () {
      msg('Code wird gesendet …', 'info');
      var r = await tfCall('mailsend'); if (!r.ok) { msg(r.error || 'Fehlgeschlagen.', 'error'); return; }
      mfaSent = true; if (r.to) mfaM.to = r.to; render(); msg('Wir haben dir einen Code per E-Mail geschickt.', 'success');
    },
    mfaMailLogin: async function () {
      var c = val('acct-mfa-mail').replace(/\s/g, ''); if (!/^\d{6}$/.test(c)) { msg('Bitte den 6-stelligen Code eingeben.', 'warning'); return; }
      msg('Wird geprüft …', 'info');
      var r = await tfCall('mailverify', { code: c }); if (!r.ok || !r.tokens) { msg(r.error || 'Der Code stimmt nicht.', 'error'); return; }
      await mfaFinish(r.tokens);
    },
    mfaLogin: async function () {
      var c = val('acct-mfa').replace(/\s/g, ''); if (!/^\d{6}$/.test(c)) { msg('Bitte den 6-stelligen Code eingeben.', 'warning'); return; }
      msg('Wird geprüft …', 'info');
      var f = await mfaFactors(); if (!f.ver) { msg('Kein Zweitfaktor gefunden. Bitte melde dich neu an.', 'error'); return; }
      var r; try { r = await sb.auth.mfa.challengeAndVerify({ factorId: f.ver.id, code: c }); } catch (x) { r = { error: x }; }
      if (r.error) { msg(mfaErr(r.error), 'error'); return; }
      var s = (await sb.auth.getSession()).data.session; mfaDone = true; mfaSess = null; view = 'login'; loggedIn(s); msg('Angemeldet.', 'success'); sync();
    },
    mfaRecView: function () { view = 'mfarec'; msg(''); render(); },
    mfaBack: function () { view = 'mfa'; msg(''); render(); },
    mfaAbort: async function () { mfaStopPoll(); mfaDev = null; mfaSess = null; mfaDone = false; try { await sb.auth.signOut({ scope: 'local' }); } catch (x) {} view = 'login'; render(); msg(''); },
    mfaRecUse: async function () {
      var c = val('acct-mfarec'); if (c.replace(/[^A-Za-z0-9]/g, '').length < 10) { msg('Bitte den ganzen Code eingeben.', 'warning'); return; }
      msg('Wird geprüft …', 'info');
      var r = await mfaCall('use', { code: c }); if (!r.ok) { msg(r.error || 'Der Code ist ungültig.', 'error'); return; }
      try { await sb.auth.refreshSession(); } catch (x) {}
      var s = (await sb.auth.getSession()).data.session; mfaSess = null; view = 'login'; mfaDone = false;
      if (!s) { loggedIn(null); return; }
      loggedIn(s); /* prüft, ob E-Mail-Code oder Gerät noch als Zweitfaktor nötig sind */ sync();
      setTimeout(function () { if (mfaDone) msg('Angemeldet. Die Authenticator-App wurde entfernt. Richte sie unter „Einstellungen“ neu ein.', 'success'); }, 1500);
    },
    mfaMailSend: async function () {
      if (capOn() && !mfaCapT) { msg('Bitte bestätige zuerst das Captcha.', 'warning'); return; }
      msg('Wird gesendet …', 'info'); var r = await mfaCall('mailsend', { captchaToken: mfaCapT || undefined }); mfaCapT = ''; if (!r.ok) { msg(r.error || 'Fehlgeschlagen.', 'error'); return; }
      mfaMail = true; mfaLoad(); msg('Wir haben dir einen Code per E-Mail geschickt.', 'success');
    },
    mfaAsk: async function (what) {
      mfaMail = false; mfaAskFor = what; mfaHasPw = null; msg(''); mfaLoad();
      var m = await mfaCall('method'); if (mfaAskFor !== what) return;
      mfaHasPw = m && m.ok ? m.password : null;
      if (mfaHasPw === false && !capOn()) await RSAUTH.mfaMailSend(); else mfaLoad(); /* ohne Passwort: Code per E-Mail (nach Captcha) */
    },
    mfaPwCancel: function () { mfaMail = false; mfaHasPw = null; mfaAskFor = ''; mfaPw = ''; msg(''); mfaLoad(); },
    mfaPwGo: async function () {
      var pw = val('acct-mfa-pw'), what = mfaAskFor; if (!pw) { msg(mfaMail ? 'Bitte den Code aus der E-Mail eingeben.' : 'Bitte dein Passwort eingeben.', 'warning'); return; }
      if (!mfaMail && capOn() && !mfaCapT) { msg('Bitte bestätige zuerst das Captcha.', 'warning'); return; }
      var cred = mfaMail ? { emailcode: pw } : { password: pw, captchaToken: mfaCapT || undefined }; mfaCapT = '';
      msg('Wird geprüft …', 'info');
      if (/^(email|dev)_(on|off)$/.test(what)) {
        var mo = what.split('_'), r = await tfCall('set', Object.assign({ method: mo[0] === 'dev' ? 'device' : 'email', on: mo[1] === 'on' }, cred));
        if (!r.ok) { msg(r.error || 'Fehlgeschlagen.', 'error'); return; }
        if (r.tokens) await tfApply(r.tokens);
        mfaAskFor = ''; mfaMail = false; msg((mo[0] === 'dev' ? 'Bestätigung auf anderem Gerät' : 'Code per E-Mail') + (mo[1] === 'on' ? ' ist aktiv.' : ' ist ausgeschaltet.'), 'success'); mfaLoad(); return;
      }
      if (what === 'start') {
        var v = await mfaCall('verify', cred); if (!v.ok) { msg(v.error || 'Prüfung fehlgeschlagen.', 'error'); return; }
        mfaPw = v.proof; mfaAskFor = ''; RSAUTH.mfaStart(); return;
      }
      if (what === 'codes') {
        if (!confirm('Neue Codes erzeugen? Die alten Codes werden ungültig.')) return;
        var k = await mfaCall('create', cred); if (!k.ok) { msg(k.error || 'Fehlgeschlagen.', 'error'); return; }
        mfaAskFor = ''; mfaCodes = k.codes; msg(''); mfaLoad(); return;
      }
      if (what === 'off') {
        if (!confirm('Die Authenticator-App wirklich ausschalten?')) return;
        var d = await mfaCall('disable', cred); if (!d.ok) { msg(d.error || 'Fehlgeschlagen.', 'error'); return; }
        mfaAskFor = ''; msg('Authenticator-App ist ausgeschaltet.', 'success'); mfaLoad();
      }
    },
    mfaStart: async function () {
      msg('Wird vorbereitet …', 'info');
      var f = await mfaFactors();
      for (var i = 0; i < f.all.length; i++) if (f.all[i].status !== 'verified') { try { await sb.auth.mfa.unenroll({ factorId: f.all[i].id }); } catch (x) {} }
      var r; try { r = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Authenticator ' + new Date().toISOString().slice(0, 10) }); } catch (x) { r = { error: x }; }
      if (r.error) { msg(mfaErr(r.error), 'error'); return; }
      mfaEnr = { id: r.data.id, secret: r.data.totp.secret, uri: r.data.totp.uri, qr: r.data.totp.qr_code }; msg(''); mfaLoad();
    },
    mfaConfirm: async function () {
      var c = val('acct-mfa-new').replace(/\s/g, ''); if (!/^\d{6}$/.test(c)) { msg('Bitte den 6-stelligen Code eingeben.', 'warning'); return; }
      var r; try { r = await sb.auth.mfa.challengeAndVerify({ factorId: mfaEnr.id, code: c }); } catch (x) { r = { error: x }; }
      if (r.error) { msg(mfaErr(r.error), 'error'); return; }
      mfaEnr = null; var k = await mfaCall('create', { proof: mfaPw }); mfaPw = '';
      if (k.ok && k.codes) { mfaCodes = k.codes; msg('Zwei-Faktor-Anmeldung ist aktiv. Sichere jetzt deine Wiederherstellungscodes.', 'success'); }
      else msg('Aktiv, aber die Wiederherstellungscodes konnten nicht erstellt werden: ' + (k.error || 'unbekannter Fehler') + ' Erzeuge sie unter „Neue Wiederherstellungscodes“.', 'warning');
      mfaLoad();
    },
    mfaCancel: async function () { var id = mfaEnr && mfaEnr.id; mfaEnr = null; mfaPw = ''; if (id) { try { await sb.auth.mfa.unenroll({ factorId: id }); } catch (x) {} } msg(''); mfaLoad(); },
    mfaCodesDone: function () { mfaCodes = null; msg(''); mfaLoad(); },
    mfaCopy: async function () { try { await navigator.clipboard.writeText(mfaCodes.join('\n')); msg('Kopiert.', 'success'); } catch (x) { msg('Kopieren nicht möglich. Markiere die Codes und kopiere sie von Hand.', 'warning'); } },
    mfaSave: function () {
      try { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['Rätslio Wiederherstellungscodes (jeder nur einmal gültig)\n\n' + mfaCodes.join('\n') + '\n'], { type: 'text/plain' })); a.download = 'raetslio-wiederherstellungscodes.txt'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000); } catch (x) { msg('Speichern nicht möglich.', 'warning'); }
    }
  });
