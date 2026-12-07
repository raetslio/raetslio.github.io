  /* ---------- Zwei-Faktor-Anmeldung (TOTP) mit Wiederherstellungscodes ---------- */
  /* Supabase-MFA (Authentication > MFA > TOTP muss aktiv sein). Wiederherstellungscodes: Edge Function "mfa-recovery" + supabase/mfa.sql.
     Wer einen Zweitfaktor hat, muss ihn nach JEDER Anmeldeart (Passwort, Code per E-Mail, Google, GitHub, Passkey) bestätigen (Sitzungsstufe aal2). */
  var mfaDone = false, mfaSess = null, mfaEnr = null, mfaCodes = null, mfaAskFor = '', mfaPw = '', mfaMail = false, mfaHasPw = null, mfaCapT = '';
  function mfaErr(e) {
    var c = e && e.code, m = (e && e.message) || '';
    if (c === 'mfa_verification_failed' || /invalid.*(totp|code)/i.test(m)) return 'Der Code stimmt nicht. Prüfe die Uhrzeit deines Geräts und gib den aktuellen Code ein.';
    if (/mfa.*(not enabled|disabled)|enroll.*not.*enabled/i.test(c + ' ' + m)) return 'Die Zwei-Faktor-Anmeldung ist in Supabase noch nicht aktiviert (Authentication → Sign In / Providers → Multi-Factor).';
    return err(e);
  }
  async function mfaCheck(session) {
    if (mfaSess && (view === 'mfa' || view === 'mfarec')) { mfaSess = session; return; } /* Fenster ist schon offen */
    var a; try { a = await sb.auth.mfa.getAuthenticatorAssuranceLevel(); } catch (x) { a = {}; }
    var d = a && a.data;
    if (d && d.nextLevel === 'aal2' && d.currentLevel !== 'aal2') {
      user = null; mfaSess = session; mfaDone = false; view = 'mfa';
      if (!ON_LOGIN) { toLogin(); return; }
      var m = $('acct-modal'); if (m) m.setAttribute('data-open', 'true');
      render(); msg('Jetzt noch den 6-stelligen Code aus deiner Authenticator-App eingeben.', 'info'); return;
    }
    mfaDone = true; loggedIn(session);
  }
  async function mfaFactors() {
    var r; try { r = await sb.auth.mfa.listFactors(); } catch (x) { return { ver: null, all: [] }; }
    var all = (r.data && r.data.all) || [];
    return { ver: all.filter(function (f) { return f.factor_type === 'totp' && f.status === 'verified'; })[0] || null, all: all };
  }
  function mfaCapDraw() {
    mfaCapT = ''; if (!capOn() || mfaMail || !$('acct-mfa-cap')) return;
    function draw() { var c = $('acct-mfa-cap'); if (!c || !window.turnstile) return; try { window.turnstile.render(c, { sitekey: TURNSTILE_SITE_KEY, language: 'de', callback: function (t) { mfaCapT = t; if (mfaHasPw === false && !mfaMail && mfaAskFor) RSAUTH.mfaMailSend(); }, 'expired-callback': function () { mfaCapT = ''; }, 'error-callback': function () { mfaCapT = ''; } }); } catch (e) {} }
    if (!window.turnstile && !document.querySelector('script[src*="turnstile/v0/api.js"]')) { var sc = document.createElement('script'); sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; sc.async = true; document.head.appendChild(sc); }
    if (window.turnstile) draw(); else { var n = 0, iv = setInterval(function () { if (window.turnstile || ++n > 40) { clearInterval(iv); draw(); } }, 250); }
  }
  async function mfaCall(action, extra) {
    try { var r = await sb.functions.invoke('mfa-recovery', { body: Object.assign({ action: action }, extra || {}) }); return r.data || { ok: false, error: 'Keine Antwort vom Server.' }; }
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
    var head = '<div class="panel-subblock"><span style="font-weight:600">Zwei-Faktor-Anmeldung (Authenticator-App)</span>';
    if (mfaCodes) { box.innerHTML = head + mfaCodesHtml() + '</div>'; return; }
    if (mfaAskFor) {
      var tx = { start: 'Zum Aktivieren der Zwei-Faktor-Anmeldung', codes: 'Zum Erneuern der Wiederherstellungscodes', off: 'Zum Deaktivieren der Zwei-Faktor-Anmeldung' }[mfaAskFor];
      var nopw = mfaHasPw === false && !mfaMail;
      box.innerHTML = head + '<p class="muted-note">' + tx + ' ' + (mfaMail ? 'bitte den Code aus der E-Mail eingeben.</p>' + field('acct-mfa-pw', 'Code aus der E-Mail', 'text', 'one-time-code') : nopw ? 'senden wir dir einen Code per E-Mail. Bitte bestätige kurz das Captcha.</p>' + (capOn() ? '<div id="acct-mfa-cap" style="display:flex;justify-content:center;min-height:65px;margin:4px 0"></div>' : '') : 'bitte dein Passwort eingeben.</p>' + field('acct-mfa-pw', 'Passwort', 'password', 'current-password') + (capOn() ? '<div id="acct-mfa-cap" style="display:flex;justify-content:center;min-height:65px;margin:4px 0"></div>' : '')) +
        (nopw ? '' : '<button type="button" class="btn btn-primary btn-sm" onclick="RSAUTH.mfaPwGo()">Weiter</button> ') + '<button type="button" class="btn btn-sm" onclick="RSAUTH.mfaPwCancel()">Abbrechen</button></div>';
      mfaCapDraw(); var pi = $('acct-mfa-pw'); if (pi) { pi.focus(); pi.addEventListener('keydown', function (e) { if (e.key === 'Enter') RSAUTH.mfaPwGo(); }); }
      return;
    }
    if (mfaEnr) { box.innerHTML = head + mfaEnrollHtml() + '</div>'; var i = $('acct-mfa-new'); if (i) i.setAttribute('inputmode', 'numeric'); return; }
    var f = await mfaFactors(); box = $('acct-mfabox'); if (!box || mfaEnr || mfaCodes) return;
    if (f.ver) {
      var st = await mfaCall('status'), left = st && st.ok ? st.remaining : null;
      box = $('acct-mfabox'); if (!box || mfaEnr || mfaCodes) return;
      box.innerHTML = head + '<p class="muted-note">Aktiv. Bei jeder Anmeldung brauchst du zusätzlich einen Code aus deiner App.' + (left === null ? '' : ' Noch <b>' + left + '</b> Wiederherstellungscode' + (left === 1 ? '' : 's') + (left < 3 ? ' – erzeuge bald neue.' : '.')) + '</p>' +
        '<button type="button" class="btn btn-sm" onclick="RSAUTH.mfaAsk(\'codes\')">Neue Wiederherstellungscodes</button> <button type="button" class="btn btn-sm" onclick="RSAUTH.mfaAsk(\'off\')">Ausschalten</button></div>';
    } else {
      box.innerHTML = head + '<p class="muted-note">Schützt dein Konto auch dann, wenn jemand dein Passwort kennt. Empfohlen.</p><button type="button" class="btn btn-sm" onclick="RSAUTH.mfaAsk(\'start\')">Einrichten</button></div>';
    }
  }
  function mfaView(body, t) {
    if (view === 'mfa') {
      t.textContent = 'Zweiter Faktor';
      body.innerHTML = '<p class="muted-note">Öffne deine Authenticator-App und gib den 6-stelligen Code für Rätslio ein.</p>' + field('acct-mfa', 'Code aus der App', 'text', 'one-time-code') +
        '<button type="button" class="btn btn-primary" onclick="RSAUTH.mfaLogin()">Anmelden</button><button type="button" class="btn btn-sm" onclick="RSAUTH.mfaRecView()">Handy verloren? Wiederherstellungscode</button><button type="button" class="btn btn-sm" onclick="RSAUTH.mfaAbort()">Abbrechen</button>';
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
  Object.assign(RSAUTH, {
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
    mfaAbort: async function () { mfaSess = null; mfaDone = false; try { await sb.auth.signOut({ scope: 'local' }); } catch (x) {} view = 'login'; render(); msg(''); },
    mfaRecUse: async function () {
      var c = val('acct-mfarec'); if (c.replace(/[^A-Za-z0-9]/g, '').length < 10) { msg('Bitte den ganzen Code eingeben.', 'warning'); return; }
      msg('Wird geprüft …', 'info');
      var r = await mfaCall('use', { code: c }); if (!r.ok) { msg(r.error || 'Der Code ist ungültig.', 'error'); return; }
      try { await sb.auth.refreshSession(); } catch (x) {}
      var s = (await sb.auth.getSession()).data.session; mfaSess = null; view = 'login';
      if (!s) { mfaDone = false; loggedIn(null); return; }
      mfaDone = true; loggedIn(s); sync(); msg('Angemeldet. Der Zweitfaktor wurde entfernt. Richte ihn unter „Einstellungen“ neu ein.', 'success');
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
        if (!confirm('Zwei-Faktor-Anmeldung wirklich ausschalten? Dein Konto ist dann nur noch durch die normale Anmeldung geschützt.')) return;
        var d = await mfaCall('disable', cred); if (!d.ok) { msg(d.error || 'Fehlgeschlagen.', 'error'); return; }
        mfaAskFor = ''; msg('Zwei-Faktor-Anmeldung ist ausgeschaltet.', 'success'); mfaLoad();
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
