  /* ---------- Sicherheit: Datenleck-Prüfung, Sperre nach Fehlversuchen, erneute Bestätigung ---------- */
  /* Passwort gegen bekannte Datenlecks prüfen (Have I Been Pwned, k-Anonymität: nur die ersten 5 Zeichen des SHA-1-Hashes verlassen das Gerät). Bei Netzfehler wird nicht blockiert. */
  async function pwLeaked(pw) {
    try {
      if (!window.crypto || !crypto.subtle) return false;
      var buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(pw));
      var hex = Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('').toUpperCase();
      var ctl = new AbortController(), to = setTimeout(function () { ctl.abort(); }, 4000), res;
      try { res = await fetch('https://api.pwnedpasswords.com/range/' + hex.slice(0, 5), { headers: { 'Add-Padding': 'true' }, signal: ctl.signal }); } finally { clearTimeout(to); }
      if (!res.ok) return false;
      var lines = (await res.text()).split('\n'), suf = hex.slice(5);
      for (var i = 0; i < lines.length; i++) { var q = lines[i].trim().split(':'); if (q[0] === suf && parseInt(q[1], 10) > 0) return true; }
    } catch (e) {}
    return false;
  }
  /* Passwortregel (muss zu Supabase passen: Authentication -> Passwords -> Mindestlänge 8 + Kleinbuchstaben, Großbuchstaben, Zahlen) */
  function pwRule(p) {
    p = String(p || '');
    if (p.length < 8) return 'Das Passwort muss mindestens 8 Zeichen haben.';
    if (!/[a-zäöüß]/.test(p)) return 'Das Passwort braucht mindestens einen Kleinbuchstaben.';
    if (!/[A-ZÄÖÜ]/.test(p)) return 'Das Passwort braucht mindestens einen Großbuchstaben.';
    if (!/[0-9]/.test(p)) return 'Das Passwort braucht mindestens eine Zahl.';
    return '';
  }
  async function pwBad(p) {
    if (!(await pwLeaked(p))) return false;
    msg('Dieses Passwort taucht in bekannten Datenlecks auf und ist deshalb unsicher. Bitte wähle ein anderes.', 'warning'); return true;
  }
  /* Sperre nach 5 Fehlversuchen für 15 Minuten (Zusatz im Browser; die geräteweite Sperre pro E-Mail liegt in Supabase, siehe supabase/login_lockout.sql) */
  var LF_KEY = 'rs_login_fail', LF_MAX = 5, LF_WIN = 15 * 60000, LF_LOCK = 15 * 60000;
  function lfGet() { try { return JSON.parse(localStorage.getItem(LF_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function lfSet(o) { try { localStorage.setItem(LF_KEY, JSON.stringify(o)); } catch (e) {} }
  function lfWait(e) { var o = lfGet()[String(e).toLowerCase()]; return o && o.until > Date.now() ? Math.ceil((o.until - Date.now()) / 60000) : 0; }
  function lfFail(e) { var k = String(e).toLowerCase(), a = lfGet(), o = a[k] || { n: 0, t: 0, until: 0 }, now = Date.now(); if (now - o.t > LF_WIN) o.n = 0; o.n++; o.t = now; if (o.n >= LF_MAX) { o.until = now + LF_LOCK; o.n = 0; } a[k] = o; lfSet(a); }
  function lfClear(e) { var a = lfGet(); delete a[String(e).toLowerCase()]; lfSet(a); }
  /* Geräteweit: Zähler pro E-Mail liegt zusätzlich in Supabase (supabase/login_lockout_email.sql); lokal bleibt als Rückfall */
  async function lockWait(e) { var l = lfWait(e), r = 0; try { var x = await sb.rpc('login_lock_wait', { p_email: String(e).toLowerCase() }); r = Number(x && x.data) || 0; } catch (z) {} return Math.max(l, r); }
  async function lockFail(e) { lfFail(e); try { await sb.rpc('login_lock_fail', { p_email: String(e).toLowerCase() }); } catch (z) {} }
  async function lockClear(e) { lfClear(e); try { await sb.rpc('login_lock_clear', { p_email: String(e).toLowerCase() }); } catch (z) {} }
  /* Erneute Bestätigung vor heiklen Aktionen (Passwort, bei reinen Google-/GitHub-Konten Code per E-Mail). Gilt danach 5 Minuten. */
  var reauthAt = 0;
  function reauth(text) {
    if (!user || !user.email || Date.now() - reauthAt < 300000) return Promise.resolve(true);
    return new Promise(function (resolve) {
      var stage = hasEmailLogin() ? 'pw' : 'send', capT = '', capW = null, busy = false;
      var m = document.createElement('div'); m.className = 'modal-backdrop rs-confirm'; m.setAttribute('data-open', 'true'); m.setAttribute('data-rs-confirm', '1'); m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
      var card = document.createElement('div'); card.className = 'modal-card'; m.appendChild(card);
      function end(v) { document.removeEventListener('keydown', key, true); m.remove(); if (v) reauthAt = Date.now(); resolve(v); }
      function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); } }
      function note(t, k) { var n = card.querySelector('.rs-ra-msg'); if (n) { n.className = 'feedback-banner rs-ra-msg ' + (k || 'info') + (t ? '' : ' hidden'); n.textContent = t || ''; } }
      function capReset2() { capT = ''; try { if (window.turnstile && capW !== null) window.turnstile.reset(capW); } catch (e) {} }
      function capDraw() {
        capT = ''; capW = null; if (!capOn() || !$('rs-ra-cap')) return;
        (function d() {
          var c = $('rs-ra-cap'); if (!c) return;
          if (!window.turnstile) { if (!document.querySelector('script[src*="turnstile"]')) { var sc = document.createElement('script'); sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; sc.async = true; document.head.appendChild(sc); } setTimeout(d, 300); return; }
          try { capW = window.turnstile.render(c, { sitekey: TURNSTILE_SITE_KEY, language: 'de', callback: function (t) { capT = t; }, 'expired-callback': function () { capT = ''; }, 'error-callback': function () { capT = ''; } }); } catch (e) {}
        })();
      }
      function draw() {
        var h = '<h2 class="section-title">Bitte bestätige, dass du es bist</h2><p>' + esc(text) + '</p><div class="feedback-banner rs-ra-msg hidden"></div>';
        if (stage === 'pw') h += field('rs-ra-pw', 'Passwort', 'password', 'current-password');
        else if (stage === 'mfa') h += field('rs-ra-mfa', 'Code aus der Authenticator-App', 'text', 'one-time-code');
        else if (stage === 'send') h += '<p class="muted-note">Wir senden einen Code an ' + esc(user.email) + '.</p>';
        else if (stage === 'tfsend') h += '<p class="muted-note">Wir senden einen Code an ' + esc(tfTo) + '.</p>';
        else if (stage === 'tfcode') h += field('rs-ra-tf', 'Code aus der E-Mail', 'text', 'one-time-code');
        else h += field('rs-ra-code', 'Code aus der E-Mail', 'text', 'one-time-code');
        if (capOn() && stage !== 'code' && stage !== 'mfa' && stage !== 'tfsend' && stage !== 'tfcode') h += '<div id="rs-ra-cap" style="display:flex;justify-content:center;min-height:65px;margin:4px 0"></div>';
        h += '<div class="rs-confirm-actions"><button type="button" class="btn" id="rs-ra-no">Abbrechen</button><button type="button" class="btn btn-primary" id="rs-ra-ok">' + (stage === 'send' || stage === 'tfsend' ? 'Code senden' : 'Bestätigen') + '</button></div>';
        card.innerHTML = h; capDraw(); $('rs-ra-no').onclick = function () { end(false); }; $('rs-ra-ok').onclick = go;
        var f = card.querySelector('input'); if (f) f.focus();
      }
      var mfaFid = '', tfTo = '';
      /* Mit Zwei-Faktor: Die Bestätigung per Passwort/Code startet eine neue Sitzung auf Stufe 1 – Passwort ändern verlangt aber Stufe 2. */
      async function mfaStep() {
        var a; try { a = await sb.auth.mfa.getAuthenticatorAssuranceLevel(); } catch (x) { return false; }
        var d = a && a.data; if (!d || d.nextLevel !== 'aal2' || d.currentLevel === 'aal2') return false;
        var f = await mfaFactors();
        if (!f.ver) { /* kein eigener Authenticator: Code per E-Mail (Zweitfaktor "E-Mail") */
          var ts = await tfCall('state'); if (ts.ok && ts.tokens) await tfApply(ts.tokens);
          if (!ts.ok || !ts.email) return false;
          stage = 'tfsend'; tfTo = ts.to || ''; draw(); note('Bitte bestätige noch mit einem Code per E-Mail.', 'info'); return true;
        }
        mfaFid = f.ver.id; stage = 'mfa'; draw(); note('Bitte gib noch den Code aus deiner Authenticator-App ein.', 'info'); return true;
      }
      async function go() {
        if (busy) return;
        if (stage !== 'code' && stage !== 'mfa' && stage !== 'tfsend' && stage !== 'tfcode' && capOn() && !capT) { note('Bitte bestätige zuerst das Captcha.', 'warning'); return; }
        var o = capOn() ? { captchaToken: capT } : {}; busy = true;
        try {
          if (stage === 'pw') {
            var p = $('rs-ra-pw').value; if (!p) { note('Bitte Passwort eingeben.', 'warning'); return; }
            note('Wird geprüft …', 'info'); var r; otpGate = true;
            try { r = await sb.auth.signInWithPassword({ email: user.email, password: p, options: o }); } catch (x) { r = { error: x }; } finally { otpGate = false; }
            if (r.error) { note(err(r.error), 'error'); capReset2(); return; }
            if (await mfaStep()) return;
            end(true);
          } else if (stage === 'send') {
            note('Code wird gesendet …', 'info');
            var s = await sb.auth.signInWithOtp({ email: user.email, options: Object.assign({ shouldCreateUser: false }, o) });
            if (s.error) { note(err(s.error), 'error'); capReset2(); return; }
            stage = 'code'; draw(); note('Wir haben einen Code an ' + user.email + ' geschickt.', 'success');
          } else if (stage === 'tfsend') {
            note('Code wird gesendet …', 'info'); var tr = await tfCall('mailsend');
            if (!tr.ok) { note(tr.error || 'Fehlgeschlagen.', 'error'); return; }
            stage = 'tfcode'; draw(); note('Wir haben einen Code an ' + (tr.to || tfTo) + ' geschickt.', 'success');
          } else if (stage === 'tfcode') {
            var tc = ($('rs-ra-tf').value || '').replace(/\s/g, ''); if (!tc) { note('Bitte den Code aus der E-Mail eingeben.', 'warning'); return; }
            var tv = await tfCall('mailverify', { code: tc }); if (!tv.ok || !tv.tokens) { note(tv.error || 'Der Code stimmt nicht.', 'error'); return; }
            if (!(await tfApply(tv.tokens))) { note('Die Sitzung konnte nicht übernommen werden.', 'error'); return; }
            end(true);
          } else if (stage === 'mfa') {
            var mc = ($('rs-ra-mfa').value || '').replace(/\s/g, ''); if (!mc) { note('Bitte den Code aus deiner Authenticator-App eingeben.', 'warning'); return; }
            var mv = await sb.auth.mfa.challengeAndVerify({ factorId: mfaFid, code: mc });
            if (mv.error) { note(mfaErr(mv.error), 'error'); return; }
            end(true);
          } else {
            var c = $('rs-ra-code').value.replace(/\s/g, ''); if (!c) { note('Bitte den Code aus der E-Mail eingeben.', 'warning'); return; }
            var v = await sb.auth.verifyOtp({ email: user.email, token: c, type: 'email' });
            if (v.error) { note(err(v.error), 'error'); return; }
            if (await mfaStep()) return;
            end(true);
          }
        } finally { busy = false; }
      }
      document.addEventListener('keydown', key, true); document.body.appendChild(m); draw();
    });
  }

  /* ---------- Öffentliche API ---------- */
  /* Knopf „Beta-Version“ (Einstellungen → Version) */
  window.rsBetaTap = async function (btn) {
    if (location.pathname.indexOf('/beta/') === 0) return rsTopToast('Du nutzt gerade die Beta-Version');
    if (btn) btn.disabled = true;
    var d = null;
    try { d = (await sb.functions.invoke('beta', { body: { action: 'tester_status' } })).data; } catch (e) {}
    if (btn) btn.disabled = false;
    if (d && d.ok && d.tester) return rsTopToast('Du kannst bereits die Beta-Version nutzen, tippe ', 'success', { href: '/beta/', text: 'hier', after: ', um zur Beta-Seite zu kommen' });
    location.href = '/beta/getbeta/';
  };
  window.RSAUTH = {
    rpc: function (name, args) { return sb ? sb.rpc(name, args) : Promise.reject(new Error('offline')); },
    invoke: function (name, body) { return sb ? sb.functions.invoke(name, { body: body }) : Promise.reject(new Error('offline')); },
    open: function () {
      var m = $('acct-modal'); if (!m) return;
      if (ON_SUPPORT && !user) { location.href = '/beta/login/?next=' + encodeURIComponent('/beta/support/'); return; }
      if (GATE && !ON_LOGIN && !user) { toLogin(); return; }
      /* Eingeloggt: „Einstellungen“ ist eine eigene Seite. Einrichtungs-Schritte (Passkey, Passwort) bleiben Fenster. */
      if (user && !ON_LOGIN && view === 'login' && typeof window.rsShowKonto === 'function' && window.rsShowKonto()) return; /* Konto ohne Neuladen */
      if (user && !ON_KONTO && !ON_LOGIN && view === 'login') { try { sessionStorage.setItem('rs_konto_back', location.pathname + location.search); } catch (e) {} location.href = '/beta/einstellungen/'; return; }
       m.setAttribute('data-open', 'true'); msg(''); render(); var f = m.querySelector('input'); if (f) f.focus(); },
    close: function () { if (ON_LOGIN) return; if (document.body.classList.contains('rs-konto') && view === 'login') return; clearWelcome(); welcome = false; var m = $('acct-modal'); if (m) m.setAttribute('data-open', 'false'); },
    show: function (v) { view = v; msg(''); render(); },
    login: async function () {
      var e = val('acct-email').trim(), p = val('acct-pw'); if (!e || !p) { msg('Bitte E-Mail und Passwort eingeben.', 'warning'); return; }
      var lw = await lockWait(e); if (lw) { msg('Zu viele Fehlversuche. Bitte warte noch ' + lw + ' Minute' + (lw > 1 ? 'n' : '') + ' oder melde dich mit Passkey, Google oder einem Code per E-Mail an.', 'warning'); return; }
      if (capNeed()) return;
      msg('Anmelden …', 'info');
      otpGate = true; var r;
      try { r = await sb.auth.signInWithPassword({ email: e, password: p, options: capOpt() }); } finally { otpGate = false; }
      if (r.error) { capReset(); if (r.error.code === 'invalid_credentials' || /invalid login/i.test(r.error.message || '')) await lockFail(e); msg(err(r.error), 'error'); return; }
      lockClear(e);
      try { localStorage.setItem('rs_pw_email', e.toLowerCase()); } catch (x) {}
      /* Zweiter Faktor (Authenticator, E-Mail-Code, anderes Gerät) folgt in loggedIn -> mfaCheck (05c-mfa.js) und wird vom Server erzwungen */
      markFresh(); loggedIn(r.data.session); msg('Angemeldet.', 'success'); sync();
    },
    register: async function () {
      var e = val('acct-email').trim(), p = val('acct-pw'); if (!e || !p) { msg('Bitte E-Mail und Passwort eingeben.', 'warning'); return; } var pr = pwRule(p); if (pr) { msg(pr, 'warning'); return; }
      if (capNeed()) return;
      if (await pwBad(p)) return;
      msg('Konto wird erstellt …', 'info');
      var r = await sb.auth.signUp({ email: e, password: p, options: Object.assign({ emailRedirectTo: location.origin + location.pathname }, capOpt()) });
      if (r.error) { capReset(); msg(err(r.error), 'error'); return; }
      try { localStorage.setItem('rs_pk_new', e.toLowerCase()); localStorage.setItem('rs_prof_new', e.toLowerCase()); } catch (x) {} /* danach Profil und Passkey vorschlagen */
      if (r.data.session) { markFresh(); loggedIn(r.data.session); sync(); }
      else { view = 'login'; render(); msg('Fast geschafft: Wir haben dir eine Bestätigungsmail geschickt. Klicke auf den Link darin. Danach schlagen wir dir vor, einen Passkey einzurichten.', 'success'); }
    },
    forgot: async function () {
      var e = val('acct-email').trim(); if (!e) { msg('Bitte deine E-Mail-Adresse eingeben.', 'warning'); return; }
      if (capNeed()) return;
      var r = await sb.auth.resetPasswordForEmail(e, Object.assign({ redirectTo: location.origin + location.pathname }, capOpt()));
      capReset();
      if (r.error) { msg(err(r.error), 'error'); return; }
      msg('Falls ein Konto mit dieser E-Mail existiert, ist ein Link zum Zurücksetzen unterwegs.', 'success');
    },
    setNewPassword: async function () {
      var a = val('acct-pw1'), b = val('acct-pw2');
      var pr = pwRule(a); if (pr) { msg(pr, 'warning'); return; }
      if (a !== b) { msg('Die Passwörter stimmen nicht überein.', 'warning'); return; }
      if (await pwBad(a)) return;
      var r = await sb.auth.updateUser({ password: a, data: { pw_set: true } });
      if (r.error) { msg(err(r.error), 'error'); return; }
      var wasWelcome = welcome; welcome = false; clearWelcome();
      view = 'login'; render(); msg(wasWelcome ? 'Passwort gespeichert. Willkommen bei Rätslio? – du bist angemeldet.' : 'Passwort geändert. Du bist angemeldet.', 'success'); sync(); if (ON_LOGIN) { try { if (wasWelcome && user && user.email) localStorage.setItem('rs_prof_new', user.email.toLowerCase()); } catch (x) {} setTimeout(toApp, 900); return; } try { if (wasWelcome && user && user.email) localStorage.setItem('rs_prof_new', user.email.toLowerCase()); } catch (x) {} setTimeout(checkProf, 1000); setTimeout(checkPk, 1200); setTimeout(checkImport, 2000);
    },
    changePassword: async function () {
      var a = val('acct-pw1'); var pr = pwRule(a); if (pr) { msg(pr, 'warning'); return; }
      if (await pwBad(a)) return;
      if (!(await reauth('Zum Ändern deines Passworts brauchen wir noch einmal deine Bestätigung.'))) return;
      var r = await sb.auth.updateUser({ password: a, data: { pw_set: true } });
      if (r.error) { msg(err(r.error), 'error'); return; }
      $('acct-pw1').value = ''; msg('Passwort geändert.', 'success');
    },
    changeEmail: async function () {
      var e = val('acct-newmail').trim().toLowerCase(), pw = val('acct-mailpw');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { msg('Bitte gib eine gültige E-Mail-Adresse ein.', 'warning'); return; }
      if (user && user.email && e === user.email.toLowerCase()) { msg('Das ist bereits deine E-Mail-Adresse.', 'info'); return; }
      if (!pw) { msg('Bitte gib zur Bestätigung dein Passwort ein.', 'warning'); return; }
      if (capNeed()) return;
      msg('Passwort wird geprüft …', 'info');
      var c; otpGate = true;
      try { c = await sb.auth.signInWithPassword({ email: user.email, password: pw, options: capOpt() }); } catch (x) { c = { error: x }; } finally { otpGate = false; }
      capReset();
      if (c.error) { msg(err(c.error), 'error'); return; }
      mailNew = e; mailStage = 'send'; secOpen.sec = true; if (!cardKey) acctTab = 'm_pw'; render(); msg('');
      if (!capOn()) RSAUTH.mailSendCode();
    },
    mailSendCode: async function () {
      if (!user || !mailNew) return;
      if (capNeed()) return;
      msg('Code wird gesendet …', 'info');
      var r = await sb.auth.signInWithOtp({ email: user.email, options: Object.assign({ shouldCreateUser: false }, capOpt()) });
      capReset();
      if (r.error) { msg(err(r.error), 'error'); return; }
      mailStage = 'code'; render(); msg('Wir haben einen Code an ' + user.email + ' geschickt.', 'success');
    },
    mailVerify: async function () {
      var c = val('acct-mailcode').replace(/\s/g, ''); if (!c) { msg('Bitte den Code aus der E-Mail eingeben.', 'warning'); return; }
      msg('Code wird geprüft …', 'info');
      var r = await sb.auth.verifyOtp({ email: user.email, token: c, type: 'email' });
      if (r.error) { msg(err(r.error), 'error'); return; }
      var u = await sb.auth.updateUser({ email: mailNew }, { emailRedirectTo: location.origin + location.pathname });
      if (u.error) { msg(err(u.error), 'error'); return; }
      if (u.data && u.data.user) user = u.data.user;
      try { localStorage.setItem('rs_mail_pending', mailNew); localStorage.removeItem('rs_mail_notice'); } catch (x) {}
      var n = mailNew; mailStage = 'form'; mailNew = ''; render(); msg('Wir haben einen Bestätigungslink an ' + n + ' geschickt.', 'success');
    },
    mailCancel: function () { mailStage = 'form'; mailNew = ''; msg(''); render(); },
    mailRestart: function () { try { localStorage.removeItem('rs_mail_pending'); } catch (x) {} if (user) user.new_email = ''; mailStage = 'form'; msg(''); render(); },
    mailNoticeClose: function () { try { localStorage.removeItem('rs_mail_notice'); } catch (x) {} render(); },
    secToggle: function (k, o) { secOpen[k] = !!o; },
    tab: function (k) { acctTab = k; try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch (e) { try { window.scrollTo(0, 0); } catch (e2) {} } render(); tabUrl(); if (k === 'support' && window.rsHilfeTab) window.rsHilfeTab('chat'); },
    tabReset: function () { acctTab = ''; hashPending = hashTab(); },
    supportSend: async function () {
      var b = $('acct-sup-send'), tx = $('acct-sup-text'), tp = $('acct-sup-topic'), out = $('acct-sup-msg'); if (!b || !tx) return;
      var say = function (t, k) { if (out) { out.textContent = t || ''; out.className = 'feedback-banner ' + (k || 'info') + (t ? '' : ' hidden'); } };
      b.disabled = true; say('Nachricht wird gesendet …', 'info');
      var r = await RSAUTH.supportPost(tp ? tp.value : 'question', tx.value, 'Support (Einstellungen)', {});
      b.disabled = false; if (r.ok) tx.value = ''; say(r.text, r.kind);
    },
    leave: function () { if (typeof window.rsKontoLeave === 'function') window.rsKontoLeave(); else if (typeof window.switchMode === 'function') window.switchMode('start'); },
    setAccent: function (k) { if (typeof applyAccent !== 'function') return; applyAccent(k); if (typeof schedulePersist === 'function') schedulePersist(); render(); },
    setFav: function (v) { if (window.rsFav) rsFav.set(v); },
    setFont: function (v) { if (window.rsViewPrefs && rsViewPrefs.setFont) rsViewPrefs.setFont(v); },
    setNum: function (v) { if (window.rsNumSet) rsNumSet(v); },
    motionReady: function () { try { render(); } catch (e) {} },
    setMotion: function (el) { if (!window.rsMotion) return; var want = !!el.checked; rsMotion.set(want, function (ok) { el.checked = want ? !!ok : false; try { window.RSAUTH.motionReady(); } catch (e) {} }); },
    setView: function (k, on) { if (window.rsViewPrefs) window.rsViewPrefs.set(k, !!on); },
    setAccentCustom: function (hex, done) {
      if (typeof applyAccent !== 'function' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return;
      applyAccent('custom:' + hex.toLowerCase());
      if (done) { if (typeof schedulePersist === 'function') schedulePersist(); render(); }
    },
    setLink: function (on) { if (typeof appState === 'undefined' || !appState.print) return; appState.print.showLink = !!on; if (typeof renderPrintPreview === 'function') { try { renderPrintPreview(); } catch (e) {} } if (typeof schedulePersist === 'function') schedulePersist(); },
    /* Support-Nachricht senden (für die Seite /support/). Gibt { ok, kind, text } zurück, zeigt selbst nichts an. */
    remCall: async function (action, body) {
      try { var r = await sb.functions.invoke('user-push', { body: Object.assign({ action: action }, body || {}) }); if (r.error) return { ok: false, error: 'Keine Verbindung zum Server.' }; return r.data || { ok: false }; } catch (e) { return { ok: false, error: 'Keine Verbindung zum Server.' }; }
    },
    isLoggedIn: function () { return !!user; },
    cardRender: function (key, box) { cardKey = key; cardBox = box; msg(''); render(); },
    /* Andere offene Karte wird benutzt: nur nachladen, was leer ist; Eingaben bleiben stehen */
    cardFocus: function (key, box) {
      cardKey = key; cardBox = box;
      var cap = $('acct-captcha'); if (cap) { cap.innerHTML = ''; capInit(); }
      if (Array.prototype.some.call(box.querySelectorAll('div[id]'), function (d) { return d !== cap && !d.firstChild; })) { loadPasskeys(); atoLoad(); mfaLoad(); qrLoad(); if (key === 'erinnerung' && window.RSREM) RSREM.mount(); }
    },
    cardEnd: function () { cardKey = ''; cardBox = null; },
    reauthFor: function (t) { reauthAt = 0; return reauth(t); },
    kaPick: function (i) { kaSel = i; msg(''); render(); },
    kaBack: function () { kaSel = -1; msg(''); render(); },
    kaOther: function () { kaSkip = true; kaSel = -1; kaEdit = false; msg(''); render(); },
    kaShow: function () { kaSkip = false; kaSel = -1; view = 'login'; msg(''); render(); },
    kaEditTog: function () { kaEdit = !kaEdit; render(); },
    kaRow: function (i) { var el = $('rs-ka-r' + i), was = el && el.classList.contains('rs-ka-open'); Array.prototype.slice.call(document.querySelectorAll('.rs-ka-open')).forEach(function (x) { x.classList.remove('rs-ka-open'); }); if (el && !was) el.classList.add('rs-ka-open'); },
    kaDel: function (i) {
      var el = $('rs-ka-r' + i); if (el) { el.style.maxHeight = '0'; el.style.opacity = '0'; }
      setTimeout(function () { var l = kaGet(); l.splice(i, 1); kaSet(l); if (!l.length) { kaEdit = false; kaSkip = false; } render(); }, 290);
    },
    kaForgot: function () { var a = kaGet()[kaSel], e = a ? a.e : ''; view = 'forgot'; msg(''); render(); var f = $('acct-email'); if (f) f.value = e; },
    chatPost: async function (messages) {
      try {
        var r = await sb.functions.invoke('beta-support-chat', { body: { messages: messages } });
        if (r.error) { var st = r.error.context && r.error.context.status; return { ok: false, error: st === 404 ? 'Der KI-Support ist noch nicht eingerichtet. Du kannst dem Support direkt schreiben.' : 'Der KI-Support ist gerade nicht erreichbar. Bitte versuche es später erneut.' }; }
        return r.data || { ok: false, error: 'Keine Antwort erhalten.' };
      } catch (e) { return { ok: false, error: 'Der KI-Support ist gerade nicht erreichbar. Bitte versuche es später erneut.' }; }
    },
    supportPost: async function (topic, message, page, extra) {
      var m = String(message || '').trim(), t = topic || 'question', em = '';
      if (m.length < 5) return { ok: false, kind: 'warning', text: 'Bitte schreibe eine Nachricht (mindestens 5 Zeichen).' };
      if (!user) { /* ohne Anmeldung: E-Mail-Adresse für die Antwort nötig */
        em = String((extra && extra.email) || '').trim();
        if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(em) || em.length > 200) return { ok: false, kind: 'warning', text: 'Bitte gib eine gültige E-Mail-Adresse an, damit wir dir antworten können.' };
      }
      try {
        var r = await sb.functions.invoke('support', { body: { topic: t, message: m, page: page || location.pathname, ua: navigator.userAgent, ver: window.RS_VERSION || '', email: em, hp: (extra && extra.hp) || '' } });
        if (r.error) { var st = r.error.context && r.error.context.status; return { ok: false, kind: 'error', text: st === 404 ? 'Der Support ist noch nicht eingerichtet (Funktion „support“ fehlt). Bitte versuche es später erneut.' : 'Die Nachricht konnte nicht gesendet werden (' + (st ? 'Fehler ' + st : 'keine Verbindung') + '). Bitte versuche es später erneut.' }; }
        if (!r.data || !r.data.ok) return { ok: false, kind: 'error', text: ((r.data && r.data.error) || 'Die Nachricht konnte nicht gesendet werden.') + (r.data && r.data.code ? ' (' + r.data.code + ')' : '') };
        return { ok: true, kind: 'success', text: 'Danke! Deine Nachricht ist bei uns angekommen. Wir antworten dir per E-Mail.' };
      } catch (e) { return { ok: false, kind: 'error', text: 'Die Nachricht konnte nicht gesendet werden. Bitte versuche es später erneut.' }; }
    },
    inviteCustom: function (on) { try { localStorage.setItem('rs_invite_custom', on ? '1' : '0'); } catch (x) {} render(); },
    inviteMsg: function (v) { try { localStorage.setItem('rs_invite_msg', String(v || '').slice(0, 300)); } catch (x) {} var pv = $('acct-invite-prev'); if (pv) pv.innerHTML = invitePreviewText(); },
    invite: async function () {
      var e = val('acct-invite').trim(); if (!e) { msg('Bitte gib die E-Mail-Adresse der Person ein.', 'warning'); return; }
      msg('Einladung wird gesendet …', 'info');
      try {
        var r = await sb.functions.invoke('invite-user', { body: { email: e, message: inviteCustom() ? inviteMsgGet().trim() : '' } });
        if (r.error) { msg('Die Einladung konnte nicht gesendet werden. Bitte versuche es später erneut.', 'error'); return; }
        if (!r.data || !r.data.ok) { msg((r.data && r.data.error) || 'Die Einladung konnte nicht gesendet werden.', 'error'); return; }
        var f = $('acct-invite'); if (f) f.value = '';
        msg('Einladung an ' + e + ' wurde gesendet.', 'success');
      } catch (x) { msg('Keine Verbindung zum Server.', 'error'); }
    },
    logout: async function (quiet) { /* quiet: Aufruf über /logout, ohne jede Rückfrage */
      if (quiet !== true && !(await rsConfirm('Möchtest du dich wirklich abmelden?', { title: 'Abmelden?', ok: 'Abmelden', danger: true }))) return;
      try { if (location.pathname.indexOf('/beta/') === 0) localStorage.setItem('rs_beta_ok', String(Date.now())); } catch (e) {} /* Beta: Abmelden zum Testen der Anmeldeseite bleibt 12 Stunden erlaubt */
      clearTimeout(pushTimer); if (user) await sync();
      try { if (user) localStorage.removeItem(HK + '_' + user.id); } catch (e) {}
      try {
        var pe = (localStorage.getItem('rs_pw_email') || ''), ue = user && user.email ? user.email.toLowerCase() : '';
        if (user && ue && pe === ue) {
          var md = user.user_metadata || {}, nm = md.display_name || md.full_name || md.name || ue.split('@')[0], kl = kaGet(), ix = -1;
          kl.forEach(function (x, j) { if (x.e.toLowerCase() === ue) ix = j; });
          var pic = avatarUrl(); if (ix >= 0) { kl[ix].n = nm; if (pic) kl[ix].p = pic; else delete kl[ix].p; kaSet(kl); }
          else if (quiet !== true && await rsConfirm('Soll dieses Konto auf diesem Gerät gemerkt werden? Beim nächsten Mal meldest du dich dann mit einem Tipp und deinem Passwort an (und wenn aktiviert 2FA / Code per Email). Gespeichert werden nur Name, E-Mail und Profilbild, nie dein Passwort.', { title: 'Konto merken?', ok: 'Merken', cancel: 'Nicht merken' })) { var ne = { e: ue, n: nm }; if (pic) ne.p = pic; kl.push(ne); kaSet(kl); }
        }
        localStorage.removeItem('rs_pw_email');
      } catch (e) {}
      kaSkip = false; kaSel = -1; kaEdit = false;
      noAutoPk(); await sb.auth.signOut({ scope: 'local' }); loggedIn(null); view = 'login'; render(); msg('Abgemeldet.', 'info');
    },
    logoutAll: async function () {
      if (!(await rsConfirm('Du wirst auf allen Geräten abgemeldet, auch auf diesem. Danach musst du dich überall neu anmelden.', { title: 'Auf allen Geräten abmelden', ok: 'Überall abmelden', danger: true }))) return;
      try { if (location.pathname.indexOf('/beta/') === 0) localStorage.setItem('rs_beta_ok', String(Date.now())); } catch (e) {} /* Beta: Abmelden zum Testen der Anmeldeseite bleibt 12 Stunden erlaubt */
      clearTimeout(pushTimer); if (user) await sync();
      try { if (user) localStorage.removeItem(HK + '_' + user.id); } catch (e) {}
      noAutoPk(); var r = await sb.auth.signOut({ scope: 'global' });
      if (r && r.error) { msg(err(r.error), 'error'); return; }
      loggedIn(null); view = 'login'; render(); msg('Auf allen Geräten abgemeldet.', 'info');
    },
    printName: function () { return nameCustom || (user && user.email ? user.email.split('@')[0] : ''); },
    setAb: function (key, val) {
      if (typeof appState === 'undefined' || !appState.print) return;
      appState.print[key] = val;
      if (typeof rsApplyAbDefaults === 'function') rsApplyAbDefaults(true);
      if (typeof schedulePersist === 'function') schedulePersist();
      render();
    },
    deleteAccount: async function () {
      if (val('acct-del').trim().toUpperCase() !== 'LÖSCHEN') { msg('Bitte gib zur Bestätigung LÖSCHEN ein.', 'warning'); return; }
      if (!(await reauth('Zum endgültigen Löschen deines Kontos brauchen wir noch einmal deine Bestätigung.'))) return;
      clearTimeout(pushTimer);
      try { await sb.functions.invoke('beta-support-admin', { body: { action: 'self_delete_mail' } }); } catch (x) {}
      var r = await sb.rpc('delete_my_account');
      if (r.error) { msg('Konto konnte nicht gelöscht werden: ' + err(r.error), 'error'); return; }
      try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(HK) === 0) localStorage.removeItem(k); }); } catch (e) {}
      discardOwner = user ? user.id : null;
      noAutoPk(); await sb.auth.signOut().catch(function () {}); loggedIn(null); view = 'login'; render(); msg('Dein Konto wurde gelöscht. Wir haben dir eine Mail geschickt.', 'success');
    },
    google: async function () {
      try { localStorage.removeItem('rs_pw_email'); } catch (x) {}
      msg('Weiterleitung zu Google …', 'info'); markFresh(); try { sessionStorage.setItem('rs_oauth_prov', 'google'); } catch (e) {}
      var r = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
      if (r.error) { try { sessionStorage.removeItem('rs_fresh_login'); } catch (e) {} msg(err(r.error), 'error'); }
    },
    link: async function (prov) {
      msg('Weiterleitung zu ' + provName(prov) + ' …', 'info'); try { sessionStorage.setItem('rs_link_prov', prov); } catch (e) {}
      var r = await sb.auth.linkIdentity({ provider: prov, options: { redirectTo: location.origin + location.pathname } });
      if (r.error) { try { sessionStorage.removeItem('rs_link_prov'); } catch (e) {} }
      if (r.error) msg(/manual linking/i.test(r.error.message || '') ? 'Das Verknüpfen ist in Supabase noch nicht aktiviert (Authentication → Sign In / Providers → „Allow manual linking").' : err(r.error), 'error');
    },
    addEmailLogin: async function () {
      var a = val('acct-addpw'); var pr = pwRule(a); if (pr) { msg(pr, 'warning'); return; }
      if (await pwBad(a)) return;
      if (!(await reauth('Zum Hinzufügen der E-Mail-Anmeldung brauchen wir noch einmal deine Bestätigung.'))) return;
      msg('Wird hinzugefügt …', 'info');
      var r = await sb.auth.updateUser({ password: a, data: { pw_set: true } });
      if (r.error) { msg(err(r.error), 'error'); return; }
      var g = await sb.auth.getUser(); if (g.data && g.data.user) user = g.data.user;
      render(); msg('E-Mail-Anmeldung hinzugefügt. Du kannst dich jetzt auch mit ' + (user && user.email ? user.email : 'deiner E-Mail-Adresse') + ' und deinem Passwort anmelden.', 'success');
    },
    unlink: async function (prov) {
      var ids = (user && user.identities) || [], idn = ids.filter(function (i) { return i.provider === prov; })[0];
      if (!idn || ids.length < 2) { msg('Mindestens eine Anmeldemethode muss bleiben.', 'warning'); return; }
      if (!(await rsConfirm(provName(prov) + ' wirklich von deinem Konto trennen? Du kannst dich dann nicht mehr damit anmelden.', { title: 'Anmeldemethode trennen', ok: 'Trennen', danger: true }))) return;
      if (!(await reauth('Zum Trennen dieser Anmeldemethode brauchen wir noch einmal deine Bestätigung.'))) return;
      var r = await sb.auth.unlinkIdentity(idn);
      if (r.error) { msg(err(r.error), 'error'); return; }
      var g = await sb.auth.getUser(); if (g.data && g.data.user) user = g.data.user;
      render(); msg(provName(prov) + ' wurde getrennt.', 'success');
    },
    passkeyLogin: async function (auto) {
      try { localStorage.removeItem('rs_pw_email'); } catch (x) {}
      /* auto === true: automatischer Versuch beim Öffnen der Anmeldeseite (erst wenn das Captcha gelöst ist, bei Abbruch ohne Fehlermeldung) */
      if (auto === true) { if (capOn() && !capToken) return; } else if (capNeed()) return;
      msg('Passkey wird abgefragt …', 'info');
      var r; try { r = await sb.auth.signInWithPasskey(capOn() ? { options: { captchaToken: capToken } } : undefined); } catch (x) { r = { error: x }; }
      capReset();
      if (!r || r.error || !r.data || !r.data.session) { if (auto === true) msg(''); else msg(pkErr(r && r.error), 'error'); return; }
      pkMark(true); try { sessionStorage.removeItem('rs_no_autopk'); } catch (e) {}
      markFresh(); loggedIn(r.data.session); msg('Angemeldet.', 'success'); sync();
    },
    otpSend: async function () {
      if (capNeed()) return;
      msg('Code wird gesendet …', 'info');
      var r = await sb.auth.signInWithOtp({ email: otpEmail, options: Object.assign({ shouldCreateUser: false }, capOpt()) });
      capReset();
      if (r.error) { msg(err(r.error), 'error'); return; }
      otpStage = 'verify'; render(); msg('Wir haben dir einen Code per E-Mail geschickt.', 'success');
    },
    otpVerify: async function () {
      var c = val('acct-otp').replace(/\s/g, ''); if (!c) { msg('Bitte den Code aus der E-Mail eingeben.', 'warning'); return; }
      msg('Code wird geprüft …', 'info');
      var r = await sb.auth.verifyOtp({ email: otpEmail, token: c, type: 'email' });
      if (r.error || !r.data || !r.data.session) { msg(err(r.error || new Error('invalid token')), 'error'); return; }
      markFresh(); view = 'login'; loggedIn(r.data.session); msg('Angemeldet.', 'success'); sync();
    },
    otpAgain: function () { otpStage = 'send'; msg(''); render(); },
    otpCancel: function () { try { localStorage.removeItem('rs_pw_email'); } catch (x) {} otpEmail = ''; view = 'login'; msg(''); render(); },
    otpToggle: async function (on) {
      var r = await sb.auth.updateUser({ data: { otp_required: !!on } });
      if (r.error) { msg(err(r.error), 'error'); var cb = $('acct-otp-req'); if (cb) cb.checked = !on; return; }
      if (r.data && r.data.user) user = r.data.user;
      msg(on ? 'Bei Anmeldung mit Passwort wird jetzt zusätzlich ein Code per E-Mail verlangt.' : 'Der zusätzliche E-Mail-Code ist ausgeschaltet.', 'success');
    },
    mailsToggle: async function (key, id, on) {
      var d = {}; d[key] = !on;
      var r = await sb.auth.updateUser({ data: d });
      if (r.error) { msg(err(r.error), 'error'); var cb = $(id); if (cb) cb.checked = !on; return; }
      if (r.data && r.data.user) user = r.data.user;
      var nm = key === 'news_optout' ? 'Neuigkeiten' : 'Adventskalender';
      msg(on ? nm + ' kommen wieder per E-Mail.' : 'Du bekommst keine ' + nm + '-Mails mehr.', 'success');
    },
    newsAskDone: async function () {
      var off = !!($('acct-news-off') && $('acct-news-off').checked);
      var r = await sb.auth.updateUser({ data: { news_optout: off, news_asked: true } });
      if (r.error) { msg(err(r.error), 'error'); return; }
      if (r.data && r.data.user) user = r.data.user;
      view = 'login'; msg(''); if (!ON_KONTO) RSAUTH.close(); render();
    },
    nameDraft: function (v) { profDraft = v; },
    profDone: async function () {
      var n = (profDraft || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      if (n) { try { msg('Wird gespeichert …', 'info'); await saveProfile(avatarCustom, n); } catch (e) { msg('Der Name konnte nicht gespeichert werden: ' + err(e), 'error'); return; } }
      RSAUTH.profSkip();
    },
    profSkip: function () {
      try { localStorage.removeItem('rs_prof_new'); } catch (e) {} profDraft = ''; view = 'login'; msg('');
      try { sb.auth.updateUser({ data: { prof_done: true } }).catch(function () {}); } catch (e) {}
      var willPk = false; try { willPk = !!pkNewMail() && pkNewMail() === String((user && user.email) || '').toLowerCase() && pkOk(); } catch (e) {}
      if (willPk) { render(); setTimeout(checkPk, 200); } else if (!ON_KONTO) { RSAUTH.close(); render(); } else render();
    },
    passkeySkip: function () { try { localStorage.removeItem('rs_pk_new'); } catch (e) {} view = 'login'; render(); msg('Du kannst den Passkey jederzeit unter „Einstellungen“ einrichten.', 'info'); setTimeout(checkImport, 600); },
    passkeyAdd: async function () {
      msg('Passkey wird eingerichtet …', 'info');
      var r; try { r = await sb.auth.registerPasskey(); } catch (x) { r = { error: x }; }
      if (!r || r.error) { msg(pkErr(r && r.error), 'error'); return; }
      try { localStorage.removeItem('rs_pk_new'); } catch (e) {}
      pkMark(true);
      var wasSetup = view === 'pksetup'; if (wasSetup) { view = 'login'; render(); }
      msg('Eingerichtet. Du kannst dich auf diesem Gerät jetzt mit deinem Passkey anmelden.', 'success'); loadPasskeys();
      if (wasSetup) setTimeout(checkImport, 1500);
    },
    passkeyRename: async function (id) {
      var n = await rsPrompt('Neuer Name für diesen Zugang (z. B. „iPhone“):', { title: 'Zugang umbenennen', ok: 'Speichern' }); if (n === null) return;
      n = n.trim().slice(0, 120); if (!n) return;
      var r; try { r = await sb.auth.passkey.update({ passkeyId: id, friendlyName: n }); } catch (x) { r = { error: x }; }
      if (r && r.error) { msg(pkErr(r.error), 'error'); return; }
      msg('Name geändert.', 'success'); loadPasskeys();
    },
    passkeyDelete: async function (id) {
      if (!(await rsConfirm('Diesen Face-ID-/Fingerabdruck-Zugang wirklich löschen? Das lässt sich nicht rückgängig machen.', { title: 'Zugang löschen', ok: 'Löschen', danger: true }))) return;
      if (!(await reauth('Zum Löschen dieses Zugangs brauchen wir noch einmal deine Bestätigung.'))) return;
      var r; try { r = await sb.auth.passkey.delete({ passkeyId: id }); } catch (x) { r = { error: x }; }
      if (r && r.error) { msg(pkErr(r.error), 'error'); return; }
      msg('Zugang gelöscht.', 'success'); loadPasskeys();
    },
    github: async function () {
      try { localStorage.removeItem('rs_pw_email'); } catch (x) {}
      msg('Weiterleitung zu GitHub …', 'info'); markFresh(); try { sessionStorage.setItem('rs_oauth_prov', 'github'); } catch (e) {}
      var r = await sb.auth.signInWithOAuth({ provider: 'github', options: { redirectTo: location.origin + location.pathname } });
      if (r.error) { try { sessionStorage.removeItem('rs_fresh_login'); } catch (e) {} msg(err(r.error), 'error'); }
    },
    claude: async function () {
      if (!claudeOn()) return;
      try { localStorage.removeItem('rs_pw_email'); } catch (x) {}
      msg('Weiterleitung zu Claude …', 'info'); markFresh(); try { sessionStorage.setItem('rs_oauth_prov', 'custom:claude'); } catch (e) {}
      var r = await sb.auth.signInWithOAuth({ provider: 'custom:claude', options: { redirectTo: location.origin + location.pathname } });
      if (r.error) { try { sessionStorage.removeItem('rs_fresh_login'); sessionStorage.removeItem('rs_oauth_prov'); } catch (e) {} msg(err(r.error), 'error'); }
    },
    saveName: async function () {
      var n = val('acct-name').trim().replace(/\s+/g, ' ').slice(0, 40);
      try { msg('Name wird gespeichert …', 'info'); await saveProfile(avatarCustom, n); msg(n ? 'Anzeigename gespeichert.' : 'Anzeigename entfernt.', 'success'); }
      catch (e) { msg('Der Name konnte nicht gespeichert werden: ' + err(e), 'error'); }
    },
    setTheme: function (m) {
      if (typeof applyTheme !== 'function') return;
      applyTheme(m); if (typeof schedulePersist === 'function') schedulePersist();
      var box = $('acct-theme'); if (!box) return;
      if (box.tagName === 'SELECT') { box.value = m; Array.prototype.forEach.call(document.querySelectorAll('#acct-theme-ic [data-ic]'), function (x) { x.hidden = x.getAttribute('data-ic') !== m; }); return; }
      Array.prototype.forEach.call(box.querySelectorAll('button'), function (b) { var on = b.getAttribute('data-theme-opt') === m; b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    },
    pickAvatar: function () { var f = $('acct-avatar-file'); if (f) f.click(); },
    setAvatar: async function (input) {
      var f = input && input.files && input.files[0]; if (!f) return; input.value = '';
      if (!/^image\//.test(f.type)) { msg('Bitte wähle eine Bilddatei aus.', 'warning'); return; }
      try { msg('Profilbild wird gespeichert …', 'info'); await saveAvatar(await resizeImage(f)); msg('Profilbild gespeichert.', 'success'); }
      catch (e) { msg('Das Profilbild konnte nicht gespeichert werden: ' + err(e), 'error'); }
    },
    removeAvatar: async function () {
      try { await saveAvatar(''); msg('Profilbild entfernt.', 'success'); }
      catch (e) { msg('Das Profilbild konnte nicht entfernt werden: ' + err(e), 'error'); }
    },
    syncNow: async function () { msg(''); await sync(); },
  };

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !ON_KONTO) { var m = $('acct-modal'); if (m && m.getAttribute('data-open') === 'true') RSAUTH.close(); } });

