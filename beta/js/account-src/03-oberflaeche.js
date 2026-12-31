  /* ---------- Header-Button ---------- */
  function renderBtn() {
    try { if (typeof rsApplyAbDefaults === 'function') rsApplyAbDefaults(); } catch (e) {}
    var b = $('btn-account'), l = $('account-label'); if (!b || !l) return;
    var dn = user ? displayName() : ''; l.dataset.name = user ? (dn.length > 18 ? dn.slice(0, 16) + '…' : dn) : ''; l.textContent = 'Einstellungen'; /* Menü zeigt immer Zahnrad + Einstellungen */
    b.classList.toggle('btn-sage', !!user);
    var svg = b.querySelector('svg.icon-svg'), img = $('account-avatar-btn'), u = '';
    if (u) {
      if (!img) { img = document.createElement('img'); img.id = 'account-avatar-btn'; img.alt = ''; img.referrerPolicy = 'no-referrer'; img.style.cssText = 'width:20px;height:20px;border-radius:50%;object-fit:cover;flex:none'; b.insertBefore(img, l); }
      if (img.getAttribute('src') !== u) img.src = u;
      if (svg) svg.style.display = 'none';
    } else {
      if (img) img.remove();
      if (svg) svg.style.display = '';
    }
  }

  /* ---------- Face ID / Fingerabdruck (Passkeys) ---------- */
  /* Passkey nur anzeigen, wenn Browser UND Gerät ihn wirklich nutzen können (Face ID, Fingerabdruck, Geräte-PIN) */
  var flatMode = false, acctTab = '', pkDev = false, mailStage = 'form', mailNew = '', profDraft = '', secOpen = { sec: false, des: false, ab: false };
  /* Adresse je Einstellungsbereich, z. B. /einstellungen/#profil oder /einstellungen/#sicherheit/methoden */
  var TAB_HASH = { profil: 'profil', design: 'darstellung', ab: 'arbeitsblaetter', sich: 'sicherheit', mail: 'erinnerungen', einl: 'einladen', support: 'hilfe', version: 'version',
    m_methods: 'sicherheit/methoden', m_pw: 'sicherheit/passwort', m_extra: 'sicherheit/zusatz', m_dev: 'sicherheit/geraete', m_del: 'sicherheit/loeschen',
    d_look: 'darstellung/design', d_use: 'darstellung/bedienung', d_pers: 'darstellung/personalisierung' };
  function onSettingsPath() { return /^\/beta\/einstellungen\/?(index\.html)?$/.test(location.pathname); }
  function hashTab() {
    if (!onSettingsPath()) return '';
    var h = location.hash.slice(1).toLowerCase().replace(/%23|#/g, '/'); /* alte Links mit zweitem # weiter erkennen */
    return Object.keys(TAB_HASH).filter(function (k) { return TAB_HASH[k] === h; })[0] || '';
  }
  /* Beim Bereichswechsel immer die ganze Adresse setzen, egal auf welchem Weg die Einstellungen geöffnet wurden */
  function tabUrl() {
    if (!user || view !== 'login' || !document.body.classList.contains('rs-konto')) return;
    try { history.replaceState(history.state, '', '/beta/einstellungen/' + location.search + '#' + (TAB_HASH[acctTab] || '')); } catch (x) {}
  }
  var hashPending = hashTab(); /* Bereich aus dem Link, wird beim ersten Aufbau geöffnet */
  function pkDetect() {
    try {
      if (!window.PublicKeyCredential || typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') return;
      PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().then(function (ok) {
        if (ok === pkDev) return; pkDev = !!ok;
        if (!pkDev) return;
        var em = document.getElementById('acct-email'), pw = document.getElementById('acct-pw');
        if ((em && em.value) || (pw && pw.value)) return; /* nichts überschreiben, was gerade getippt wird */
        if (typeof render === 'function' && document.getElementById('acct-body')) render();
        if (typeof checkPk === 'function') checkPk();
      }).catch(function () { pkDev = false; });
    } catch (e) { pkDev = false; }
  }
  /* Merker: Auf diesem Gerät ist ein Passkey eingerichtet oder wurde benutzt -> Anmeldeseite fragt ihn sofort ab */
  function pkMark(on) { try { if (on) localStorage.setItem('rs_pk_dev', '1'); else localStorage.removeItem('rs_pk_dev'); } catch (e) {} }
  function noAutoPk() { try { sessionStorage.setItem('rs_no_autopk', '1'); } catch (e) {} } /* nach „Abmelden“ nicht gleich wieder automatisch anmelden */
  function pkOk() {
    try { return !!(pkDev && window.PublicKeyCredential && sb && sb.auth && typeof sb.auth.signInWithPasskey === 'function' && typeof sb.auth.registerPasskey === 'function'); } catch (e) { return false; }
  }
  function pkBlock() {
    if (!pkOk()) return '';
    /* Teil des Blocks „Anmeldemethoden“ (siehe methodsBlock) */
    return '<div style="margin-top:12px"><span style="display:inline-flex;align-items:center;gap:8px;font-weight:600">' + provIcon('key') + 'Passkey (Face ID / Fingerabdruck)</span>' +
      '<p class="muted-note">Melde dich auf diesem Gerät statt mit Passwort per Face ID, Fingerabdruck oder Geräte-PIN an. Das Passwort funktioniert weiterhin.</p>' +
      '<div id="acct-passkeys"></div>' +
      '<button type="button" class="btn btn-sm" onclick="RSAUTH.passkeyAdd()" style="display:inline-flex;align-items:center;gap:6px">' + provIcon('key') + 'Passkey einrichten</button></div>';
  }
  async function loadPasskeys() {
    var box = $('acct-passkeys'); if (!box || !user || !pkOk()) return;
    try {
      var r = await sb.auth.passkey.list();
      if (r.error) { box.innerHTML = ''; return; }
      var list = Array.isArray(r.data) ? r.data : ((r.data && r.data.passkeys) || []);
      if (list.length) pkMark(true); else pkMark(false);
      box = $('acct-passkeys'); if (!box) return;
      box.innerHTML = list.map(function (p) {
        return '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0"><span style="overflow-wrap:anywhere;min-width:0">' + esc(p.friendly_name || 'Passkey') +
          (p.created_at ? '<span class="muted-note"> · eingerichtet am ' + esc(pkDate(p.created_at)) + '</span>' : '') + '</span>' +
          '<span style="display:inline-flex;gap:6px;flex:none"><button type="button" class="btn btn-sm" onclick="RSAUTH.passkeyRename(\'' + esc(p.id) + '\')">Umbenennen</button>' +
          '<button type="button" class="btn btn-sm" onclick="RSAUTH.passkeyDelete(\'' + esc(p.id) + '\')">Löschen</button></span></div>';
      }).join('');
    } catch (e) {}
  }
  function otpOn() { return !!(user && user.user_metadata && user.user_metadata.otp_required); }
  function mailsOn(k) { return !(user && user.user_metadata && user.user_metadata[k] === true); }
  function mailsRow(id, k, t, d) {
    return '<label style="display:flex;gap:8px;align-items:flex-start;margin:10px 0"><input type="checkbox" id="' + id + '" style="margin-top:3px"' + (mailsOn(k) ? ' checked' : '') + ' onchange="RSAUTH.mailsToggle(\'' + k + '\',\'' + id + '\',this.checked)">' +
      '<span>' + t + '<span class="muted-note" style="display:block">' + d + '</span></span></label>';
  }
  function adventVorbei() {
    try { return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }) > '2026-12-24'; } catch (e) { return false; }
  }
  function mailsBlock() {
    if (adventVorbei()) return '';
    return '<div class="panel-subblock"><span class="label">E-Mails von Rätslio</span>' +
      (adventVorbei() ? '' : mailsRow('acct-mail-advent', 'advent_optout', 'Adventskalender per E-Mail erhalten', 'Jeden Morgen ein neues Türchen. Nach einer Abmeldung über den Link in einer Mail kannst du hier wieder zusagen.') )+ '</div>';
  }
  function otpToggleHtml() {
    return '<label style="display:flex;gap:8px;align-items:flex-start;margin:10px 0"><input type="checkbox" id="acct-otp-req" style="margin-top:3px"' + (otpOn() ? ' checked' : '') + ' onchange="RSAUTH.otpToggle(this.checked)">' +
      '<span>Bei Anmeldung mit Passwort zusätzlich einen Code per E-Mail verlangen<span class="muted-note" style="display:block">Schützt dein Konto, falls jemand dein Passwort kennt. Gilt nicht für die Anmeldung mit Passkey, Google oder GitHub.</span></span></label>';
  }

  /* ---------- Modal ---------- */
  function field(id, label, type, ac, ph) {
    return '<div class="field-group"><label class="field-label" for="' + id + '">' + label + '</label><input id="' + id + '" class="input-control" type="' + type + '" autocomplete="' + ac + '"' + (ph ? ' placeholder="' + ph + '"' : '') + '></div>';
  }
  /* Passwort-Bereich nur zeigen, wenn das Konto auch per E-Mail/Passwort nutzbar ist (nicht bei reinen Google-Konten) */
  function hasEmailLogin() {
    try {
      /* Wurde per „E-Mail-Anmeldung hinzufügen“ ein Passwort gesetzt, legt Supabase keine E-Mail-Identität an – das Flag pw_set zeigt es dann an */
      if (user && user.user_metadata && user.user_metadata.pw_set) return true;
      var ids = user && user.identities;
      if (Array.isArray(ids) && ids.length) return ids.some(function (i) { return i.provider === 'email'; });
      var pr = user && user.app_metadata && user.app_metadata.providers;
      if (Array.isArray(pr) && pr.length) return pr.indexOf('email') >= 0;
    } catch (e) {}
    return true;
  }
  /* ---------- Captcha (Cloudflare Turnstile) ---------- */
  var capToken = '', capId = null, capLoading = false;
  function capOn() { return !!TURNSTILE_SITE_KEY; }
  function capHtml() { return capOn() ? '<div id="acct-captcha" style="display:flex;justify-content:center;min-height:65px;margin:4px 0"></div>' : ''; }
  function capReset() { capToken = ''; try { if (window.turnstile && capId !== null) window.turnstile.reset(capId); } catch (e) {} }
  function capInit() {
    capId = null; capToken = '';
    var box = $('acct-captcha'); if (!capOn() || !box) return;
    function draw() {
      var b = $('acct-captcha'); if (!b || !window.turnstile) return;
      try { capId = window.turnstile.render(b, { sitekey: TURNSTILE_SITE_KEY, language: 'de', callback: function (t) { capToken = t; }, 'expired-callback': function () { capToken = ''; }, 'error-callback': function () { capToken = ''; } }); } catch (e) {}
    }
    if (window.turnstile) { draw(); return; }
    if (capLoading) { setTimeout(capInit, 400); return; }
    capLoading = true;
    var sc = document.createElement('script'); sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; sc.async = true;
    sc.onload = function () { capLoading = false; draw(); };
    sc.onerror = function () { capLoading = false; var b = $('acct-captcha'); if (b) b.innerHTML = '<p class="muted-note">Das Captcha konnte nicht geladen werden. Bitte Seite neu laden.</p>'; };
    document.head.appendChild(sc);
  }
  function capNeed() { if (capOn() && !capToken) { msg('Bitte bestätige zuerst das Captcha.', 'warning'); return true; } return false; }
  function capOpt() { return capOn() ? { captchaToken: capToken } : {}; }

  /* Gespeicherte Konten (nur E-Mail und Name auf diesem Gerät, nie das Passwort) */
  var KA = 'rs_known_accts', kaEdit = false, kaSel = -1, kaSkip = false;
  function kaGet() { try { var a = JSON.parse(localStorage.getItem(KA) || '[]'); return Array.isArray(a) ? a.filter(function (x) { return x && typeof x.e === 'string' && x.e; }) : []; } catch (e) { return []; } }
  function kaSet(a) { try { localStorage.setItem(KA, JSON.stringify(a)); } catch (e) {} }
  function kaColor(e) { var cs = ['#6f93ab', '#d9946e', '#7a9b86', '#9b86b0', '#c97b84', '#8a9aa6'], h = 0; for (var i = 0; i < e.length; i++) h = (h * 31 + e.charCodeAt(i)) >>> 0; return cs[h % cs.length]; }
  function kaAv(a, sz) { if (a.p && /^(data:image\/|https:\/\/)/.test(a.p)) return '<img class="rs-ka-av" src="' + esc(a.p) + '" alt="" referrerpolicy="no-referrer" style="width:' + sz + 'px;height:' + sz + 'px;object-fit:cover;background:' + kaColor(a.e) + '">'; var n = (a.n || a.e).charAt(0).toUpperCase(); return '<span class="rs-ka-av" style="width:' + sz + 'px;height:' + sz + 'px;background:' + kaColor(a.e) + ';font-size:' + Math.round(sz * .42) + 'px">' + esc(n) + '</span>'; }
  function renderPicker(body, t) {
    var list = kaGet(); if (kaSel >= list.length) kaSel = -1;
    var again = window.rsKonten && rsKonten.relogin();
    if (again && kaSel < 0) list.forEach(function (a, i) { if (a.e === again) kaSel = i; });
    if (kaSel >= 0) {
      var a = list[kaSel]; t.textContent = 'Anmelden';
      body.innerHTML = '<button type="button" class="rs-ka-back" onclick="RSAUTH.kaBack()"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>Konten</button>' +
        (again ? '<h2 class="section-title" style="margin:0">Erneut anmelden</h2><p style="margin:0">' + (rsKonten.pinReset() ? 'Du hast die PIN vergessen. Melde dich neu an, danach legst du eine neue PIN fest.' : 'Dieses Konto ist abgemeldet. Melde dich an, um zu ihm zu wechseln.') + '</p>' : '') +
        '<div class="rs-ka-who">' + kaAv(a, 72) + '<b>' + esc(a.n || a.e) + '</b><span>' + esc(a.e) + '</span></div>' +
        '<input type="hidden" id="acct-email" value="' + esc(a.e) + '">' + field('acct-pw', 'Passwort', 'password', 'current-password') + capHtml() +
        '<button type="button" class="btn btn-primary" onclick="RSAUTH.login()">Weiter</button>' +
        '<div style="text-align:center"><button type="button" class="btn btn-sm" onclick="RSAUTH.kaForgot()">Passwort vergessen?</button></div>' +
        (again ? ['google', 'github'].filter(function (n) { var p = rsKonten.providers(again); return !p || p.indexOf(n) >= 0; }).map(function (n) {
          return '<button type="button" class="btn" onclick="rsKonten.oauth(\'' + n + '\')" style="display:flex;align-items:center;justify-content:center;gap:8px">' + provIcon(n) + 'Mit ' + (n === 'google' ? 'Google' : 'GitHub') + ' fortfahren</button>';
        }).join('') : '');
      var pw = $('acct-pw'); if (pw) { pw.addEventListener('keydown', function (e) { if (e.key === 'Enter') RSAUTH.login(); }); try { pw.focus(); } catch (e) {} }
      return;
    }
    t.textContent = 'Willkommen zurück';
    if (window.rsKonten) { /* dieselbe Liste wie im Konten-Menü */
      body.innerHTML = '<p class="muted-note" style="text-align:center">Wähle ein Konto.</p><div id="rs-kalist"></div>' +
        '<button type="button" class="btn btn-primary" onclick="RSAUTH.kaOther()">Mit einem anderen Konto anmelden</button>' +
        '<button type="button" class="btn" onclick="RSAUTH.qrScan()" style="display:flex;align-items:center;justify-content:center;gap:8px">' + QR_ICON + 'Mit QR-Code anmelden</button>' +
        '<p class="muted-note" style="text-align:center;font-size:.8rem">Auf diesem Gerät werden nur Name, E-Mail und Profilbild angezeigt, nie dein Passwort.</p>';
      rsKonten.render($('rs-kalist'));
      return;
    }
    var h = '<div class="rs-ka-top">' + (kaEdit ? '<button type="button" class="rs-ka-check" onclick="RSAUTH.kaEditTog()" aria-label="Fertig"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>' : '') + '</div>' +
      '<p class="muted-note" style="text-align:center">Wähle ein Konto, um dich anzumelden.</p><div class="rs-ka-list' + (kaEdit ? ' rs-ka-edit' : '') + '">';
    list.forEach(function (a, i) {
      h += '<div class="rs-ka-row" id="rs-ka-r' + i + '"><div class="rs-ka-in">' +
        (kaEdit ? '<button type="button" class="rs-ka-min" onclick="RSAUTH.kaRow(' + i + ')" aria-label="Entfernen"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#ff453a"/><path d="M7 12h10" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg></button>' : '') +
        '<button type="button" class="rs-ka-main"' + (kaEdit ? ' tabindex="-1"' : ' onclick="RSAUTH.kaPick(' + i + ')"') + '>' + kaAv(a, 44) + '<span class="rs-ka-txt"><b>' + esc(a.n || a.e) + '</b><span>' + esc(a.e) + '</span></span>' +
        (kaEdit ? '' : '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="rs-ka-chev"><path d="M9 6l6 6-6 6"/></svg>') + '</button></div>' +
        (kaEdit ? '<button type="button" class="rs-ka-del" onclick="RSAUTH.kaDel(' + i + ')">Entfernen</button>' : '') + '</div>';
    });
    h += '</div><button type="button" class="btn" onclick="RSAUTH.kaEditTog()">' + (kaEdit ? 'Fertig' : 'Konten bearbeiten') + '</button>' +
      '<button type="button" class="btn btn-primary" onclick="RSAUTH.kaOther()">Mit einem anderen Konto anmelden</button>' +
      '<button type="button" class="btn" onclick="RSAUTH.qrScan()" style="display:flex;align-items:center;justify-content:center;gap:8px">' + QR_ICON + 'Mit QR-Code anmelden</button>' +
      '<p class="muted-note" style="text-align:center;font-size:.8rem">Auf diesem Gerät werden nur Name, E-Mail und Profilbild gespeichert, nie dein Passwort.</p>';
    body.innerHTML = h;
  }
  /* Sichere Karte im KI-Support: zeigt einen Einstellungsbereich und wird bei jedem Neuzeichnen mit aufgebaut */
  var cardKey = '', cardBox = null, lastPanes = null;
  function cardFill() {
    if (!cardKey) return;
    var konto = document.body.classList.contains('rs-konto'), am = $('acct-modal'), body = $('acct-body');
    if (!user || !cardBox || !cardBox.isConnected || (konto ? acctTab !== 'support' : am && am.getAttribute('data-open') === 'true')) { if (window.RSKARTEN) RSKARTEN.close(); return; }
    if (!konto && body) body.innerHTML = ''; /* keine doppelten Feld-IDs */
    cardBox.innerHTML = (lastPanes && window.RSKARTEN && RSKARTEN.part(cardKey, lastPanes, adventVorbei())) || '<p class="muted-note">Das ist auf diesem Gerät nicht verfügbar.</p>';
    if (cardKey === 'erinnerung' && window.RSREM) RSREM.mount();
  }
  function render() { renderBody(); cardFill(); if (window.RSKARTEN) setTimeout(RSKARTEN.restore, 0); if (!user || (user && $('acct-captcha'))) capInit(); if (user) { loadPasskeys(); atoLoad(); mfaLoad(); qrLoad(); } }
  /* Die Hilfe gibt es nur einmal (in #view-support). In den Einstellungen wird sie dorthin verschoben und vor jedem Neuzeichnen zurückgelegt. */
  var helpEl = null;
  function helpHome() {
    var home = document.getElementById('view-support');
    if (helpEl && home && helpEl.parentNode !== home) home.appendChild(helpEl);
  }
  function helpMount() {
    var slot = document.getElementById('acct-help');
    if (!slot || !document.body.classList.contains('rs-konto')) return;
    if (!helpEl) helpEl = document.querySelector('#view-support > .main-column');
    if (helpEl) slot.appendChild(helpEl);
  }
  window.rsHelpHome = helpHome;
  function renderBody() {
    helpHome();
    var body = $('acct-body'), t = $('acct-title'); if (!body) return;
    if (ON_LOGIN) { /* Logo oben auf der Anmeldeseite (Kopie aus der Kopfzeile) */
      var lc = body.closest('.modal-card');
      if (lc && !lc.querySelector('.rs-login-logo')) { var hl = document.querySelector('.site-header .headline'); if (hl) { var lg = hl.cloneNode(true); lg.className = 'headline rs-login-logo'; lg.removeAttribute('id'); lc.insertBefore(lg, lc.firstChild); var mk = document.createElement('div'); mk.className = 'rs-mascot-card'; mk.innerHTML = '<svg aria-hidden="true" width="100%" height="165" viewBox="-60 -20 260 200"><defs><radialGradient id="rsmga" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#f0b690"/><stop offset="1" stop-color="#d9946e"/></radialGradient></defs><g class="rsm-hi-g" transform="translate(0 0)"><g transform="translate(10 0)"><ellipse cx="70" cy="172" rx="30" ry="5" fill="#0003"/><path class="rsm-hook" d="M38 38C38 16 54 6 70 6C86 6 100 17 100 33C100 52 82 58 74 68C70 74 70 80 70 88"/><circle cx="70" cy="128" r="38" fill="url(#rsmga)"/><ellipse cx="54" cy="108" rx="10" ry="5" fill="#fff" opacity=".35"/><circle class="rsm-sh" cx="58" cy="124" r="9"/><circle class="rsm-sh" cx="82" cy="124" r="9"/><circle class="rsm-eye rsm-blink" cx="60" cy="123" r="4.5"/><circle class="rsm-eye rsm-blink" cx="84" cy="123" r="4.5"/><circle cx="46" cy="138" r="5" fill="#f0a58a" opacity=".7"/><circle cx="94" cy="138" r="5" fill="#f0a58a" opacity=".7"/><path class="rsm-mouth" d="M58 140Q70 154 82 140"/><g transform="translate(104 118)"><g class="rsm-arm"><path d="M0 0L26 -8" stroke="#d9946e" stroke-width="11" stroke-linecap="round"/><circle cx="30" cy="-9" r="9" fill="#d9946e"/></g></g></g></g><g class="rsm-bub"><rect x="-52" y="126" width="80" height="34" rx="14" fill="#fff"/><path d="M20 133L37 141L20 147Z" fill="#fff"/><text x="-12" y="149" text-anchor="middle" font-size="17" font-weight="700" fill="#3c5a6e" font-family="system-ui,sans-serif">Hallo!</text></g></svg>'; lc.insertBefore(mk, lg.nextSibling); var ob0 = document.querySelector('.rs-offline-bar'); if (ob0) { var ob = ob0.cloneNode(true); ob.classList.add('rs-ob-login'); ob.innerHTML = ob.innerHTML.replace(/rsmgf/g, 'rsmgl'); lc.insertBefore(ob, mk.nextSibling); } } }
    }
    if (!configured) {
      t.textContent = 'Einstellungen';
      body.innerHTML = '<p class="muted-note">Die Anmeldung ist noch nicht eingerichtet. Trage in der Datei bei <b>SUPABASE_URL</b> und <b>SUPABASE_ANON_KEY</b> deine Projektdaten ein.</p>';
      return;
    }
    if (!sb) { body.innerHTML = '<p class="muted-note">Der Anmeldedienst konnte nicht geladen werden. Prüfe deine Internetverbindung und lade die Seite neu.</p>'; return; }
    if (view === 'recovery') {
      t.textContent = welcome ? 'Willkommen bei Rätslio?' : 'Neues Passwort';
      body.innerHTML = '<p class="muted-note">' + (welcome ? 'Dein Konto ist bestätigt. Lege jetzt dein Passwort fest, damit du dich später jederzeit anmelden kannst.' : 'Wähle ein neues Passwort für dein Konto.') + '</p>' + field('acct-pw1', 'Neues Passwort (min. 8 Zeichen)', 'password', 'new-password') + field('acct-pw2', 'Passwort wiederholen', 'password', 'new-password') +
        '<button type="button" class="btn btn-primary" onclick="RSAUTH.setNewPassword()">Passwort speichern</button>';
      return;
    }
    if (user && view === 'newsask') {
      t.textContent = 'Neuigkeiten per E-Mail';
      body.innerHTML = '<p class="muted-note">Wir schicken einmal pro Woche eine Mail mit Neuigkeiten von Rätslio. Möchtest du sie weiterhin bekommen? Du kannst das jederzeit unter „Einstellungen“ ändern.</p>' + '<label style="display:flex;gap:8px;align-items:flex-start;margin:10px 0"><input type="checkbox" id="acct-news-off" style="margin-top:3px"><span>Ich möchte keine E-Mails mit Neuigkeiten von Rätslio bekommen</span></label>' +
        '<button type="button" class="btn btn-primary" onclick="RSAUTH.newsAskDone()">Speichern</button>';
      return;
    }
    if (user && view === 'profsetup') {
      t.textContent = 'Profil einrichten';
      body.innerHTML = '<p class="muted-note">Dein Konto ist erstellt. Wie sollen wir dich nennen? Name und Profilbild sind freiwillig. Ohne Namen nehmen wir den Teil deiner E-Mail-Adresse vor dem @.</p>' +
        '<div style="display:flex;align-items:center;gap:14px">' + avatarHtml(72) + '<div style="display:flex;flex-wrap:wrap;gap:6px"><button type="button" class="btn btn-sm" onclick="RSAUTH.pickAvatar()">' + (avatarUrl() ? 'Bild ändern' : 'Profilbild wählen') + '</button>' + (avatarUrl() ? '<button type="button" class="btn btn-sm" onclick="RSAUTH.removeAvatar()">Entfernen</button>' : '') + '</div>' +
        '<input id="acct-avatar-file" type="file" accept="image/*" style="display:none" onchange="RSAUTH.setAvatar(this)"></div>' +
        '<div class="field-group"><label class="field-label" for="acct-name">Anzeigename (optional)</label><input id="acct-name" class="input-control" type="text" maxlength="40" autocomplete="nickname" placeholder="' + esc(user.email.split('@')[0]) + '" value="' + esc(profDraft || nameCustom) + '" oninput="RSAUTH.nameDraft(this.value)"></div>' +
        '<button type="button" class="btn btn-primary" onclick="RSAUTH.profDone()">Fertig</button><button type="button" class="btn btn-sm" onclick="RSAUTH.profSkip()">Überspringen</button>';
      return;
    }
    if (user && view === 'pksetup') {
      t.textContent = 'Passkey einrichten';
      body.innerHTML = '<div style="display:flex;justify-content:center;color:var(--sage,#7a9a7e)">' + provIcon('key').replace(/width="18" height="18"/, 'width="56" height="56"') + '</div>' +
        '<p style="margin:0;text-align:center">Dein Konto ist erstellt. Möchtest du jetzt einen <b>Passkey</b> einrichten? Dann meldest du dich auf diesem Gerät mit Face ID, Fingerabdruck oder Geräte-PIN an – ohne Passwort.</p>' +
        '<button type="button" class="btn btn-primary" onclick="RSAUTH.passkeyAdd()" style="display:flex;align-items:center;justify-content:center;gap:8px">' + provIcon('key') + 'Passkey jetzt einrichten</button>' +
        '<button type="button" class="btn btn-sm" onclick="RSAUTH.passkeySkip()">Später</button>' +
        '<p class="muted-note">Du kannst das auch später unter „Einstellungen“ tun. Dein Passwort funktioniert weiterhin.</p>';
      return;
    }
    if (user) {
      t.textContent = 'Einstellungen';
      var pwBlock = hasEmailLogin() ? '<div class="panel-subblock"><span class="label">Passwort ändern</span>' + field('acct-pw1', 'Neues Passwort (min. 8 Zeichen)', 'password', 'new-password') + '<button type="button" class="btn" onclick="RSAUTH.changePassword()">Passwort ändern</button></div>' : '';
      var sessBlock = '<div class="panel-subblock"><span class="label">Geräte</span><p class="muted-note">Meldet dich überall ab, auch auf diesem Gerät, zum Beispiel wenn ein Gerät verloren ging.</p><button type="button" class="btn btn-logout" onclick="RSAUTH.logoutAll()">' + provIcon('logout') + '<span>Auf allen Geräten abmelden</span></button></div>';
      var delBlock = '<div class="panel-subblock"><span class="label">Konto löschen</span><p class="muted-note">Löscht dein Konto und alle in der Cloud gespeicherten Daten. Zur Sicherheit bewahren wir eine Kopie 100 Tage lang auf, falls du dein Konto nicht selbst gelöscht hast; den Link zum Löschen dieser Kopie bekommst du per Mail.</p>' + field('acct-del', 'Zur Bestätigung LÖSCHEN eingeben', 'text', 'off') + '<button type="button" class="btn" style="color:var(--error);border-color:var(--error)" onclick="RSAUTH.deleteAccount()">Konto endgültig löschen</button></div>';
      var mailBlock = '', mailNotice = '';
      try {
        var pend = localStorage.getItem('rs_mail_pending');
        if (pend && user.email && pend === user.email.toLowerCase()) { localStorage.setItem('rs_mail_notice', '1'); localStorage.removeItem('rs_mail_pending'); }
        if (localStorage.getItem('rs_mail_notice') === '1') mailNotice = '<div class="feedback-banner success" role="status" style="display:flex;gap:8px;align-items:center;justify-content:space-between"><span>Fertig: Deine E-Mail-Adresse wurde auf <b>' + esc(user.email || '') + '</b> geändert.</span><button type="button" class="btn btn-sm" style="flex:none;width:auto;white-space:nowrap" onclick="RSAUTH.mailNoticeClose()">OK</button></div>';
      } catch (x) {}
      if (hasEmailLogin()) {
        mailBlock = '<div class="panel-subblock"><span class="label">E-Mail-Adresse ändern</span>';
        if (mailStage === 'send') {
          mailBlock += '<p class="muted-note">Passwort stimmt. Zur Sicherheit senden wir einen Code an deine <b>aktuelle</b> Adresse <b>' + esc(user.email || '') + '</b>.</p>' + capHtml() +
            '<button type="button" class="btn btn-primary" onclick="RSAUTH.mailSendCode()">Code an aktuelle Adresse senden</button><button type="button" class="btn btn-sm" onclick="RSAUTH.mailCancel()">Abbrechen</button>';
        } else if (mailStage === 'code') {
          mailBlock += '<p class="muted-note">Gib den Code ein, den wir an <b>' + esc(user.email || '') + '</b> geschickt haben. Danach senden wir einen Bestätigungslink an <b>' + esc(mailNew) + '</b>.</p>' + field('acct-mailcode', 'Code aus der E-Mail', 'text', 'one-time-code') +
            '<button type="button" class="btn btn-primary" onclick="RSAUTH.mailVerify()">Code bestätigen</button><button type="button" class="btn btn-sm" onclick="RSAUTH.mailSendCode()">Neuen Code anfordern</button><button type="button" class="btn btn-sm" onclick="RSAUTH.mailCancel()">Abbrechen</button>';
        } else if (user.new_email) {
          mailBlock += '<p class="muted-note">Fast fertig: Wir haben einen Bestätigungslink an <b>' + esc(user.new_email) + '</b> geschickt. Klicke darauf, dann gilt die neue Adresse. Bis dahin meldest du dich weiter mit <b>' + esc(user.email || '') + '</b> an.</p>' +
            '<button type="button" class="btn btn-sm" onclick="RSAUTH.mailRestart()">Andere Adresse wählen</button>';
        } else {
          mailBlock += '<p class="muted-note">Aktuell: <b>' + esc(user.email || '') + '</b>. Gib die neue Adresse und dein Passwort ein. Danach bestätigst du mit einem Code an die aktuelle Adresse und einem Link an die neue.</p>' +
            field('acct-newmail', 'Neue E-Mail-Adresse', 'email', 'email') + field('acct-mailpw', 'Dein Passwort', 'password', 'current-password') + capHtml() +
            '<button type="button" class="btn" onclick="RSAUTH.changeEmail()">Weiter</button>';
        }
        mailBlock += '</div>';
      }
      var inviteBlock = '<div class="panel-subblock"><span class="label">Einladungsnachricht</span>' +
        '<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" style="margin-top:3px"' + (inviteCustom() ? ' checked' : '') + ' onchange="RSAUTH.inviteCustom(this.checked)"><span>Eigene Nachricht statt des Standardtexts senden<span class="muted-note" style="display:block">Ohne Haken geht die Einladung mit dem Standardtext raus.</span></span></label>' +
        (inviteCustom() ? '<div class="field-group"><textarea id="acct-invite-msg" class="input-control" rows="3" maxlength="300" oninput="RSAUTH.inviteMsg(this.value)">' + esc(inviteMsgGet()) + '</textarea></div>' : '') + '</div>' +
        '<div class="panel-subblock"><span class="label">Jemanden einladen</span><p class="muted-note">Wir senden eine E-Mail mit einem Link zur Anmeldung bei Rätslio?.</p>' + field('acct-invite', 'E-Mail der eingeladenen Person', 'email', 'off') + '<button type="button" class="btn" onclick="RSAUTH.invite()">Einladung senden</button></div>' + invitePreview();
      var supportBlock = '<div id="acct-help"></div>'; /* hier wird die Hilfe (Chat und Formular) eingehängt */
      flatMode = true;
      var dUse = (wakeBlock() + numBlock() + motionBlock() + viewBlock()).replace(/^\s+|\s+$/g, '');
      var dPers = favBlock() + barPickBlock();
      var panes = {
        profil: mailNotice + '<div class="panel-subblock">' + profileBlock() + '</div>' + '<div class="panel-subblock"><p id="acct-sync" class="muted-note">' + esc(lastMsg || 'Deine Rätselstände, Hefte und Arbeitsblatt-Einstellungen werden auf allen Geräten synchronisiert.') + '</p><button type="button" class="btn btn-primary" onclick="RSAUTH.syncNow()">Jetzt synchronisieren</button></div>',
        ab: abBlock(),
        m_methods: mailNotice + methodsBlock(),
        m_pw: mailNotice + mailBlock + pwBlock,
        m_extra: '<div id="acct-mfabox"></div><div class="panel-subblock" id="acct-atobox"></div>' + (window.rsKonten ? rsKonten.settingsHtml() : ''),
        m_dev: sessBlock,
        m_del: delBlock,
        d_look: '<div class="acct-flat">' + themeBlock() + accentBlock() + fontBlock() + '</div>',
        d_use: dUse ? '<div class="acct-flat">' + dUse + '</div>' : '',
        d_pers: '<div class="acct-flat">' + dPers + '</div>',
        einl: inviteBlock,
        m_mails: mailsBlock(),
        erinnerung: '<div id="acct-rem"></div>',
        support: supportBlock,
        version: (function () { var U = window.RSUPD; var mj = parseInt(window.RS_VERSION, 10) || 0; return '<div class="upd-hero">' + (mj ? '<img class="upd-logo" src="/beta/icons/version-' + mj + '.svg" alt="" width="140" height="140" onerror="this.remove()"><div class="upd-name">Rätslio ' + mj + '</div>' : '') + '<div class="upd-num">Version ' + esc(window.RS_VERSION || '') + '</div><div class="upd-st" id="upd-st">' + (U ? U.statusText() : '') + '</div></div><div class="upd-list"><button type="button" class="upd-btn" id="upd-b1" onclick="RSUPD.checkUi()"><span>Nach Update suchen</span><svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14-4M4 5v4h4M4 13a8 8 0 0 0 14 4M20 19v-4h-4"/></svg></button><div class="upd-sep"></div><button type="button" class="upd-btn' + (U && U.isNewer() ? ' on' : '') + '" id="upd-b2" onclick="RSUPD.updateUi()"><span>Jetzt aktualisieren</span><svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg></button></div><p class="upd-hint" id="upd-hint">' + (U ? U.hintText() : '') + '</p><div class="upd-list"><button type="button" class="upd-btn" onclick="rsBetaTap(this)"><span>Beta-Version</span></button></div>'; })()
      };
      flatMode = false;
      lastPanes = panes;
      /* Einzelne Einstellungen als eigene Teile für die Karten im KI-Support */
      Object.assign(panes, { d_theme: themeBlock(), d_accent: accentBlock(), d_font: fontBlock(), d_num: numBlock(), d_motion: motionBlock(), d_view: viewBlock(), d_fav: favBlock(), d_bar: barPickBlock(),
        p_mail: mailBlock ? mailNotice + mailBlock : '', p_pw: pwBlock, p_link: methodsBlock().replace(pkBlock(), '').replace('<div id="acct-qrm" style="margin-top:12px"></div>', ''),
        p_passkey: pkBlock(), p_qr: '<div id="acct-qrm"></div>', p_mfa: '<div id="acct-mfabox"></div>', p_ato: '<div class="panel-subblock" id="acct-atobox"></div>' });
      panes.abmelden = '<button type="button" class="btn btn-logout" onclick="RSAUTH.logout()">' + provIcon('logout') + '<span>Abmelden</span></button>'; /* nur für die Karte im KI-Support */
      var ico = function (d) { return '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
      var secs = [
        ['profil', 'Profil', ico('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>'), '', 'pgrp'],
        ['design', 'Darstellung', IC_DS, 'Website'],
        ['ab', 'Arbeitsblätter', IC_AB, 'Website'],
        ['sich', 'Anmeldung &amp; Sicherheit', ico('<path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z"/><path d="m9 12 2 2 4-4"/>'), 'Anmeldung &amp; Sicherheit'],
        ['mail', adventVorbei() ? 'Erinnerungen' : 'Erinnerungen &amp; E-Mails', ico('<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7"/><path d="M10 20a2 2 0 0 0 4 0"/>'), 'Anmeldung &amp; Sicherheit'],
        ['einl', 'Einladen', ico('<circle cx="10" cy="8" r="4"/><path d="M3 21c0-3.9 3.1-7 7-7s7 3.1 7 7M18 8v6M15 11h6"/>'), 'Sonstiges'],
        ['support', 'Hilfe', ico('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>'), 'Sonstiges'],
        ['version', 'Version', ico('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'), 'Sonstiges', '', window.RS_VERSION || '']
      ];
      /* Unterbereiche: [Schlüssel, Titel, Symbol, neue Karte davor?]. Leere Seiten werden nicht angezeigt. */
      var remOk = !!(window.RSREM && RSREM.supported());
      var kids = {
        sich: [['m_methods', 'Anmeldemethoden', ico('<path d="M4 6h16v12H4z"/><path d="m4 7 8 6 8-6"/>')], ['m_pw', 'Passwort &amp; E-Mail', provIcon('key')], ['m_extra', 'Zusätzliche Sicherheit', ico('<path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z"/>')], ['m_dev', 'Geräte', ico('<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>')], ['m_del', 'Konto löschen', ico('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'), 1]],
        design: [['d_look', 'Design &amp; Farbe', IC_DS], ['d_use', 'Bedienung', ico('<path d="M4 8h10M18 8h2M4 16h2M10 16h10"/><circle cx="16" cy="8" r="2"/><circle cx="8" cy="16" r="2"/>')], ['d_pers', 'Personalisierung', ico('<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="M14.5 7.5l3 3"/>')]],
        mail: [['erinnerung', 'Erinnerungen', ico('<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7"/><path d="M10 20a2 2 0 0 0 4 0"/>')], ['m_mails', 'E-Mails von Rätslio', ico('<path d="M4 6h16v12H4z"/><path d="m4 7 8 6 8-6"/>')]]
      };
      /* Nach dem Adventskalender gibt es keine E-Mail-Einstellungen mehr: „Erinnerungen“ zeigt direkt die Erinnerungen */
      if (adventVorbei()) { delete kids.mail; panes.mail = remOk ? panes.erinnerung : ''; if (!remOk) secs = secs.filter(function (s2) { return s2[0] !== 'mail'; }); }
      var chev = '<svg class="acct-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
      var parentOf = {}, kidTitle = {};
      Object.keys(kids).forEach(function (pk) {
        kids[pk] = kids[pk].filter(function (k) { return k[0] === 'erinnerung' ? remOk : !!String(k[0] === 'm_pw' ? mailBlock + pwBlock : (panes[k[0]] || '')).replace(/\s+/g, ''); });
        var h = (pk === 'design' ? '<div class="acct-pre">' + themeBlock() + '</div>' : '') + '<div class="acct-nav-card">';
        kids[pk].forEach(function (k, i) {
          if (k[3] && i) h += '</div><div class="acct-nav-card">';
          parentOf[k[0]] = pk; kidTitle[k[0]] = k[1];
          h += '<button type="button" class="acct-nav-btn" onclick="RSAUTH.tab(\'' + k[0] + '\')">' + k[2] + '<span class="acct-nav-lbl">' + k[1] + '</span>' + chev + '</button>';
        });
        panes[pk] = h + '</div>' + (pk === 'sich' ? '<div class="acct-post"><button type="button" class="btn btn-logout" onclick="RSAUTH.logout()">' + provIcon('logout') + '<span>Abmelden</span></button></div>' : '');
      });
      if (hashPending) { acctTab = hashPending; hashPending = ''; }
      var desk = !!(window.matchMedia && matchMedia('(min-width: 99999px)').matches);
      if (acctTab === 'erinnerung' && adventVorbei()) acctTab = 'mail';
      if (acctTab === 'erinnerung' && !(window.RSREM && RSREM.supported())) acctTab = '';
      if (acctTab && !panes[acctTab]) acctTab = '';
      if (!acctTab && desk) acctTab = 'profil';
      var ttl = kidTitle[acctTab] || ''; secs.forEach(function (s2) { if (s2[0] === acctTab) ttl = s2[1]; });
      var parTab = parentOf[acctTab] || '', parTtl = ''; secs.forEach(function (s2) { if (s2[0] === parTab) parTtl = s2[1]; });
      var nm0 = displayName() || (user.email || ''), av0 = avatarUrl();
      var ini = (nm0.trim().split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2) || '?').toUpperCase();
      var pcard = '<button type="button" class="acct-profilecard" onclick="RSAUTH.tab(\'profil\')"><span class="acct-pc-av">' + (av0 ? '<img src="' + esc(av0) + '" alt="" referrerpolicy="no-referrer">' : esc(ini)) + '</span><span class="acct-pc-txt"><b>' + esc(nm0) + '</b><small>' + esc(user.email || '') + '</small></span>' + chev + '</button>';
      var navHtml = '', lastG = null;
      secs.forEach(function (s2) {
        if (s2[3] !== lastG) {
          if (lastG !== null) navHtml += '</div>';
          lastG = s2[3];
          if (s2[3]) navHtml += '<div class="acct-nav-group">' + s2[3] + '</div>';
          navHtml += '<div class="acct-nav-card' + (s2[4] ? ' acct-nav-' + s2[4] : '') + '">';
        }
        navHtml += '<button type="button" class="acct-nav-btn" aria-current="' + (s2[0] === acctTab || s2[0] === parTab) + '" onclick="' + 'RSAUTH.tab(\'' + s2[0] + '\')' + '">' + s2[2] + '<span class="acct-nav-lbl">' + s2[1] + '</span>' + (s2[5] ? '<span class="acct-nav-val">' + esc(s2[5]) + '</span>' : '') + chev + '</button>';
      });
      navHtml += '</div><div class="acct-nav-out"><button type="button" class="btn btn-logout" onclick="RSAUTH.logout()">' + provIcon('logout') + '<span>Abmelden</span></button></div>';
      var topbar = '<div class="acct-topbar">' +
        (acctTab ? '<button type="button" class="acct-round" aria-label="Zurück" onclick="RSAUTH.tab(\'' + parTab + '\')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button>'
                 : '<button type="button" class="acct-round" aria-label="Schließen" onclick="RSAUTH.leave()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>') +
        '<span class="acct-topbar-title">' + (acctTab ? ttl : 'Einstellungen') + '</span>' +
        (acctTab ? '<span class="acct-round acct-round-ghost" aria-hidden="true"></span>'
                 : '<span class="acct-round acct-round-ghost" aria-hidden="true"></span>') +
        '</div>';
      body.innerHTML = '<div class="acct-layout" data-tab="' + acctTab + '">' + topbar + pcard + '<nav class="acct-nav" aria-label="Kontobereiche">' + navHtml + '</nav>' +
        '<div class="acct-pane">' + (parTab ? '<button type="button" class="acct-subback" onclick="RSAUTH.tab(\'' + parTab + '\')">‹ ' + parTtl + '</button>' : '') + '<h3 class="acct-pane-title">' + ttl + '</h3>' + (panes[acctTab] || '') + '</div></div>';
      if ((acctTab === 'erinnerung' || (acctTab === 'mail' && adventVorbei())) && window.RSREM) RSREM.mount();
      if (acctTab === 'support') helpMount();
      if (onSettingsPath()) { try { history.replaceState(history.state, '', location.pathname + location.search + '#' + (TAB_HASH[acctTab] || '')); } catch (x) {} }
      try { var hd0 = document.querySelector('.site-header'); if (hd0) document.documentElement.style.setProperty('--rs-hdr', hd0.offsetHeight + 'px'); } catch (x) {}
      return;
    }
    if ((view === 'mfa' || view === 'mfarec') && mfaView(body, t)) return;
    if (view === 'otp') {
      t.textContent = 'Code bestätigen';
      body.innerHTML = otpStage === 'send'
        ? '<p class="muted-note">Für dieses Konto ist die Anmeldung mit Passwort zusätzlich durch einen Code geschützt. Wir senden ihn an <b>' + esc(otpEmail) + '</b>.</p>' + capHtml() +
          '<button type="button" class="btn btn-primary" onclick="RSAUTH.otpSend()">Code per E-Mail senden</button><button type="button" class="btn btn-sm" onclick="RSAUTH.otpCancel()">Abbrechen</button>'
        : '<p class="muted-note">Gib den Code ein, den wir an <b>' + esc(otpEmail) + '</b> geschickt haben.</p>' + field('acct-otp', 'Code aus der E-Mail', 'text', 'one-time-code') +
          '<button type="button" class="btn btn-primary" onclick="RSAUTH.otpVerify()">Anmelden</button><button type="button" class="btn btn-sm" onclick="RSAUTH.otpAgain()">Neuen Code anfordern</button><button type="button" class="btn btn-sm" onclick="RSAUTH.otpCancel()">Abbrechen</button>';
      var oi = $('acct-otp'); if (oi) { oi.setAttribute('inputmode', 'numeric'); oi.addEventListener('keydown', function (e) { if (e.key === 'Enter') RSAUTH.otpVerify(); }); }
      return;
    }
    if (view === 'forgot') {
      t.textContent = 'Passwort vergessen';
      body.innerHTML = '<p class="muted-note">Wir senden dir einen Link zum Zurücksetzen per E-Mail.</p>' + field('acct-email', 'E-Mail', 'email', 'email') + capHtml() +
        '<button type="button" class="btn btn-primary" onclick="RSAUTH.forgot()">Link senden</button><button type="button" class="btn btn-sm" onclick="RSAUTH.show(\'login\')">Zurück zur Anmeldung</button>';
      return;
    }
    if (!user && view === 'login' && !kaSkip && kaGet().length) { renderPicker(body, t); return; }
    var reg = view === 'register';
    t.textContent = reg ? 'Registrieren' : 'Anmelden';
    body.innerHTML = '<p class="muted-note">' + (GATE ? 'Bitte melde dich an oder registriere dich, um Rätslio? zu nutzen. Deine Rätselstände, Hefte und Arbeitsblätter sind dann auf allen Geräten verfügbar.' : 'Freiwillig: Mit Konto sind deine Rätselstände, Hefte und Arbeitsblätter auf allen Geräten verfügbar.') + '</p>' + field('acct-email', 'E-Mail', 'email', 'email') + field('acct-pw', 'Passwort' + (reg ? ' (min. 8 Zeichen)' : ''), 'password', reg ? 'new-password' : 'current-password') + capHtml() +
      '<button type="button" class="btn btn-primary" onclick="RSAUTH.' + (reg ? 'register' : 'login') + '()">' + (reg ? 'Konto erstellen' : 'Anmelden') + '</button>' +
      '<div class="muted-note" style="display:flex;align-items:center;gap:12px;width:100%;max-width:none;margin:2px 0;font-size:1rem"><span style="flex:1;height:1px;background:currentColor;opacity:.25"></span>oder<span style="flex:1;height:1px;background:currentColor;opacity:.25"></span></div>' +
      (pkOk() ? (reg ? '' : '<button type="button" class="btn" onclick="RSAUTH.passkeyLogin()" style="display:flex;align-items:center;justify-content:center;gap:8px">' + provIcon('key') + 'Mit Passkey anmelden</button>') : '') +
      (reg ? '' : '<button type="button" class="btn" onclick="RSAUTH.qrScan()" style="display:flex;align-items:center;justify-content:center;gap:8px">' + QR_ICON + 'Mit QR-Code anmelden</button>') +
      '<button type="button" class="btn" onclick="RSAUTH.google()" style="display:flex;align-items:center;justify-content:center;gap:8px">' + provIcon('google') + 'Mit Google fortfahren</button>' +
      '<button type="button" class="btn" onclick="RSAUTH.github()" style="display:flex;align-items:center;justify-content:center;gap:8px">' + provIcon('github') + 'Mit GitHub fortfahren</button>' +
      (claudeOn() ? '<button type="button" class="btn" onclick="RSAUTH.claude()" style="display:flex;align-items:center;justify-content:center;gap:8px">' + provIcon('claude') + 'Mit Claude fortfahren</button>' : '') +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between">' +
      '<button type="button" class="btn btn-sm" onclick="RSAUTH.show(\'' + (reg ? 'login' : 'register') + '\')">' + (reg ? 'Schon ein Konto? Anmelden' : 'Neu hier? Registrieren') + '</button>' +
      (reg ? '' : '<button type="button" class="btn btn-sm" onclick="RSAUTH.show(\'forgot\')">Passwort vergessen?</button>') + '</div>' +
      (!reg && kaGet().length ? '<div style="text-align:center"><button type="button" class="btn btn-sm" onclick="RSAUTH.kaShow()">Gespeicherte Konten</button></div>' : '') +
      '<div style="text-align:center"><a class="btn btn-sm" href="/beta/support/">Hilfe &amp; Support</a></div>';
    var pw = $('acct-pw'); if (pw) pw.addEventListener('keydown', function (e) { if (e.key === 'Enter') (reg ? RSAUTH.register : RSAUTH.login)(); });
  }
  function val(id) { var e = $(id); return e ? e.value : ''; }

