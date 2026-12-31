/* ======================================================================
   Konto (Supabase) – Anmeldung ist Pflicht
   Anmelden (E-Mail, Google oder GitHub), Abmelden, Konto löschen, Synchronisierung von Heften,
   Verläufen und App-Zustand, getrennte Datenbereiche pro Konto/Gerät.
   Eigenständiges Skript (Objekt RSAUTH), braucht die Supabase-Bibliothek.
   ====================================================================== */

/* ======================================================================
   KONTO (Supabase, Pflicht) – Sync von Rätselständen, Heften & Druckeinstellungen
   ====================================================================== */
(function () {
  'use strict';
  /* >>> HIER EINTRAGEN (Supabase → Project Settings → API) <<< */
  var SUPABASE_URL = 'https://dnhjzlnbuqmyqgjxxygx.supabase.co';
  var SUPABASE_ANON_KEY = 'sb_publishable_BrUErzbAbLbrL2LXEPBiuQ_1ijwQtWQ';

  /* >>> CAPTCHA (Cloudflare Turnstile): Site Key hier eintragen. Leer = kein Captcha. <<< */
  var TURNSTILE_SITE_KEY = '0x4AAAAAAGSlJc4Rua-I1o6g';

  var U = window.RSAUTH_UTILS; /* Hilfsfunktionen aus js/account-utils.js (geprueft in tests/) */
  var esc = U.esc, canon = U.canon, hash = U.hash, provName = U.provName, provIcon = U.provIcon, err = U.err, pkErr = U.pkErr, pkDate = U.pkDate, isEmptyDefault = U.isEmptyDefault, parseJ = U.parseJ, hefteOf = U.hefteOf, histOf = U.histOf, summarize = U.summarize;
  var BK_IDX = 'raetsel_hefte_v2', BK_PRE = U.BK_PRE;
  var HK = 'rs_sync_hash';
  /* Getrennte Datenbereiche: Abgemeldet = eigener Bereich pro Gerät ('guest'), angemeldet = Bereich des Kontos.
     Jeder Bereich sieht und bearbeitet nur seine eigenen Daten. */
  var OWNER_KEY = 'rs_owner', NS_PRE = 'rs_ns_';
  var lsSetRaw = Storage.prototype.setItem, lsRemoveRaw = Storage.prototype.removeItem;
  var switching = false;
  function isAcctKey(k) { return typeof k === 'string' && (k.indexOf('raetsel_heft') === 0 || k === 'raetsel_hefte_v2' || k === 'rs_appstate_cache'); }
  var discardOwner = null;
  function switchNs(from, to) {
    var snap = {}, keys = [];
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (isAcctKey(k)) keys.push(k); }
    keys.forEach(function (k) { snap[k] = localStorage.getItem(k); });
    if (discardOwner !== from) { lsSetRaw.call(localStorage, NS_PRE + from, JSON.stringify(snap)); }
    else lsRemoveRaw.call(localStorage, NS_PRE + from);
    keys.forEach(function (k) { lsRemoveRaw.call(localStorage, k); });
    var tgt = null; try { tgt = JSON.parse(localStorage.getItem(NS_PRE + to) || 'null'); } catch (e) {}
    if (tgt) Object.keys(tgt).forEach(function (k) { if (isAcctKey(k) && typeof tgt[k] === 'string') lsSetRaw.call(localStorage, k, tgt[k]); });
    lsRemoveRaw.call(localStorage, NS_PRE + to);
    lsSetRaw.call(localStorage, OWNER_KEY, to);
    discardOwner = null;
  }
  /* true = Bereich wurde gewechselt, Seite lädt neu */
  function ensureNamespace() {
    try {
      var target = user ? user.id : 'guest', owner = localStorage.getItem(OWNER_KEY);
      if (owner === null) { lsSetRaw.call(localStorage, OWNER_KEY, target); return false; }
      if (owner === target) return false;
      switching = true;
      switchNs(owner, target);
      location.reload();
      return true;
    } catch (e) { switching = false; return false; }
  }
  var SP = U.SP;
  var $ = function (id) { return document.getElementById(id); };
  /* Einladungslink erkannt? (muss vor dem Supabase-Start gelesen werden, der die Adresse bereinigt) */
  var INVITE = (/[#&?]type=(invite|recovery)/.exec(location.hash + location.search) || [])[1] || '', inviteShown = false, welcome = false;
  /* Link abgelaufen oder schon benutzt (Supabase meldet das als #error_code=otp_expired o. ä.): Hinweis merken, bevor die Adresse bereinigt wird */
  var LINKERR = (/[#&?]error(?:_code)?=([a-z_]+)/i.exec(location.hash + location.search) || [])[1] ? 1 : 0;
  /* Beim ersten Anmelden lädt die Seite einmal neu (Konto-Daten werden getrennt). Darum den Einladungs-Hinweis merken. */
  try { if (INVITE) sessionStorage.setItem('rs_welcome', INVITE); } catch (e) {}
  function pwKind() { try { return sessionStorage.getItem('rs_welcome') || ''; } catch (e) { return INVITE; } }
  function needWelcome() { return !!pwKind(); }
  /* Eingeladene ohne eigenes Passwort werden bei jedem Laden abgemeldet (Flag pw_set wird beim Speichern des Passworts gesetzt). */
  function pwMissing(u) {
    if (!u) return false;
    var md = u.user_metadata || {}, am = u.app_metadata || {};
    if (md.pw_set) return false;
    if (!(u.invited_at || md.invited_by)) return false;
    var pr = am.providers || [am.provider]; for (var i = 0; i < pr.length; i++) if (pr[i] !== 'email') return false;
    return true;
  }
  function enforcePw(session) {
    if (!session || needWelcome() || !pwMissing(session.user)) return false;
    try { sessionStorage.setItem('rs_nopw', '1'); } catch (e) {}
    sb.auth.signOut().catch(function () {}).then(function () { loggedIn(null); showNoPw(); });
    return true;
  }
  function showNoPw() {
    if (GATE && !ON_LOGIN) return; var f = null; try { f = sessionStorage.getItem('rs_nopw'); } catch (e) {} if (!f) return;
    try { sessionStorage.removeItem('rs_nopw'); } catch (e) {}
    view = 'forgot'; RSAUTH.open(); msg('Für dieses Konto wurde noch kein Passwort festgelegt, deshalb wurdest du abgemeldet. Fordere hier einen Link an, um dein Passwort zu setzen.', 'info');
  }
  function showPw(session) { inviteShown = true; welcome = pwKind() === 'invite'; view = 'recovery'; loggedIn(session); view = 'recovery'; RSAUTH.open(); }
  function clearWelcome() { try { sessionStorage.removeItem('rs_welcome'); } catch (e) {} }
  var sb = null, user = null, pushTimer = null, syncing = false, lastMsg = '', view = 'login';
  var otpGate = false, otpEmail = '', otpStage = 'send';
  var configured = SUPABASE_URL.indexOf('DEIN-PROJEKT') < 0 && SUPABASE_ANON_KEY.indexOf('DEIN-ANON') < 0;

  /* ---------- Anmeldepflicht ---------- */
  var ON_LOGIN = /^\/beta\/login\/?(index\.html)?$/.test(location.pathname);
  var ON_KONTO = /^\/beta\/einstellungen\/?(index\.html)?$/.test(location.pathname); /* eigene Konto-Seite */
  var ON_SUPPORT = /^\/beta\/support\/?(index\.html)?$/.test(location.pathname); /* Support auch ohne Anmeldung */
  var ON_LOESEN = /^\/beta\/loesen\/?(index\.html)?$/.test(location.pathname) && /[?&]id=/.test(location.search); /* QR-Link: Lösungen auch ohne Anmeldung */
  function anonSupport(on) { try { document.documentElement.classList.toggle('rs-anon-support', !!on); } catch (e) {} }
  var GATE = true; /* true = ohne Anmeldung kein Zugriff auf die Rätselseiten */
  function nextUrl() {
    var n = '/beta/sudoku/', q = null;
    try { q = new URLSearchParams(location.search).get('next'); if (q) sessionStorage.setItem('rs_next', q); else q = sessionStorage.getItem('rs_next'); } catch (e) {}
    if (q && q.charAt(0) === '/' && q.charAt(1) !== '/' && q.indexOf('/beta/login') !== 0) n = q;
    return n;
  }
  function toLogin() {
    if (!GATE || ON_LOGIN) return;
    if (ON_LOESEN) { anonSupport(true); try { document.documentElement.classList.add('rs-anon-loesen'); } catch (e) {} reveal(); return; }
    if (ON_SUPPORT) { anonSupport(true); reveal(); return; } /* Support bleibt ohne Anmeldung offen */
    location.replace('/beta/login/?next=' + encodeURIComponent(location.pathname + location.search + (/^#([a-z#\/-]|%23)+$/.test(location.hash) ? location.hash : '')) + location.hash);
  }
  function toApp() { if (ON_LOGIN) { var n = nextUrl(); try { sessionStorage.removeItem('rs_next'); } catch (e) {} location.replace(n); } }
  function reveal() { if (typeof window.__rsReveal === 'function') window.__rsReveal(); }
  function backUrl() {
    var b = null; try { b = sessionStorage.getItem('rs_konto_back'); } catch (e) {}
    if (!b) { try { var r = new URL(document.referrer); if (r.origin === location.origin) b = r.pathname + r.search; } catch (e) {} }
    return (b && b.charAt(0) === '/' && b.charAt(1) !== '/' && !/^\/beta\/(login|konto)\//.test(b)) ? b : '/beta/sudoku/';
  }
  function lockModal() {
    if (!ON_LOGIN && !ON_KONTO) return;
    var m = $('acct-modal'); if (m) m.setAttribute('data-open', 'true');
    var c = $('acct-close');
    if (c) c.style.display = 'none'; /* Konto-Seite hat das Menü zum Wechseln */
  }

  /* Frische Anmeldung: Sync-Merkzettel dieses Geräts verwerfen, damit bei Konflikten der Stand des Kontos gewinnt */
  var freshSync = false;
  /* Nach der Rückkehr von Google/GitHub: War es ein bereits bestehendes Konto (Identität deutlich jünger als das Konto), wurde es verknüpft */
  /* Mitteilung überlebt ein Neuladen (Sync/Kontowechsel): erst nach dem Anzeigen (10 s) verwerfen, spätestens nach 2 Min. */
  /* ---- Anmeldung mit Claude (Test, nur auf Geräten mit Marker) ----
     Marker setzen: /?claude=<Code> (Code als SHA-256 im Quelltext, nicht im Klartext), ausschalten: /?claude=aus.
     Der echte Schutz ist die Testnutzer-Liste der OAuth-App in der Claude Console: andere Konten lehnt Anthropic ab. */
  var CLAUDE_HASH = 'aa1674b8819d54ad1016338f9d6fad63b28ba4df660ea0ae6e3d1230db15d55a', claudeErrText = '';
  function claudeOn() { try { return localStorage.getItem('rs_claude_dev') === '1'; } catch (e) { return false; } }
  /* Diagnose nur auf Geräten mit Claude-Marker: letzte Schritte der Anmeldung, bleibt beim Neuladen erhalten und steht unten auf der Anmeldeseite */
  function dbgShow() {
    if (!claudeOn() || typeof ON_LOGIN === 'undefined' || !ON_LOGIN || !document.body) return;
    var a = []; try { a = JSON.parse(sessionStorage.getItem('rs_dbg') || '[]'); } catch (e) {} if (!a.length) return;
    var p = document.getElementById('rs-dbg');
    if (!p) { p = document.createElement('pre'); p.id = 'rs-dbg'; p.style.cssText = 'font:11px/1.4 monospace;white-space:pre-wrap;word-break:break-all;margin:16px auto;padding:8px;border:1px dashed #999;max-width:560px;opacity:.9'; document.body.appendChild(p); }
    p.textContent = 'Diagnose (nur mit Claude-Marker)\n' + a.join('\n');
  }
  function dbg(t) {
    if (!claudeOn()) return;
    try { var a = JSON.parse(sessionStorage.getItem('rs_dbg') || '[]'); a.push(new Date().toTimeString().slice(0, 8) + ' ' + String(t).slice(0, 140)); sessionStorage.setItem('rs_dbg', JSON.stringify(a.slice(-16))); } catch (e) {}
    try { dbgShow(); } catch (e) {}
  }
  function normProv(p) { return String(p || '').replace(/^custom:/, ''); }
  function claudeBoot() {
    try {
      var q = location.search || '', i = q.indexOf('claude='), toast = '';
      if (i >= 1 && (i === 1 || q.charAt(i - 1) === '&')) {
        var code = q.slice(i + 7); try { code = decodeURIComponent(code); } catch (e) {}
        /* Zusätzlich sauber zerlegt (z. B. wenn ein Browser weitere Parameter an die Adresse hängt); der Code darf als %26 geschrieben sein */
        var codes = [code]; try { var pq = new URLSearchParams(q).get('claude'); if (pq != null && codes.indexOf(pq) < 0) codes.push(pq); } catch (e) {}
        var okCode = codes.filter(function (c) { return U.sha256(c) === CLAUDE_HASH; })[0]; if (okCode != null) code = okCode;
        if (code === 'aus') { try { localStorage.removeItem('rs_claude_dev'); } catch (e) {} toast = 'Anmeldung mit Claude ist auf diesem Gerät ausgeschaltet.'; }
        else if (okCode != null) { try { localStorage.setItem('rs_claude_dev', '1'); } catch (e) {} toast = 'Anmeldung mit Claude ist auf diesem Gerät eingeschaltet.'; }
        history.replaceState(null, '', location.pathname + (i > 1 ? q.slice(0, i - 1) : '') + location.hash); /* Code nie in der Adresszeile lassen */
        if (!toast) toast = 'Marker: Code geprüft, passt nicht (Länge ' + code.length + ', Hash ' + U.sha256(code).slice(0, 6) + ').';
        else if (code !== 'aus') { var back = ''; try { back = localStorage.getItem('rs_claude_dev'); } catch (e) { back = 'Fehler'; } if (back !== '1') toast = 'Marker: Code passt, aber der Browser speichert ihn nicht.'; }
        setTimeout(function () {
          if (!document.body) return; /* Anmeldeseite hat keine Meldungsfunktion: eigene kleine Anzeige (vorübergehend, zur Fehlersuche) */
          var bx = document.createElement('div'); bx.textContent = toast; bx.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483647;max-width:90vw;padding:10px 14px;border-radius:12px;background:#23272a;color:#fff;font:14px/1.3 system-ui,sans-serif;text-align:center';
          document.documentElement.appendChild(bx); /* nicht in body: dort blendet css/modals.css auf der Anmeldeseite alles aus */
          /* Die Beta hält die Seite bis zur Prüfung unsichtbar: Meldung erst ab Sichtbarkeit 8 Sekunden zeigen (spätestens nach 40 s weg) */
          var seen = 0, tries = 0, iv2 = setInterval(function () {
            var vis = true; try { vis = getComputedStyle(document.documentElement).visibility !== 'hidden'; } catch (e) {}
            if (vis) seen++; if (seen >= 16 || ++tries > 80) { clearInterval(iv2); bx.remove(); }
          }, 500);
        }, 900);
      }
      /* Rückkehr von Claude mit Fehler (z. B. Konto nicht als Testnutzer eingetragen) */
      var prov = null; try { prov = sessionStorage.getItem('rs_oauth_prov'); } catch (e) {}
      if (prov === 'custom:claude') {
        var pr = new URLSearchParams((location.search || '').replace(/^\?/, '') + '&' + (location.hash || '').replace(/^#/, '')), er = pr.get('error') || pr.get('error_code');
        if (er) {
          try { sessionStorage.removeItem('rs_oauth_prov'); sessionStorage.removeItem('rs_fresh_login'); } catch (e) {}
          var d = (pr.get('error_description') || '').replace(/\+/g, ' ').slice(0, 160);
          claudeErrText = 'Die Anmeldung mit Claude hat nicht geklappt. Sie ist noch in der Testphase und nur für eingeladene Claude-Konten möglich.' + (d ? ' (' + d + ')' : '');
          var sp = new URLSearchParams((location.search || '').replace(/^\?/, '')), hp = new URLSearchParams((location.hash || '').replace(/^#/, ''));
          ['error', 'error_code', 'error_description'].forEach(function (k) { sp.delete(k); hp.delete(k); });
          var qs = sp.toString(), hs = hp.toString();
          history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + (hs ? '#' + hs : ''));
        }
      }
    } catch (e) {}
  }
  claudeBoot();
  try { dbg('Seite ' + location.pathname + (location.search ? ' ?' + location.search.replace(/(code|claude)=[^&]*/g, '$1=…').slice(1, 60) : '') + ' prov=' + (sessionStorage.getItem('rs_oauth_prov') || '-')); setTimeout(dbgShow, 800); setTimeout(dbgShow, 2500); } catch (e) {}
  function noteSet(text, kind) { try { sessionStorage.setItem('rs_note', JSON.stringify({ t: text, k: kind, at: Date.now() })); } catch (e) {} }
  function noteShow() {
    var n = null; try { n = JSON.parse(sessionStorage.getItem('rs_note') || 'null'); } catch (e) {}
    if (!n || Date.now() - n.at > 120000) { try { sessionStorage.removeItem('rs_note'); } catch (e) {} return false; }
    view = 'login'; RSAUTH.open();
    setTimeout(function () {
      msg(n.t, n.k);
      setTimeout(function () { try { sessionStorage.removeItem('rs_note'); } catch (e) {} }, 10000);
    }, 60);
    return true;
  }
  function oauthNote() {
    if (noteShow()) return;
    /* Manuell verknüpft (Konto → „verknüpfen“): Nutzer erklären, was jetzt gilt */
    var lp = null; try { lp = sessionStorage.getItem('rs_link_prov'); } catch (e) {}
    if (lp && user) {
      try { sessionStorage.removeItem('rs_link_prov'); } catch (e) {}
      var li = (user.identities || []).filter(function (i) { return normProv(i.provider) === normProv(lp); })[0];
      if (li) {
        var le = li.identity_data && li.identity_data.email, mail = user.email || '';
        var other = le && mail && le.toLowerCase() !== mail.toLowerCase();
        noteSet(provName(lp) + (other ? ' (' + le + ')' : '') + ' wurde mit deinem Konto' + (mail ? ' (' + mail + ')' : '') + ' verknüpft. Du kannst dich ab jetzt mit beidem anmelden – mit deiner bisherigen Methode oder mit ' + provName(lp) + '. Es bleibt dasselbe Konto, alle Daten, Hefte und der Verlauf bleiben erhalten.', 'success');
        noteShow();
      }
      return;
    }
    var prov = null; try { prov = sessionStorage.getItem('rs_oauth_prov'); } catch (e) {}
    if (!prov || !user) return;
    try { sessionStorage.removeItem('rs_oauth_prov'); } catch (e) {}
    var idn = (user.identities || []).filter(function (i) { return normProv(i.provider) === normProv(prov); })[0];
    if (!idn || !idn.created_at || !user.created_at) return;
    if (new Date(idn.created_at) - new Date(user.created_at) > 120000) {
      noteSet('Es gab bereits ein Konto mit dieser E-Mail-Adresse. Es wurde mit ' + provName(prov) + ' verknüpft – du bist in deinem bestehenden Konto angemeldet.', 'success');
      noteShow();
    }
  }

  /* ---------- Profilbild ---------- */
  var avatarCustom = null, nameCustom = '';
  function nmKey() { return 'rs_name_' + (user ? user.id : ''); }
  function avKey() { return 'rs_avatar_' + (user ? user.id : ''); }
  function loadAvatarCache() { avatarCustom = null; nameCustom = ''; try { if (user) { var cv = localStorage.getItem(avKey()); avatarCustom = cv === 'none' ? '' : (cv || null); nameCustom = localStorage.getItem(nmKey()) || ''; } } catch (e) {} }
  function setAvCache(v) { try { if (v === null || v === undefined) localStorage.removeItem(avKey()); else localStorage.setItem(avKey(), v === '' ? 'none' : v); } catch (e) {} }
  /* Kein Name aus dem Google-/GitHub-Konto: nur eigener Anzeigename, sonst E-Mail */
  function displayName() { return nameCustom || (user ? user.email : ''); }
  function avatarUrl() {
    if (avatarCustom) return avatarCustom;
    if (avatarCustom === '') return ''; /* Bild bewusst entfernt: auch kein Google-/GitHub-Bild */
    var md = (user && user.user_metadata) || {};
    return md.avatar_url || md.picture || '';
  }
  function avatarHtml(size) {
    var u = avatarUrl(), st = 'width:' + size + 'px;height:' + size + 'px;border-radius:50%;flex:none;';
    if (u) return '<img src="' + esc(u) + '" alt="Profilbild" referrerpolicy="no-referrer" style="' + st + 'object-fit:cover;background:var(--surface-variant,#ddd)">';
    var ch = user && user.email ? user.email.charAt(0).toUpperCase() : '?';
    return '<span aria-hidden="true" style="' + st + 'display:inline-flex;align-items:center;justify-content:center;background:var(--sage,#7a9a7e);color:#fff;font-weight:600;font-size:' + Math.round(size * 0.45) + 'px">' + esc(ch) + '</span>';
  }
  function resizeImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        try {
          var S = 192, c = document.createElement('canvas'); c.width = c.height = S;
          var side = Math.min(img.width, img.height), sx = (img.width - side) / 2, sy = (img.height - side) / 2;
          var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, S, S);
          ctx.drawImage(img, sx, sy, side, side, 0, 0, S, S);
          URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', 0.85));
        } catch (e) { reject(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('bad image')); };
      img.src = url;
    });
  }
  async function saveProfile(av, nm) {
    var r = (av !== null || nm)
      ? await sb.from('user_data').upsert({ user_id: user.id, k: 'profile', v: { avatar: av, name: nm || '' }, updated_at: new Date().toISOString() })
      : await sb.from('user_data').delete().eq('k', 'profile');
    if (r.error) throw r.error;
    /* Anzeigename zusätzlich im Auth-Konto (display_name) speichern, damit z. B. die Adventsmail ihn lesen kann */
    try { await sb.auth.updateUser({ data: { display_name: nm || '', name: nm || '', full_name: nm || '' } }); } catch (e) {}
    avatarCustom = av; nameCustom = nm || '';
    setAvCache(av);
    try {
      if (nm) localStorage.setItem(nmKey(), nm); else localStorage.removeItem(nmKey());
    } catch (e) {}
    renderBtn(); render();
  }
  function saveAvatar(dataUrl) { return saveProfile(dataUrl, nameCustom); }
  function profileBlock() {
    return '<div style="display:flex;align-items:center;gap:14px">' + avatarHtml(64) +
      '<div style="display:flex;flex-direction:column;gap:6px;min-width:0"><div style="overflow-wrap:anywhere"><b>' + esc(displayName()) + '</b><div class="muted-note">' + esc(user.email) + '</div></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px"><button type="button" class="btn btn-sm" onclick="RSAUTH.pickAvatar()">' + (avatarUrl() ? 'Bild ändern' : 'Profilbild festlegen') + '</button>' +
      (avatarUrl() ? '<button type="button" class="btn btn-sm" onclick="RSAUTH.removeAvatar()">Entfernen</button>' : '') + '</div></div>' +
      '<input id="acct-avatar-file" type="file" accept="image/*" style="display:none" onchange="RSAUTH.setAvatar(this)"></div>' +
      '<div class="field-group"><label class="field-label" for="acct-name">Anzeigename</label><div style="display:flex;gap:8px"><input id="acct-name" class="input-control" type="text" maxlength="40" autocomplete="nickname" placeholder="' + esc(user.email.split('@')[0]) + '" value="' + esc(nameCustom) + '" style="flex:1;min-width:0"><button type="button" class="btn" onclick="RSAUTH.saveName()">Speichern</button></div></div>';
  }

  /* ---------- Konto existiert nicht mehr (z. B. in Supabase gelöscht) ---------- */
  var aliveChecked = false, aliveAt = 0;
  async function checkAlive() {
    if (!sb || !user) return true;
    try {
      var r = await sb.auth.getUser();
      if (!r.error) {
        aliveChecked = true; aliveAt = Date.now();
        /* Änderungen durch den Admin (E-Mail-Code, Name …) stehen sonst nur im Server-Konto, nicht in der gespeicherten Sitzung */
        if (r.data && r.data.user && JSON.stringify(r.data.user.user_metadata || {}) !== JSON.stringify((user && user.user_metadata) || {})) { user = r.data.user; try { render(); } catch (e) {} }
        return true;
      }
      var st = r.error.status, code = r.error.code || '', m = r.error.message || '';
      /* Sitzung beendet (z. B. „Auf allen Geräten abmelden“): das ist kein gelöschtes Konto */
      if (r.error.name === 'AuthSessionMissingError' || code === 'session_not_found') { signedOut(); return false; }
      if (st === 401 || st === 403 || st === 404 || /user_not_found|session_not_found|bad_jwt/i.test(code) || /does not exist|user not found|session.*not.*found|invalid jwt/i.test(m)) {
        await accountGone(); return false;
      }
    } catch (e) {}
    return true;
  }
  /* von woanders abgemeldet: Hinweis zeigen (bei Weiterleitung erst auf der Anmeldeseite) */
  function signedOut() {
    if (!user) return;
    try { sessionStorage.setItem('rs_out', '1'); } catch (e) {}
    clearTimeout(pushTimer);
    loggedIn(null); view = 'login'; showOut();
  }
  function showOut() {
    if (GATE && !ON_LOGIN) return; var f = null; try { f = sessionStorage.getItem('rs_out'); } catch (e) {} if (!f) return;
    try { sessionStorage.removeItem('rs_out'); } catch (e) {}
    view = 'login'; RSAUTH.open(); setTimeout(function () { msg('Du wurdest abgemeldet.', 'warning'); }, 60);
  }
  async function accountGone() {
    try { sessionStorage.setItem('rs_gone', '1'); } catch (e) {}
    discardOwner = user ? user.id : null;
    try { if (user) { localStorage.removeItem(HK + '_' + user.id); localStorage.removeItem('rs_avatar_' + user.id); } } catch (e) {}
    clearTimeout(pushTimer);
    try { await sb.auth.signOut({ scope: 'local' }); } catch (e) {}
    loggedIn(null); view = 'login'; showGone();
  }
  function showGone() {
    if (GATE && !ON_LOGIN) return; var f = null; try { f = sessionStorage.getItem('rs_gone'); } catch (e) {} if (!f) return;
    try { sessionStorage.removeItem('rs_gone'); } catch (e) {}
    view = 'login'; RSAUTH.open(); setTimeout(function () { msg('Dein Konto existiert nicht mehr, deshalb wurdest du abgemeldet.', 'warning'); }, 60);
  }
  function methodsBlock() {
    var ids = (user && user.identities) || [], have = ids.map(function (i) { return i.provider; });
    if (hasEmailLogin() && have.indexOf('email') < 0 && user && user.email) { ids = ids.concat([{ provider: 'email', synthetic: true }]); have.push('email'); }
    var rows = ids.map(function (i) {
      return '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin:4px 0"><span style="display:inline-flex;align-items:center;gap:8px">' + provIcon(i.provider) + provName(i.provider) + '</span>' +
        (ids.filter(function (x) { return !x.synthetic; }).length > 1 && !i.synthetic ? '<button type="button" class="btn btn-sm" onclick="RSAUTH.unlink(\'' + i.provider + '\')">Trennen</button>' : '') + '</div>';
    }).join('');
    var add = ['google', 'github'].concat(claudeOn() ? ['custom:claude'] : []).filter(function (k) { return have.map(normProv).indexOf(normProv(k)) < 0; }).map(function (k) {
      return '<button type="button" class="btn btn-sm" onclick="RSAUTH.link(\'' + k + '\')" style="display:inline-flex;align-items:center;gap:6px">' + provIcon(k) + provName(k) + ' verknüpfen</button>';
    }).join(' ');
    var addMail = (!hasEmailLogin() && user && user.email) ? '<div style="margin-top:10px"><span class="muted-note" style="display:block">E-Mail-Anmeldung hinzufügen: Lege ein Passwort für ' + esc(user.email) + ' fest, dann kannst du dich zusätzlich mit E-Mail und Passwort anmelden.</span>' + field('acct-addpw', 'Passwort (min. 8 Zeichen)', 'password', 'new-password') + '<button type="button" class="btn btn-sm" onclick="RSAUTH.addEmailLogin()">E-Mail &amp; Passwort hinzufügen</button></div>' : '';
    return '<div class="panel-subblock"><span class="label">Anmeldemethoden</span>' + rows + (add ? '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">' + add + '</div>' : '') + addMail + pkBlock() + '<div id="acct-qrm" style="margin-top:12px"></div></div>';
  }
  function markFresh() { try { sessionStorage.setItem('rs_fresh_login', '1'); } catch (e) {} }
  function consumeFresh() {
    try {
      if (user && sessionStorage.getItem('rs_fresh_login')) {
        sessionStorage.removeItem('rs_fresh_login');
        localStorage.removeItem(HK + '_' + user.id);
        freshSync = true;
      }
    } catch (e) {}
  }
  function getH() { try { return JSON.parse(localStorage.getItem(HK + '_' + (user ? user.id : '')) || '{}'); } catch (e) { return {}; } }
  function setH(h) { try { localStorage.setItem(HK + '_' + user.id, JSON.stringify(h)); } catch (e) {} }

  /* Meldungen als Pop-up (wie bei Supabase): oben eingeblendet, per Wischen oder Tippen wegschiebbar, verschwindet nach einigen Sekunden */
  function msg(text, kind) {
    var host = $('rs-toasts');
    if (!host) { host = document.createElement('div'); host.id = 'rs-toasts'; host.setAttribute('aria-live', 'polite'); document.body.appendChild(host); }
    if (!text) { host.innerHTML = ''; return; }
    var k = kind || 'info', t = document.createElement('div'); t.className = 'rs-toast ' + k; t.setAttribute('role', k === 'error' ? 'alert' : 'status'); t.textContent = text;
    var x0 = 0, y0 = 0, dx = 0, dy = 0, drag = false, tm = 0;
    function gone() { clearTimeout(tm); if (!t.parentNode) return; t.classList.add('out'); setTimeout(function () { if (t.parentNode) t.remove(); }, 200); }
    function arm() { clearTimeout(tm); tm = setTimeout(gone, k === 'error' || k === 'warning' ? 9000 : 5000); }
    t.addEventListener('pointerdown', function (e) { drag = true; x0 = e.clientX; y0 = e.clientY; dx = dy = 0; clearTimeout(tm); try { t.setPointerCapture(e.pointerId); } catch (z) {} });
    t.addEventListener('pointermove', function (e) { if (!drag) return; dx = e.clientX - x0; dy = Math.min(0, e.clientY - y0); t.style.transition = 'none'; t.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; t.style.opacity = String(Math.max(0.2, 1 - Math.max(Math.abs(dx) / 220, Math.abs(dy) / 120))); });
    function up() { if (!drag) return; drag = false; if (Math.abs(dx) > 70 || dy < -35 || (Math.abs(dx) < 4 && dy === 0)) { gone(); return; } t.style.transition = ''; t.style.transform = ''; t.style.opacity = ''; arm(); }
    t.addEventListener('pointerup', up); t.addEventListener('pointercancel', up);
    host.innerHTML = ''; host.appendChild(t); arm();
  }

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

  /* ---------- Sync-Kern ---------- */
  function localHefts() {
    var out = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && k.indexOf(BK_PRE) === 0) { try { out['heft:' + k.slice(BK_PRE.length)] = JSON.parse(localStorage.getItem(k)); } catch (e) {} }
    }
    return out;
  }
  async function localApp() { try { var a = window.notebookAppApi; return a && a.getAppState ? await a.getAppState() : null; } catch (e) { return null; } }
  function setStatus(text) { lastMsg = text; var el = $('acct-sync'); if (el) el.textContent = text; }

  function rebuildIdx() {
    var list = [], keep = null;
    var hs = localHefts();
    Object.keys(hs).forEach(function (k) { list.push({ id: k.slice(5), name: hs[k].name || 'Heft' }); });
    try { keep = JSON.parse(localStorage.getItem(BK_IDX) || 'null'); } catch (e) {}
    var cur = keep && keep.current && list.some(function (x) { return x.id === keep.current; }) ? keep.current : (list[0] ? list[0].id : null);
    localStorage.setItem(BK_IDX, JSON.stringify({ current: cur, list: list }));
  }

  /* ---------- Daten nur hinzufügen (Geräte-Übernahme) ---------- */
  function addData(data) {
    var added = { hefte: 0, verlauf: 0, spiele: 0 };
    hefteOf(data).forEach(function (x) {
      var key = BK_PRE + x.id, ex = localStorage.getItem(key);
      if (ex !== null) {
        var e = parseJ(ex); if (e && hash(e) === hash(x.d)) return;
        key = BK_PRE + x.id + '-i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        x.d.name = (x.d.name || 'Heft') + ' (importiert)';
      }
      try { localStorage.setItem(key, JSON.stringify(x.d)); added.hefte++; } catch (e2) {}
    });
    Object.keys(SP).forEach(function (sk) {
      var inc = histOf(data, sk), mod = window[SP[sk].mod]; if (!inc || !inc.items.length || !mod) return;
      var cur = histOf(Object.keys(localStorage).reduce(function (o, k) { if (k === SP[sk].ls) o[k] = localStorage.getItem(k); return o; }, {}), sk) || { items: [], del: {} };
      var have = {}; cur.items.forEach(function (it) { have[it.id] = 1; });
      var merged = mod.merge(cur, { items: inc.items, del: {} });
      try { localStorage.setItem(SP[sk].ls, JSON.stringify(merged)); } catch (e3) { return; }
      merged.items.forEach(function (it) { if (!have[it.id]) added[sk]++; });
    });
    if (added.hefte) rebuildIdx();
    return added;
  }
  function addedText(a) {
    var parts = [];
    if (a.hefte) parts.push(a.hefte + (a.hefte === 1 ? ' Heft' : ' Hefte'));
    if (a.verlauf) parts.push(a.verlauf + ' Druckverlauf-' + (a.verlauf === 1 ? 'Eintrag' : 'Einträge'));
    if (a.spiele) parts.push(a.spiele + ' Spielverlauf-' + (a.spiele === 1 ? 'Eintrag' : 'Einträge'));
    return parts.length ? parts.join(', ') + ' hinzugefügt.' : 'Es gab nichts Neues zu ergänzen.';
  }
  var pendingImport = null;
  function guestSnap() { return parseJ(localStorage.getItem(NS_PRE + 'guest')); }
  function guestSummary() { var g = guestSnap(); if (!g) return null; var sm = summarize(g); return (sm.nH || sm.nV || sm.nS) ? { snap: g, sm: sm } : null; }
  function checkImport() { /* Konto ist Pflicht: keine Nachfrage mehr zur Übernahme von Gerätedaten */ }
  /* Konto nur mit Passkey: nach der E-Mail-Bestätigung gleich den Passkey einrichten lassen */
  function pkNewMail() { try { return localStorage.getItem('rs_pk_new') || ''; } catch (e) { return ''; } }
  /* Nach dem Erstellen eines Kontos: Name und Profilbild abfragen (optional) */
  function profNewMail() { try { return localStorage.getItem('rs_prof_new') || ''; } catch (e) { return ''; } }
  function checkProf() {
    if (!user || switching) return;
    var md = user.user_metadata || {};
    if (md.prof_done) { try { localStorage.removeItem('rs_prof_new'); } catch (e) {} return; } /* auf einem anderen Gerät schon erledigt */
    if (!profNewMail()) { /* Erste Anmeldung über Google/GitHub: Konto ist gerade erst entstanden */
      var ap = (user.app_metadata || {}).provider, c = Date.parse(user.created_at), l = Date.parse(user.last_sign_in_at);
      if (ap && ap !== 'email' && isFinite(c) && isFinite(l) && Math.abs(l - c) < 15 * 60 * 1000) { try { localStorage.setItem('rs_prof_new', String(user.email || '').toLowerCase()); } catch (e) {} }
    }
    if (!profNewMail()) return;
    if (profNewMail() !== String(user.email || '').toLowerCase()) return;
    if (view === 'recovery' || view === 'import' || needWelcome()) return;
    view = 'profsetup'; RSAUTH.open();
  }
  function checkPk() {
    if (!user || switching || !pkNewMail()) return;
    if (pkNewMail() !== String(user.email || '').toLowerCase()) return;
    if (view === 'recovery' || view === 'import' || view === 'profsetup' || needWelcome()) return; /* nie ein anderes Fenster verdrängen */
    if (!pkOk()) { try { localStorage.removeItem('rs_pk_new'); } catch (e) {} return; }
    view = 'pksetup'; RSAUTH.open();
  }
  function themeBlock() {
    var cur = (window.appState && appState.theme) || 'system';
    var ic = function (p, x) { return '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; };
    var opts = [['light', 'Hell', ic('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>')], ['dark', 'Dunkel', ic('<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>')], ['system', 'Gerät', ic('<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>')]];
    var apple = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (apple) {
      /* Apple-Geräte: das echte Auswahlmenü von iOS/macOS (ohne Symbole) statt unseres Wählers */
      return '<div class="panel-subblock"><span class="label">Darstellung</span><div class="rs-native-row"><span class="rs-native-ic" id="acct-theme-ic" aria-hidden="true">' + opts.map(function (o) {
        return '<span data-ic="' + o[0] + '"' + (cur === o[0] ? '' : ' hidden') + '>' + o[2] + '</span>';
      }).join('') + '</span><select id="acct-theme" data-theme-select class="select-control rs-native-select" aria-label="Darstellung" onchange="RSAUTH.setTheme(this.value)">' + opts.map(function (o) {
        return '<option value="' + o[0] + '"' + (cur === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></div><p class="muted-note">„Gerät“ folgt der Einstellung deines Geräts.</p></div>';
    }
    return '<div class="panel-subblock"><span class="label">Darstellung</span><div id="acct-theme" class="segmented rs-lq rs-icons">' + opts.map(function (o) {
      return '<button type="button" class="seg-btn" aria-label="' + o[1] + '" title="' + o[1] + '" data-theme-opt="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '" onclick="RSAUTH.setTheme(\'' + o[0] + '\')">' + o[2] + '</button>';
    }).join('') + '</div><p class="muted-note" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">' + opts[2][2].replace('class="icon-svg"', 'class="icon-svg" style="width:16px;height:16px"') + ' folgt der Einstellung deines Geräts.</p></div>';
  }
  var IC_AB = '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>';
  var IC_DS = '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.7-1.6 1.6-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7" r="1"/></svg>';
  var INVITE_DEF = 'Hallo, probier mal Rätslio?!';
  function inviteCustom() { try { return localStorage.getItem('rs_invite_custom') === '1'; } catch (x) { return false; } }
  function inviteMsgGet() { var m = null; try { m = localStorage.getItem('rs_invite_msg'); } catch (x) {} return m === null ? INVITE_DEF : m; }
  function invitePreviewText() {
    var c = inviteCustom() ? inviteMsgGet().trim() : '';
    return c ? esc(c).replace(/\n/g, '<br>') : '<b>' + esc((user && user.email) || 'deine Adresse') + '</b> hat dich zu Rätslio? eingeladen. Nimm die Einladung an, um dein Konto zu bestätigen.';
  }
  function invitePreview() {
    var F = 'font-family:Arial,Helvetica,sans-serif;';
    return '<div class="panel-subblock"><span class="label">Vorschau der E-Mail</span><p class="muted-note">So sieht die Einladung für die eingeladene Person aus' + (inviteCustom() ? ' (mit deiner Nachricht)' : ' (mit dem Standardtext)') + '.</p>' +
      '<div style="background:#e9eef2;border-radius:12px;padding:18px 10px;color:#44525c">' +
      '<div style="text-align:center;padding:0 0 12px;' + F + 'font-size:26px;font-weight:bold;color:#3c5a6e;letter-spacing:-.5px">Rätslio<img src="/beta/icons/rl-512.png" width="28" height="28" alt="?" style="vertical-align:middle;margin-left:5px;border-radius:7px"></div>' +
      '<div style="background:#fff;border-radius:14px;padding:22px 20px;border-top:5px solid #3c5a6e;max-width:480px;margin:0 auto;' + F + '">' +
      '<div style="font-size:19px;font-weight:bold;color:#2b3a44;padding:0 0 10px">Du wurdest eingeladen</div>' +
      '<div id="acct-invite-prev" style="font-size:14px;line-height:1.6;color:#44525c;padding:0 0 16px;overflow-wrap:anywhere">' + invitePreviewText() + '</div>' +
      '<div style="text-align:center;padding:0 0 16px"><span style="display:inline-block;background:#3c5a6e;color:#fff;font-size:14px;font-weight:bold;padding:11px 24px;border-radius:10px">Einladung annehmen</span></div>' +
      '<div style="font-size:12px;line-height:1.6;color:#7a8892;padding:10px 0 0;border-top:1px solid #e3e9ee">Du kennst die einladende Person nicht? Dann ignoriere diese E-Mail.</div></div>' +
      '<div style="text-align:center;padding:12px 0 0;' + F + 'font-size:11px;color:#8a97a0">Rätslio?</div></div></div>';
  }
  function details(key, icon, title, inner) {
    if (flatMode) return '<div class="acct-flat">' + inner + '</div>';
    return '<details class="acct-sec" id="acct-sec-' + key + '"' + (secOpen[key] ? ' open' : '') + ' ontoggle="RSAUTH.secToggle(\'' + key + '\',this.open)"><summary>' + icon + '<span>' + title + '</span></summary>' + inner + '</details>';
  }
  function accentBlock() {
    var cur = (window.appState && appState.accent) || 'default';
    var cols = { 'default': '#3c5a6e', green: '#3f6e49', orange: '#a8573a', violet: '#6a4f8c', rose: '#a03b52', teal: '#1f7a7a' };
    var isCustom = /^custom:#[0-9a-fA-F]{6}$/.test(cur), cv = isCustom ? cur.slice(7) : '#3c5a6e';
    var customSw = '<label class="acct-swatch acct-swatch-custom" title="Eigene Farbe" aria-label="Eigene Farbe wählen" style="position:relative;display:inline-block;background:' + (isCustom ? cv : 'conic-gradient(#e0554a,#e8b53b,#5fb760,#3bb5c9,#5a6ad6,#b25cc8,#e0554a)') + '"' + (isCustom ? ' aria-pressed="true"' : ' aria-pressed="false"') + '><input type="color" value="' + cv + '" style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;border:0;padding:0" oninput="RSAUTH.setAccentCustom(this.value,false)" onchange="RSAUTH.setAccentCustom(this.value,true)"></label>';
    return '<div class="panel-subblock"><span class="label">Akzentfarbe</span><div id="acct-accent" style="display:flex;flex-wrap:wrap;gap:10px">' + Object.keys(cols).map(function (k) {
      var nm = (window.RS_ACCENTS && RS_ACCENTS[k] && RS_ACCENTS[k].name) || k;
      return '<button type="button" class="acct-swatch" title="' + nm + '" aria-label="' + nm + '" aria-pressed="' + (cur === k) + '" style="background:' + cols[k] + '" onclick="RSAUTH.setAccent(\'' + k + '\')"></button>';
    }).join('') + customSw + '</div><p class="muted-note">Der bunte Kreis öffnet die Farbauswahl für eine eigene Farbe.</p></div>';
  }
  function fontBlock() {
    var P = window.rsViewPrefs; if (!P || !P.getFont) return '';
    var f = P.getFont();
    function o(v, t) { return '<option value="' + v + '"' + (f === v ? ' selected' : '') + '>' + t + '</option>'; }
    return '<div class="panel-subblock"><span class="label">Schrift</span><select class="select-control" aria-label="Schrift" onchange="RSAUTH.setFont(this.value)">' + o('sans', 'Rätslio Sans (Standard)') + o('classic', 'Outfit und Hanken Grotesk') + '</select><p class="muted-note">Nur die gewählte Schrift wird geladen. Gilt nur auf diesem Gerät.</p></div>';
  }
  /* Startbildschirm-Icon: immer dasselbe (kein Auswahl-Menü mehr). Rätslio-Blau mit dezentem Raster, weißem Zeichen und orangem Pünktchen: iOS dunkelt es im Dunkelmodus selbst ab. Gilt für neu hinzugefügte Web-Apps. */
  function hiApply() {
    try {
      Array.prototype.slice.call(document.querySelectorAll('link[rel="apple-touch-icon"],link[rel="apple-touch-icon-precomposed"]')).forEach(function (l) { l.parentNode.removeChild(l); });
      var a = document.createElement('link'); a.rel = 'apple-touch-icon'; a.setAttribute('sizes', '180x180'); a.href = '/beta/startbildschirm/icons/heim-180.png?v=beta1'; document.head.appendChild(a);
      var m = document.querySelector('link[rel="manifest"]');
      if (!m) { m = document.createElement('link'); m.rel = 'manifest'; document.head.appendChild(m); }
      m.href = '/beta/manifest.webmanifest';
    } catch (e) {}
  }
  hiApply();
  function viewBlock() {
    var P = window.rsViewPrefs; if (!P) return '';
    function row(k, label, hint) {
      return '<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" style="margin-top:3px"' + (P.get(k) ? ' checked' : '') + ' onchange="RSAUTH.setView(\'' + k + '\',this.checked)"><span>' + label + '<span class="muted-note" style="display:block">' + hint + '</span></span></label>';
    }
    return '<div class="panel-subblock"><span class="label">Bedienung</span>' +
      row('zoom', 'Zoomen erlauben', 'Mit zwei Fingern oder Doppeltippen vergrößern. Aus: die Seite lässt sich nicht versehentlich vergrößern.') +
      row('vivid', 'Kräftigere Farben', 'Schrift wird richtig schwarz (im dunklen Modus weiß), Farben leuchten stärker. Ohne zusätzliche Rahmen.') +
      row('calm', 'Bewegung reduzieren', 'Schaltet Animationen und Übergänge weitgehend ab. Hilft bei Schwindel oder wenn es ruhiger sein soll.') +
      '<p class="muted-note">Gilt nur auf diesem Gerät.</p></div>';
  }
  function wakeBlock() { return window.rsAwake ? rsAwake.html() : ''; }
  function numBlock() {
    var v = window.rsNumInput ? rsNumInput() : 'device';
    function o(k, x) { return '<option value="' + k + '"' + (v === k ? ' selected' : '') + '>' + x + '</option>'; }
    return '<div class="panel-subblock"><span class="label">Zahlen eingeben (Handy und Tablet)</span><select class="select-control" aria-label="Zahlen eingeben" onchange="RSAUTH.setNum(this.value)">' + o('device', 'Tastatur meines Geräts (Standard)') + o('site', 'Zahlenfeld der Website') + '</select><p class="sub" style="margin:6px 0 0;font-size:.85rem">Bei Zahlenmauer, Magischem Quadrat und Hitori gilt die Änderung nach dem nächsten Öffnen des Rätsels.</p></div>';
  }
  function motionBlock() {
    if (!window.rsMotion || !rsMotion.supported()) return '';
    return '<div class="panel-subblock"><span class="label">Sudoku mit Bewegung</span><label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" style="margin-top:3px"' + (rsMotion.get() ? ' checked' : '') + ' onchange="RSAUTH.setMotion(this)"><span>Felder durch Neigen wechseln<span class="muted-note" style="display:block">Das Handy neigen und kurz halten: nach rechts oder links für das Feld daneben, mit der Oberkante vom Körper weg für das Feld darüber, zur Brust hin für das Feld darunter. Nur im Hochformat. Gilt nur auf diesem Gerät.</span></span></label>' + (rsMotion.get() ? '<div style="margin:4px 0 8px"><span class="label" style="display:block">Empfindlichkeit</span><input type="range" min="0" max="100" step="1" value="' + rsMotion.sens() + '" aria-label="Empfindlichkeit der Neigung" style="width:100%" oninput="rsMotion.setSens(this.value);document.getElementById(\'rs-sens-txt\').textContent=rsMotion.sensText()"><span style="display:flex;justify-content:space-between;font-size:.8rem;opacity:.75"><span>Leicht</span><span>Standard</span><span>Schwer</span></span><span id="rs-sens-txt" class="muted-note" style="display:block;margin-top:4px">' + rsMotion.sensText() + '</span><span class="muted-note" style="display:block">Links wechselt das Feld schon bei kleiner Drehung und kurzem Halten, rechts braucht es eine größere Drehung und längeres Halten. In der Mitte gelten die Standardwerte (25° und 0,2 Sekunden).</span></div>' : '') + (rsMotion.denied && rsMotion.denied() ? '<span style="display:block;margin:6px 0;padding:10px 12px;border-radius:10px;background:#b3261e;color:#fff;font-size:.9rem;line-height:1.35" role="alert">Der Zugriff auf Bewegung und Ausrichtung wurde abgelehnt. iPhone: Safari bzw. die App ganz beenden (im App-Wechsler nach oben wegwischen), neu öffnen, den Schalter erneut einschalten und „Erlauben“ wählen. Nur Website-Daten löschen reicht oft nicht. Android: in den Website-Einstellungen des Browsers „Bewegungssensoren“ erlauben.</span>' : '') + '</div>';
  }
  function favBlock() {
    var F = window.rsFav; if (!F) return '';
    var c = F.get();
    var o = Object.keys(F.names).map(function (k) { return '<option value="' + k + '"' + (c === k ? ' selected' : '') + '>' + F.names[k] + '</option>'; }).join('');
    return '<div class="panel-subblock"><span class="label">Lieblingsrätsel</span><select class="select-control" aria-label="Lieblingsrätsel" onchange="RSAUTH.setFav(this.value)">' + o + '</select><p class="muted-note">Deine Lieblingsrätselart steht am Handy unten in der Leiste statt „Rätslio“ und ist im Menü und auf der Startseite die erste. Gilt nur auf diesem Gerät.</p></div>';
  }
  function barPickBlock() { try { return window.rsNav && rsNav.pickHtml ? rsNav.pickHtml() : ''; } catch (e) { return ''; } }
  function designSection() { return details('des', IC_DS, 'Design', themeBlock() + favBlock() + barPickBlock() + accentBlock() + fontBlock() + wakeBlock() + numBlock() + motionBlock() + viewBlock()); }
  function abBlock() {
    var p = (window.appState && appState.print) || {}, nm = p.nameMode === 'account' ? 'account' : 'line', dm = p.dateMode === 'line' ? 'line' : 'today', sl = p.showLink !== false;
    function row(key, label, cur, opts) {
      return '<div class="field-group"><span class="field-label">' + label + '</span><div style="display:flex;flex-wrap:wrap;gap:8px">' + opts.map(function (o) {
        return '<button type="button" class="btn btn-sm' + (cur === o[0] ? ' btn-primary' : '') + '" aria-pressed="' + (cur === o[0]) + '" onclick="RSAUTH.setAb(\'' + key + '\',\'' + o[0] + '\')">' + o[1] + '</button>';
      }).join('') + '</div></div>';
    }
    function txt(key, label, cur, ph) {
      return '<div class="field-group"><label class="field-label">' + label + '</label><input class="input-control" type="text" maxlength="80" value="' + esc(cur || '') + '" placeholder="' + esc(ph) + '" onchange="RSAUTH.setAb(\'' + key + '\',this.value)"></div>';
    }
    var inner = '<div class="panel-subblock">' +
      row('nameMode', 'Name vorausfüllen', nm, [['line', 'Schreiblinie'], ['account', 'Name des Kontos']]) +
      row('dateMode', 'Datum vorausfüllen', dm, [['today', 'Datum des Tages'], ['line', 'Schreiblinie']]) +
      '<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" style="margin-top:3px"' + (sl ? ' checked' : '') + ' onchange="RSAUTH.setLink(this.checked)"><span>Link unten als Fußzeile anzeigen<span class="muted-note" style="display:block">Druckt „raetslio.github.io“ unten auf das Blatt. Ausgeschaltet bleibt die Fußzeile leer.</span></span></label>' +
      '<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" style="margin-top:3px"' + (p.showTitleField ? ' checked' : '') + ' onchange="RSAUTH.setAb(\'showTitleField\',this.checked)"><span>Titel-Feld im Druckfenster anzeigen<span class="muted-note" style="display:block">Damit kannst du das Arbeitsblatt vor dem Drucken umbenennen.</span></span></label>' +
      txt('titleDefault', 'Eigener Standardtitel', p.titleDefault, 'z. B. Rätselspaß (leer = Name des Rätsels)') +
      txt('subtitle', 'Untertitel / Kopfzeile', p.subtitle, 'z. B. Klasse 5b oder Hausaufgabe') +
      '<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" style="margin-top:3px"' + (p.showInstr !== false ? ' checked' : '') + ' onchange="RSAUTH.setAb(\'showInstr\',this.checked)"><span>Anleitung / Spielregeln auf dem Blatt anzeigen</span></label>' +
      '<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" style="margin-top:3px"' + (p.showLoesen !== false ? ' checked' : '') + ' onchange="RSAUTH.setAb(\'showLoesen\',this.checked)"><span>QR-Code und Kurzcode für die Lösungen auf das Blatt drucken<span class="muted-note" style="display:block">Ausgeschaltet wird „Lösen“ auch im Menü, in der unteren Leiste und auf der Startseite ausgeblendet.</span></span></label>' +
      '<p class="muted-note">Gilt für das Druckfenster. Name und Datum kannst du dort weiterhin von Hand ändern.</p></div>';
    return details('ab', IC_AB, 'Arbeitsblätter', inner);
  }
  /* Löschliste für Hefte: gelöschte Hefte werden mit ID und Zeitpunkt vermerkt (Zeile „heftdel“ in user_data) und auf allen Geräten
     entfernt. Wert > 0 = gelöscht, Wert < 0 = wieder angelegt (z. B. Import). Der jüngere Eintrag je ID gilt. So kann ein zweites Gerät
     gelöschte Hefte nie mehr hochladen, auch wenn sich dort der Vergleichswert (Hash) geändert hat. */
  var inSyncRm = false, pendingSync = false;
  function tombKey() { return 'rs_hdel_' + (user ? user.id : ''); }
  function getTomb() { try { var t = JSON.parse(localStorage.getItem(tombKey()) || '{}'); return t && typeof t === 'object' ? t : {}; } catch (e) { return {}; } }
  function setTomb(t) { try { localStorage.setItem(tombKey(), JSON.stringify(t)); } catch (e) {} }
  function mergeTomb(a, b) {
    var o = {}; [a, b].forEach(function (t) { Object.keys(t || {}).forEach(function (id) { var v = +t[id]; if (!v) return; if (!(id in o) || Math.abs(v) > Math.abs(o[id])) o[id] = v; }); });
    var cut = Date.now() - 180 * 864e5; Object.keys(o).forEach(function (id) { if (Math.abs(o[id]) < cut) delete o[id]; });
    return o;
  }
  async function waitSync() { for (var i = 0; i < 24 && syncing; i++) await new Promise(function (r) { setTimeout(r, 250); }); await sync(); }

  async function sync() {
    if (!sb || !user || switching) return;
    if (syncing) { pendingSync = true; return; } /* Änderung während laufender Synchronisierung: danach sofort nachholen */
    syncing = true; setStatus('Synchronisiere …');
    var needReload = false;
    try {
      var res = await sb.from('user_data').select('k,v,updated_at'); if (res.error) throw res.error;
      if ((!aliveChecked || Date.now() - aliveAt > 55000) && !(await checkAlive())) { syncing = false; return; }
      var remote = {}; res.data.forEach(function (r) { remote[r.k] = r.v; });
      if ('profile' in remote) {
        var pa = remote.profile && remote.profile.avatar != null ? remote.profile.avatar : null, pn = remote.profile && remote.profile.name || ''; delete remote.profile;
        if (pa !== avatarCustom || pn !== nameCustom) { avatarCustom = pa; nameCustom = pn; setAvCache(pa); try { if (pn) localStorage.setItem(nmKey(), pn); else localStorage.removeItem(nmKey()); } catch (e) {} renderBtn(); var ab = $('acct-body'); if (ab && user && view !== 'import' && !ab.contains(document.activeElement)) render(); }
      }
      var local = localHefts(), app = await localApp();
      if (!app && typeof window.saveStateToHost === 'function') { try { await window.saveStateToHost(); app = await localApp(); } catch (e) {} }
      if (app) { if (app.nav) { app = Object.assign({}, app); delete app.nav; } local.appstate = app; }
      try { var nv = window.rsNav && rsNav.get ? rsNav.get() : null; if (nv) local.nav = nv; } catch (e) {}
      Object.keys(SP).forEach(function (sk) {
        var lv = null; try { lv = JSON.parse(localStorage.getItem(SP[sk].ls) || 'null'); } catch (e) {}
        if (lv && Array.isArray(lv.items)) local[sk] = lv;
      });
      var H = getH(), toPush = {}, toDel = [];
      var remoteTomb = (remote.heftdel && remote.heftdel.ids) || {}; delete remote.heftdel;
      var tomb = mergeTomb(remoteTomb, getTomb());
      Object.keys(tomb).forEach(function (id) {
        if (tomb[id] < 0) return; var hk = 'heft:' + id;
        if (hk in local) { inSyncRm = true; try { localStorage.removeItem(BK_PRE + id); } catch (e) {} inSyncRm = false; delete local[hk]; needReload = true; }
        if (hk in remote) { toDel.push(hk); delete remote[hk]; }
        delete H[hk];
      });
      setTomb(tomb);
      if (Object.keys(tomb).length && hash({ ids: tomb }) !== hash({ ids: remoteTomb })) toPush.heftdel = { ids: tomb };
      var remoteHeft = Object.keys(remote).some(function (k) { return k.indexOf('heft:') === 0; });
      var keys = {}; Object.keys(local).concat(Object.keys(remote)).forEach(function (k) { keys[k] = 1; });
      Object.keys(keys).forEach(function (k) {
        var inL = k in local, inR = k in remote, h = H[k];
        var hl = inL ? hash(local[k]) : null, hr = inR ? hash(remote[k]) : null;
        function applyRemote() {
          if (k === 'appstate') { if (window.notebookAppApi && window.notebookAppApi.setAppState) { var ra = Object.assign({}, remote[k]); delete ra.nav; window.notebookAppApi.setAppState(ra); needReload = true; } }
          else if (k === 'nav') { try { localStorage.setItem('rs_nav', JSON.stringify(remote[k])); } catch (e) {} needReload = true; }
          else if (SP[k]) { localStorage.setItem(SP[k].ls, JSON.stringify(remote[k])); if (window[SP[k].mod]) window[SP[k].mod].render(); }
          else { localStorage.setItem(BK_PRE + k.slice(5), JSON.stringify(remote[k])); needReload = true; }
          H[k] = hr;
        }
        function pushLocal() { if (k.indexOf('heft:') === 0 && isEmptyDefault(local[k])) return; toPush[k] = local[k]; H[k] = hl; }
        if (SP[k] && inL && inR && hl !== hr) {
          var mod = window[SP[k].mod], merged = mod ? mod.merge(local[k], remote[k]) : local[k];
          localStorage.setItem(SP[k].ls, JSON.stringify(merged));
          toPush[k] = merged; H[k] = hash(merged); if (mod) mod.render();
          return;
        }
        if (inL && inR) {
          if (hl === hr) { H[k] = hl; return; }
          var lc = hl !== h, rc = hr !== h;
          if (rc && !lc) applyRemote(); else if (lc && !rc) pushLocal(); else if (h === undefined) applyRemote(); else pushLocal();
        } else if (inL) {
          if (k === 'nav') {
            if (h !== undefined && hl === h) { try { localStorage.removeItem('rs_nav'); } catch (e) {} delete H[k]; needReload = true; } else pushLocal();
          } else if (h !== undefined && k !== 'appstate' && !SP[k]) {
            if (hl === h) { inSyncRm = true; localStorage.removeItem(BK_PRE + k.slice(5)); inSyncRm = false; delete H[k]; needReload = true; } else pushLocal();
          } else if (k.indexOf('heft:') === 0 && h === undefined && isEmptyDefault(local[k]) && remoteHeft) {
            inSyncRm = true; localStorage.removeItem(BK_PRE + k.slice(5)); inSyncRm = false; needReload = true;
          } else pushLocal();
        } else if (inR) {
          if (h !== undefined && hr === h && !SP[k]) { toDel.push(k); delete H[k]; } else applyRemote();
        }
      });
      var rows = Object.keys(toPush).map(function (k) { return { user_id: user.id, k: k, v: toPush[k], updated_at: new Date().toISOString() }; });
      if (rows.length) { var u = await sb.from('user_data').upsert(rows); if (u.error) throw u.error; }
      if (toDel.length) { var d = await sb.from('user_data').delete().in('k', toDel); if (d.error) throw d.error; }
      setH(H);
      var wasHeft = needReload; if (wasHeft) rebuildIdx();
      setStatus('Synchronisiert um ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr.');
      if (needReload && /^\/beta\/(beta\/)?loesen(\/|$)/.test(location.pathname)) needReload = false; /* Lösungsseite: nie neu laden (die angezeigte Lösung ginge verloren), die Daten sind schon gespeichert */
      if (needReload) {
        var lastRl = 0; try { lastRl = +sessionStorage.getItem('rs_last_reload') || 0; } catch (e) {}
        if (freshSync || Date.now() - lastRl > 20000) {
          try { sessionStorage.setItem('rs_last_reload', String(Date.now())); } catch (e) {}
          syncing = false; location.reload(); return;
        }
      }
    } catch (e) {
      freshSync = false; syncing = false; pendingSync = false; inSyncRm = false;
      if (await checkAlive()) setStatus('Synchronisierung fehlgeschlagen: ' + err(e));
      return;
    }
    freshSync = false; syncing = false;
    if (pendingSync) { pendingSync = false; setTimeout(sync, 400); }
  }
  function schedulePush() {
    if (!user) return;
    if (switching) return;
    clearTimeout(pushTimer); pushTimer = setTimeout(function () { sync(); }, 1800);
  }

  /* Änderungen erkennen */
  (function hook() {
    var sp = window.schedulePersist;
    if (typeof sp === 'function') window.schedulePersist = function () { sp.apply(this, arguments); schedulePush(); };
    var os = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k) { if (switching && this === window.localStorage && isAcctKey(k)) return; os.apply(this, arguments); try { if (this === window.localStorage && typeof k === 'string' && k.indexOf('raetsel_heft') === 0) { if (user && !inSyncRm && k.indexOf(BK_PRE) === 0) { var tid = k.slice(BK_PRE.length), tt = getTomb(); if (tt[tid] > 0) { tt[tid] = -Date.now(); setTomb(tt); } } schedulePush(); } } catch (e) {} };
    var orm = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (k) { if (switching && this === window.localStorage && isAcctKey(k)) return; orm.apply(this, arguments); try { if (this === window.localStorage && typeof k === 'string' && k.indexOf(BK_PRE) === 0) { if (user && !inSyncRm && !switching) { var rid = k.slice(BK_PRE.length), rt2 = getTomb(); rt2[rid] = Date.now(); setTomb(rt2); } schedulePush(); } } catch (e) {} };
    function pull() {
      if (!user || document.visibilityState !== 'visible') return;
      var pm = $('print-modal'); if (pm && pm.getAttribute('data-open') === 'true') return;
      sync();
    }
    document.addEventListener('visibilitychange', function () {
      if (!user) return;
      if (document.visibilityState === 'hidden') { clearTimeout(pushTimer); sync(); } else pull();
    });
    window.addEventListener('focus', pull);
    setInterval(pull, 60000);
  })();

  /* Hinweis „E-Mail-Adresse geändert“: bleibt nach Neuladen sichtbar, bis er bestätigt wurde */
  var mailPopupOpen = false;
  function mailDonePopup() {
    if (!user || mailPopupOpen || typeof rsConfirm !== 'function') return;
    try {
      var pend = localStorage.getItem('rs_mail_pending');
      if (pend && user.email && pend === user.email.toLowerCase()) { localStorage.setItem('rs_mail_notice', '1'); localStorage.removeItem('rs_mail_pending'); }
      if (localStorage.getItem('rs_mail_notice') !== '1') return;
    } catch (e) { return; }
    mailPopupOpen = true;
    rsConfirm('Deine E-Mail-Adresse wurde auf ' + (user.email || '') + ' geändert. Ab jetzt meldest du dich damit an.', { title: 'E-Mail-Adresse geändert', ok: 'OK', cancel: 'Schließen' }).then(function () {
      mailPopupOpen = false;
      try { localStorage.removeItem('rs_mail_notice'); } catch (e) {}
      render();
    });
  }
  function loggedIn(session) {
    dbg('loggedIn Sitzung=' + !!session + ' mfaDone=' + mfaDone + ' view=' + view);
    if (!session) mfaDone = false;
    if (session && !mfaDone && sb && sb.auth && sb.auth.mfa) { mfaCheck(session).catch(function (e) { dbg('FEHLER mfaCheck ' + (e && e.message || e)); try { view = 'login'; render(); msg('Die Zwei-Faktor-Prüfung ist abgebrochen: ' + err(e) + ' Bitte versuche es noch einmal.', 'error'); } catch (x) {} }); return; } /* Zweitfaktor zuerst (05c-mfa.js) */
    if (!session) { atoCode = ''; atoAct = ''; atoInfo = null; } /* Notfall-Code nie nach dem Abmelden im Speicher lassen */
    user = session ? session.user : null;
    if (window.rsKonten) { if (!user) rsKonten.signedOut(); else if (rsKonten.signedIn(user, avatarUrl())) return; } /* mehrere Konten */
    if (ensureNamespace()) return;
    consumeFresh(); loadAvatarCache();
    /* Lokaler Spielstand bleibt auch ohne Anmeldung erhalten */
    try { if (user) localStorage.setItem('rs_cloud_on', '1'); else localStorage.removeItem('rs_cloud_on'); } catch (e) {}
    renderBtn(); render();
    if (!user) { if (claudeErrText) { var ce = claudeErrText; claudeErrText = ''; setTimeout(function () { msg(ce, 'error'); }, 150); } toLogin(); return; }
    anonSupport(false); try { document.documentElement.classList.remove('rs-anon-loesen'); } catch (e) {} try { sessionStorage.removeItem('rs_no_autopk'); } catch (e) {}
    reveal();
    if (ON_LOGIN) { dbg('Anmeldeseite: view=' + view + ' needWelcome=' + needWelcome() + ' inviteShown=' + inviteShown + ' -> ' + ((view !== 'recovery' && !(needWelcome() && !inviteShown)) ? 'weiter zur App' : 'bleibt hier')); if (view !== 'recovery' && !(needWelcome() && !inviteShown)) toApp(); return; }
    oauthNote();
    setTimeout(checkProf, 300); setTimeout(checkPk, 400); setTimeout(checkImport, 1200); setTimeout(mailDonePopup, 500);
  }
  function checkNews() { /* bestehende Konten einmalig nach den Neuigkeiten-Mails fragen; bis zur Antwort bleiben sie aktiv */
    if (!user || switching || ON_LOGIN || view !== 'login') return;
    var m = $('acct-modal'); if (m && m.getAttribute('data-open') === 'true') return;
    if ((user.user_metadata || {}).news_asked) return;
    view = 'newsask'; RSAUTH.open();
  }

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

  /* ---------- Notfall-Code gegen Konto-Übernahme (Konto > Sicherheit; Gegenstück: Seite /ato/, Funktion „ato“) ---------- */
  var atoInfo = null, atoErr = '', atoAct = '', atoCode = '', atoCapT = '', atoBusy = false;
  function atoDate(d) { try { return new Date(d).toLocaleDateString('de-DE', { dateStyle: 'long' }); } catch (e) { return String(d || ''); } }
  function atoGroup(c) { return String(c || '').replace(/(.{6})(?=.)/g, '$1-'); }
  function atoCapDraw() {
    atoCapT = ''; if (!capOn() || !$('acct-ato-cap')) return;
    function draw() { var c = $('acct-ato-cap'); if (!c || !window.turnstile) return; try { window.turnstile.render(c, { sitekey: TURNSTILE_SITE_KEY, language: 'de', callback: function (t) { atoCapT = t; }, 'expired-callback': function () { atoCapT = ''; }, 'error-callback': function () { atoCapT = ''; } }); } catch (e) {} }
    var tries = 0;
    (function wait() {
      if (window.turnstile) { draw(); return; }
      if (++tries > 40) return;
      if (!document.querySelector('script[src*="turnstile/v0/api.js"]')) { var sc = document.createElement('script'); sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; sc.async = true; document.head.appendChild(sc); }
      setTimeout(wait, 300);
    })();
  }
  function atoPaint() {
    var box = $('acct-atobox'); if (!box || !user) return;
    var h = '<span class="label">Notfall-Code (Konto-Übernahme)</span>';
    if (!hasEmailLogin()) { box.innerHTML = h + '<p class="muted-note">Der Notfall-Code braucht ein Konto mit E-Mail und Passwort. Er ist für Konten, die nur über Google oder GitHub angemeldet werden, nicht verfügbar.</p>'; return; }
    var i = atoInfo && atoInfo.uid === user.id ? atoInfo : null;
    h += '<p class="muted-note">Falls jemand dein Konto übernimmt und du E-Mail und Passwort nicht mehr hast: Mit einem 30-stelligen Code (mehr brauchst du nicht) kannst du dich auf <b>raetslio.github.io/ato/</b> auf allen Geräten abmelden, das Konto löschen oder ein neues Konto mit den gleichen Daten erstellen. Zum Erstellen, Erneuern und Deaktivieren brauchst du dein Passwort.</p>';
    if (atoCode) {
      h += '<div class="feedback-banner warning" role="status" style="display:block"><b>Dein Code wird nur jetzt angezeigt.</b> Speichere ihn getrennt vom Konto (Passwortmanager, Ausdruck).</div>' +
        '<p style="margin:10px 0 4px"><span class="muted-note">Sicherheitscode</span></p><p style="font:600 1.05rem/1.5 ui-monospace,Menlo,Consolas,monospace;overflow-wrap:anywhere;margin:0 0 8px;user-select:all">' + esc(atoGroup(atoCode)) + '</p>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn btn-sm" onclick="RSAUTH.atoCopy()">Kopieren</button><button type="button" class="btn btn-sm" onclick="RSAUTH.atoSave()">Als Textdatei speichern</button><button type="button" class="btn btn-sm btn-primary" onclick="RSAUTH.atoDone()">Ich habe ihn gespeichert</button></div>';
    } else if (atoAct) {
      h += '<p class="muted-note">' + (atoAct === 'create' ? (i && i.active ? 'Ein neuer Code wird erzeugt. Die bisherigen Codes gelten noch <b>30 Tage</b>, danach nur noch der neue.' : 'Ein Code wird erzeugt.') : 'Der Notfall-Code wird deaktiviert. Aus Sicherheitsgründen gilt er noch <b>30 Tage</b>, erst danach ist er aus.') + ' Bitte bestätige mit deinem Passwort.</p>' +
        field('acct-ato-pw', 'Dein Passwort', 'password', 'current-password') + (capOn() ? '<div id="acct-ato-cap" style="display:flex;justify-content:center;min-height:65px;margin:4px 0"></div>' : '') +
        '<div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn btn-primary" onclick="RSAUTH.atoGo()">' + (atoAct === 'create' ? 'Code erzeugen' : 'Deaktivieren') + '</button><button type="button" class="btn btn-sm" onclick="RSAUTH.atoCancel()">Abbrechen</button></div>';
    } else if (!i) {
      h += atoErr ? '<p class="muted-note">' + esc(atoErr) + '</p><button type="button" class="btn btn-sm" onclick="RSAUTH.atoReload()">Erneut versuchen</button>' : '<p class="muted-note">Wird geladen …</p>';
    } else if (!i.active) {
      h += '<p class="muted-note"><b>Nicht aktiv.</b></p><button type="button" class="btn" onclick="RSAUTH.atoStart(\'create\')">Notfall-Code erstellen</button>';
    } else {
      h += '<p class="muted-note"><b>' + (i.disabling ? 'Wird am ' + esc(atoDate(i.until)) + ' deaktiviert.' : 'Aktiv.') + '</b>' + (i.disabling ? ' Bis dahin gilt der Code weiter.' : (i.olderUntil ? ' Ein älterer Code gilt noch bis ' + esc(atoDate(i.olderUntil)) + '.' : '')) + '</p>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn" onclick="RSAUTH.atoStart(\'create\')">Neuen Code erzeugen</button>' + (i.disabling ? '' : '<button type="button" class="btn" onclick="RSAUTH.atoStart(\'disable\')">Deaktivieren</button>') + '</div>';
    }
    box.innerHTML = h;
    if (atoAct && !atoCode) { atoCapDraw(); var pw = $('acct-ato-pw'); if (pw) pw.addEventListener('keydown', function (e) { if (e.key === 'Enter') RSAUTH.atoGo(); }); }
  }
  async function atoCall(body) {
    try {
      var r = await sb.functions.invoke('ato', { body: body });
      if (r.error) { var st = r.error.context && r.error.context.status; return { ok: false, error: st === 404 ? 'Der Notfall-Code ist noch nicht eingerichtet (Funktion „ato“ fehlt).' : 'Keine Verbindung oder Fehler' + (st ? ' (' + st + ')' : '') + '. Bitte versuche es später erneut.' }; }
      return r.data || { ok: false, error: 'Keine Antwort vom Server.' };
    } catch (e) { return { ok: false, error: 'Keine Verbindung zum Server.' }; }
  }
  async function atoLoad(force) {
    if (!user || !$('acct-atobox')) return;
    if (!hasEmailLogin() || (atoInfo && atoInfo.uid === user.id && !force)) { atoPaint(); return; }
    atoErr = ''; atoPaint();
    var r = await atoCall({ action: 'status' });
    if (r.ok) atoInfo = r; else { atoInfo = null; atoErr = r.error || 'Der Status konnte nicht geladen werden.'; }
    atoPaint();
  }
  Object.assign(window.RSAUTH, {
    atoReload: function () { atoLoad(true); },
    atoStart: function (a) { atoAct = a; msg(''); atoPaint(); },
    atoCancel: function () { atoAct = ''; msg(''); atoPaint(); },
    atoGo: async function () {
      if (atoBusy || !user) return;
      var pw = val('acct-ato-pw'); if (!pw) { msg('Bitte gib dein Passwort ein.', 'warning'); return; }
      if (capOn() && !atoCapT) { msg('Bitte bestätige zuerst das Captcha.', 'warning'); return; }
      atoBusy = true; msg('Wird geprüft …', 'info');
      var r = await atoCall({ action: atoAct, password: pw, captchaToken: atoCapT || undefined });
      atoBusy = false;
      if (!r.ok) { msg(r.error || 'Das hat nicht geklappt.', 'error'); try { if (window.turnstile && capOn()) { atoCapT = ''; window.turnstile.reset(); } } catch (e) {} return; }
      atoInfo = r; var was = atoAct; atoAct = ''; atoCode = r.code || ''; msg(was === 'create' ? 'Code erstellt.' : 'Deaktivierung vorgemerkt: der Code gilt noch 30 Tage.', 'success'); atoPaint();
    },
    atoText: function () { return 'Rätslio? Notfall-Code (Konto-Übernahme)\nSeite: https://raetslio.github.io/ato/\nSicherheitscode: ' + atoGroup(atoCode) + '\n'; },
    atoCopy: function () { try { navigator.clipboard.writeText(atoCode).then(function () { msg('Kopiert.', 'success'); }, function () { msg('Kopieren nicht möglich. Bitte markiere den Code und kopiere ihn von Hand.', 'warning'); }); } catch (e) { msg('Kopieren nicht möglich. Bitte markiere den Code und kopiere ihn von Hand.', 'warning'); } },
    atoSave: function () {
      try { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([RSAUTH.atoText()], { type: 'text/plain' })); a.download = 'raetslio-notfall-code.txt'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000); } catch (e) { msg('Speichern nicht möglich.', 'warning'); }
    },
    atoDone: function () { atoCode = ''; msg(''); atoPaint(); }
  });
  /* ---------- Zwei-Faktor-Anmeldung: Authenticator-App (TOTP) mit Wiederherstellungscodes, Code per E-Mail ---------- */
  /* Den E-Mail-Code prüft die Edge Function "twofa" (supabase/twofa.sql). Der Server hebt die Sitzung erst danach auf aal2,
     deshalb gelten dieselben Sperren wie bei der Authenticator-App (Datenbank, Supabase, Funktionen). */
  /* Supabase-MFA (Authentication > MFA > TOTP muss aktiv sein). Wiederherstellungscodes: Edge Function "mfa-recovery" + supabase/mfa.sql.
     Wer einen Zweitfaktor hat, muss ihn nach JEDER Anmeldeart (Passwort, Code per E-Mail, Google, GitHub, Passkey) bestätigen (Sitzungsstufe aal2). */
  var mfaDone = false, mfaSess = null, mfaEnr = null, mfaCodes = null, mfaAskFor = '', mfaPw = '', mfaMail = false, mfaHasPw = null, mfaCapT = '';
  var FNP = location.pathname.indexOf('/beta/') === 0 ? 'beta-' : '', TF_NAME = 'rs-server-2fa'; /* in der Beta laufen die geteilten Funktionen als Kopie */
  var mfaM = null, mfaCur = '', mfaPrev = '', mfaSent = false;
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
    dbg('Stufe ' + (d && d.currentLevel) + ' -> ' + (d && d.nextLevel) + (a && a.error ? ' Fehler=' + a.error.message : ''));
    var lvl2 = !!d && d.currentLevel === 'aal2', need = !!d && d.nextLevel === 'aal2' && !lvl2;
    var legacy = !lvl2 && !need && md.otp_required === true; /* Altbestand: früherer E-Mail-Code wird beim ersten Aufruf übernommen */
    if (need || legacy) {
      var st = await tfCall('state'), own = null;
      dbg('twofa state ok=' + st.ok + ' needs=' + st.needs + ' passed=' + st.passed + ' totp=' + st.totp + ' email=' + st.email + (st.error ? ' Fehler=' + st.error : ''));
      if (!st.ok) { var f0 = await mfaFactors(); if (f0.ver) st = { ok: true, needs: true, totp: true, email: false, to: '' }; } /* Rückfall: nur Authenticator */
      if (!st.ok) { await mfaFailClosed(st.error || 'Die Zwei-Faktor-Prüfung ist gerade nicht erreichbar.'); return; }
      if (st.tokens) { var s2 = await tfApply(st.tokens); if (s2) session = s2; }
      if (st.needs && !st.passed) {
        mfaM = { totp: !!st.totp, email: !!st.email, to: st.to || '' }; mfaSent = false; mfaPrev = '';
        dbg('2FA-Abfrage wird gezeigt'); user = null; mfaSess = session; mfaDone = false; view = 'mfa';
        if (!ON_LOGIN) { toLogin(); return; }
        var m = $('acct-modal'); if (m) m.setAttribute('data-open', 'true');
        RSAUTH.mfaGo(mfaM.totp ? 'totp' : 'email'); return;
      }
    }
    dbg('weiter ohne 2FA-Abfrage'); mfaDone = true; loggedIn(session);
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
      var tx = { start: 'Zum Aktivieren der Authenticator-App', codes: 'Zum Erneuern der Wiederherstellungscodes', off: 'Zum Ausschalten der Authenticator-App', email_on: 'Zum Aktivieren des Codes per E-Mail', email_off: 'Zum Ausschalten des Codes per E-Mail' }[mfaAskFor];
      var nopw = mfaHasPw === false && !mfaMail;
      box.innerHTML = head + '<p class="muted-note">' + tx + ' ' + (mfaMail ? 'bitte den Code aus der E-Mail eingeben.</p>' + field('acct-mfa-pw', 'Code aus der E-Mail', 'text', 'one-time-code') : nopw ? 'senden wir dir einen Code per E-Mail. Bitte bestätige kurz das Captcha.</p>' + (capOn() ? '<div id="acct-mfa-cap" style="display:flex;justify-content:center;min-height:65px;margin:4px 0"></div>' : '') : 'bitte dein Passwort eingeben.</p>' + field('acct-mfa-pw', 'Passwort', 'password', 'current-password') + (capOn() ? '<div id="acct-mfa-cap" style="display:flex;justify-content:center;min-height:65px;margin:4px 0"></div>' : '')) +
        (nopw ? '' : '<button type="button" class="btn btn-primary btn-sm" onclick="RSAUTH.mfaPwGo()">Weiter</button> ') + '<button type="button" class="btn btn-sm" onclick="RSAUTH.mfaPwCancel()">Abbrechen</button></div>';
      mfaCapDraw(); var pi = $('acct-mfa-pw'); if (pi) { pi.focus(); pi.addEventListener('keydown', function (e) { if (e.key === 'Enter') RSAUTH.mfaPwGo(); }); }
      return;
    }
    if (mfaEnr) { box.innerHTML = head + mfaEnrollHtml() + '</div>'; var i = $('acct-mfa-new'); if (i) i.setAttribute('inputmode', 'numeric'); return; }
    var f = await mfaFactors(), tf = await tfCall('state'); box = $('acct-mfabox'); if (!box || mfaEnr || mfaCodes) return;
    if (tf.ok && tf.tokens) await tfApply(tf.tokens);
    var tok = !!tf.ok, em = tok && !!tf.email, left = null;
    if (f.ver) { var st = await mfaCall('status'); left = st && st.ok ? st.remaining : null; box = $('acct-mfabox'); if (!box || mfaEnr || mfaCodes) return; }
    function row(title, text, btns) { return '<div style="margin:12px 0 0;padding-top:10px;border-top:1px solid rgba(128,128,128,.25)"><b>' + title + '</b><p class="muted-note" style="margin:4px 0 8px">' + text + '</p>' + btns + '</div>'; }
    function bt(t, a) { return '<button type="button" class="btn btn-sm" onclick="RSAUTH.mfaAsk(\'' + a + '\')">' + t + '</button> '; }
    var h = head + '<p class="muted-note">Schützt dein Konto auch dann, wenn jemand dein Passwort kennt. Du brauchst nur eine der aktiven Möglichkeiten. Empfohlen.</p>';
    h += row('Authenticator-App', f.ver ? 'Aktiv.' + (left === null ? '' : ' Noch <b>' + left + '</b> Wiederherstellungscode' + (left === 1 ? '' : 's') + (left < 3 ? ' – erzeuge bald neue.' : '.')) : 'Nicht eingerichtet. Ein 6-stelliger Code aus einer App (z. B. Google Authenticator).', f.ver ? bt('Neue Wiederherstellungscodes', 'codes') + bt('Ausschalten', 'off') : bt('Einrichten', 'start'));
    h += row('Code per E-Mail', !tok ? 'Gerade nicht verfügbar.' : em ? 'Aktiv. Du bekommst bei der Anmeldung einen Code an deine E-Mail-Adresse.' : 'Nicht aktiv. Bei der Anmeldung schicken wir dir einen Code per E-Mail.', !tok ? '' : em ? bt('Ausschalten', 'email_off') : bt('Aktivieren', 'email_on'));
    box.innerHTML = h + '</div>';
  }
  function mfaOpts() {
    var all = [['totp', 'Code aus der Authenticator-App eingeben'], ['email', 'Code per E-Mail erhalten']];
    return all.filter(function (o) { return mfaM && mfaM[o[0]] && o[0] !== mfaPrev; });
  }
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
    var s = await tfApply(tokens);
    if (!s) { msg('Die Sitzung konnte nicht übernommen werden. Bitte melde dich neu an.', 'error'); return; }
    mfaDone = true; mfaSess = null; view = 'login'; loggedIn(s); msg('Angemeldet.', 'success'); sync();
  }
  Object.assign(RSAUTH, {
    mfaGo: function (m) {
      mfaCur = m; mfaSent = false; msg(''); render();
      if (m === 'totp') msg('Jetzt noch den 6-stelligen Code aus deiner Authenticator-App eingeben.', 'info');
      else msg('');
    },
    mfaMore: function () { mfaPrev = mfaCur; mfaCur = 'more'; msg(''); render(); },
    mfaBackOpt: function () { mfaCur = mfaPrev || 'totp'; mfaPrev = ''; msg(''); render(); },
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
    mfaAbort: async function () { mfaSess = null; mfaDone = false; try { await sb.auth.signOut({ scope: 'local' }); } catch (x) {} view = 'login'; render(); msg(''); },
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
      if (what === 'email_on' || what === 'email_off') {
        var r = await tfCall('set', Object.assign({ method: 'email', on: what === 'email_on' }, cred));
        if (!r.ok) { msg(r.error || 'Fehlgeschlagen.', 'error'); return; }
        if (r.tokens) await tfApply(r.tokens);
        mfaAskFor = ''; mfaMail = false; msg('Code per E-Mail ' + (what === 'email_on' ? 'ist aktiv.' : 'ist ausgeschaltet.'), 'success'); mfaLoad(); return;
      }
      if (what === 'start') {
        var v = await mfaCall('verify', cred); if (!v.ok) { msg(v.error || 'Prüfung fehlgeschlagen.', 'error'); return; }
        mfaPw = v.proof; mfaAskFor = ''; RSAUTH.mfaStart(); return;
      }
      if (what === 'codes') {
        if (!(await rsConfirm('Die alten Codes werden ungültig.', { title: 'Neue Codes erzeugen?', ok: 'Erzeugen' }))) return;
        var k = await mfaCall('create', cred); if (!k.ok) { msg(k.error || 'Fehlgeschlagen.', 'error'); return; }
        mfaAskFor = ''; mfaCodes = k.codes; msg(''); mfaLoad(); return;
      }
      if (what === 'off') {
        if (!(await rsConfirm('Danach brauchst du die App nicht mehr zum Anmelden.', { title: 'Authenticator-App ausschalten?', ok: 'Ausschalten', danger: true }))) return;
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

  /* ---------- Anmeldung mit QR-Code (Funktion "twofa", supabase/qr_login.sql) ---------- */
  var qrSt = null, qrCur = null, qrTimer = 0, qrBusy = false, qrCam = null;
  var QR_ICON = '<svg class="icon-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2"/></svg>';
  function qrScript(src, name) {
    if (window[name]) return Promise.resolve();
    return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { s.remove(); no(new Error(name)); }; document.head.appendChild(s); });
  }
  async function qrLoad() {
    if (!user) return;
    if (acctTab !== '') qrDrop();
    if (!qrSt || qrSt.uid !== user.id) {
      var id = user.id, r = await tfCall('qrstate'); if (!user || user.id !== id) return;
      if (r.ok) qrSt = { uid: id, on: !!r.on, has2fa: !!r.has2fa }; else qrSt = null;
    }
    qrDraw();
  }
  function qrDraw() {
    var m = $('acct-qrm');
    if (m) m.innerHTML = '<span style="display:inline-flex;align-items:center;gap:8px;font-weight:600">' + QR_ICON + 'QR-Code</span><p class="muted-note">' +
      (!qrSt ? 'Gerade nicht verfügbar.' : qrSt.on ? 'Aktiv. Oben in den Einstellungen kannst du einen QR-Code erzeugen und mit einem anderen Gerät scannen.' : 'Melde ein anderes Gerät an, indem du dort einen QR-Code von diesem Gerät scannst.') + '</p>' +
      (qrSt ? '<button type="button" class="btn btn-sm" onclick="RSAUTH.qrToggle(' + !qrSt.on + ')">' + (qrSt.on ? 'Deaktivieren' : 'Aktivieren') + '</button>' : '');
    var box = $('acct-qr'); if (!box) return;
    var show = !!(user && qrSt && qrSt.on && acctTab === '');
    box.hidden = !show;
    if (!show) { box.innerHTML = ''; return; }
    if (qrCur && box.querySelector('img')) return; /* laufenden Code nicht neu zeichnen */
    box.innerHTML = '<div class="panel-subblock" style="text-align:center"><span class="label">Anderes Gerät anmelden</span>' +
      '<button type="button" class="btn btn-primary" onclick="RSAUTH.qrNew()">QR-Code erzeugen</button></div>';
  }
  function qrDrop() {
    clearInterval(qrTimer); qrTimer = 0;
    var c = qrCur; qrCur = null; if (!c) return;
    qrDraw(); /* „Erzeugen“-Knopf wiederherstellen */
    tfCall('qrcancel', { id: c.id });
  }
  function qrEnd(text, kind) { clearInterval(qrTimer); qrTimer = 0; qrCur = null; qrDraw(); msg(text, kind); }
  function qrLeft() { var s = Math.max(0, Math.ceil((qrCur.until - Date.now()) / 1000)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function qrTick() {
    var box = $('acct-qr'), c = qrCur; if (!c) return;
    if (!box || !box.offsetParent || acctTab !== '') { qrDrop(); return; } /* Einstellungen verlassen: Code verfällt */
    var t = $('acct-qr-time'); if (t) t.textContent = qrLeft();
    if (Date.now() >= c.until) { qrEnd('Der QR-Code ist abgelaufen. Erzeuge einen neuen.', 'info'); return; }
    if (++c.n % 2 || c.asking) return;
    c.asking = true;
    tfCall('qrstatus', { id: c.id }).then(function (r) {
      c.asking = false; if (qrCur !== c || !r.ok) return;
      if (r.status === 'used') qrEnd('Der QR-Code wurde gescannt. Das andere Gerät wird angemeldet.', 'success');
      else if (r.status !== 'pending') qrEnd('Dieser QR-Code ist nicht mehr gültig.', 'info');
    });
  }
  function qrStopCam() {
    var c = qrCam; qrCam = null; if (!c) return;
    cancelAnimationFrame(c.raf); if (c.stream) c.stream.getTracks().forEach(function (t) { t.stop(); }); c.el.remove();
  }
  async function qrRedeem(code) {
    msg('Anmeldung läuft …', 'info');
    var r = await tfCall('qrlogin', { code: code });
    if (!r.ok || !r.tokens) { msg(r.error || 'Die Anmeldung ist fehlgeschlagen.', 'error'); return; }
    try { localStorage.removeItem('rs_pw_email'); sessionStorage.removeItem('rs_no_autopk'); } catch (e) {}
    markFresh();
    var s = await tfApply(r.tokens);
    if (!s) { msg('Die Anmeldung ist fehlgeschlagen. Bitte versuche es mit einem neuen QR-Code.', 'error'); return; }
    loggedIn(s); msg('Angemeldet.', 'success'); sync();
  }
  window.addEventListener('pagehide', function () { qrDrop(); qrStopCam(); });
  Object.assign(window.RSAUTH, {
    qrToggle: async function (on) {
      if (qrBusy) return; qrBusy = true;
      try {
        if (on && qrSt && qrSt.has2fa && !(await rsConfirm('Das bringt Sicherheitsrisiken mit sich: Bei der Anmeldung per QR-Code wird deine Zwei-Faktor-Anmeldung nicht abgefragt. Wer deinen QR-Code scannt, ist sofort in deinem Konto. Zeige ihn niemandem.', { title: 'Sicherheitshinweis', ok: 'Trotzdem aktivieren', danger: true }))) return;
        if (on && !(await reauth('Zum Aktivieren der Anmeldung mit QR-Code brauchen wir noch einmal deine Bestätigung.'))) return;
        var r = await tfCall('qrset', { on: on });
        if (!r.ok) { if (on) reauthAt = 0; msg(r.error || 'Fehlgeschlagen.', 'error'); return; }
        if (r.tokens) await tfApply(r.tokens);
        if (!on) qrDrop();
        if (qrSt) qrSt.on = !!r.on;
        qrDraw(); msg(on ? 'Anmeldung mit QR-Code ist aktiviert.' : 'Anmeldung mit QR-Code ist ausgeschaltet.', 'success');
      } finally { qrBusy = false; }
    },
    qrNew: async function () {
      if (qrBusy) return; qrBusy = true;
      try {
        qrDrop(); msg('QR-Code wird erzeugt …', 'info');
        try { await qrScript('/beta/js/vendor/qrcode.js', 'qrcode'); } catch (e) { msg('Der QR-Code konnte nicht geladen werden. Prüfe deine Verbindung.', 'error'); return; }
        var r = await tfCall('qrcreate'); if (!r.ok) { msg(r.error || 'Fehlgeschlagen.', 'error'); return; }
        if (r.tokens) await tfApply(r.tokens);
        var box = $('acct-qr'); if (!box || !box.offsetParent || acctTab !== '') { tfCall('qrcancel', { id: r.id }); return; }
        var q = window.qrcode(0, 'M'); q.addData('RSQR1:' + r.code); q.make();
        qrCur = { id: r.id, until: Date.now() + r.ttl * 1000, n: 0 };
        box.innerHTML = '<div class="panel-subblock" style="text-align:center"><span class="label">Anderes Gerät anmelden</span>' +
          '<img src="' + q.createDataURL(6, 16) + '" alt="Einmaliger Anmelde-QR-Code" style="display:block;width:100%;max-width:240px;height:auto;margin:8px auto;border-radius:8px;image-rendering:pixelated">' +
          '<p class="muted-note">Tippe auf dem anderen Gerät auf der Anmeldeseite auf „Mit QR-Code anmelden“ und scanne diesen Code. Gültig noch <b id="acct-qr-time">' + qrLeft() + '</b></p>' +
          '<button type="button" class="btn btn-sm" onclick="RSAUTH.qrNew()">Neu erzeugen</button></div>';
        msg(''); clearInterval(qrTimer); qrTimer = setInterval(qrTick, 1000);
      } finally { qrBusy = false; }
    },
    qrScan: function () {
      if (qrCam) return;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg('Dieses Gerät oder dieser Browser erlaubt keinen Kamerazugriff.', 'warning'); return; }
      autoPkDone = true; /* keine Passkey-Abfrage während des Scannens */
      var el = document.createElement('div'); el.id = 'rs-qrcam'; el.className = 'modal-backdrop rs-confirm'; el.setAttribute('data-open', 'true'); el.setAttribute('data-rs-confirm', '1'); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.style.zIndex = '1100';
      el.innerHTML = '<div class="modal-card"><h2 class="section-title">Mit QR-Code anmelden</h2><p>Öffne auf deinem angemeldeten Gerät die Einstellungen und tippe oben auf „QR-Code erzeugen“. Aktiviere dann hier die Kamera und halte den Code ins Bild.</p>' +
        '<div class="ls-cam" style="aspect-ratio:1;max-width:min(100%,45vh);flex:none" hidden><video muted playsinline></video></div>' +
        '<div class="rs-confirm-actions"><button type="button" class="btn" data-a="no">Abbrechen</button><button type="button" class="btn btn-primary" data-a="go">Kamera aktivieren</button></div></div>';
      document.body.appendChild(el);
      var cam = qrCam = { el: el, raf: 0, stream: null }, v = el.querySelector('video'), box = el.querySelector('.ls-cam'), go = el.querySelector('[data-a="go"]'), cv = document.createElement('canvas'), last = 0;
      el.querySelector('[data-a="no"]').onclick = qrStopCam;
      go.onclick = function () {
        go.disabled = true; go.textContent = 'Kamera wird gestartet …';
        Promise.all([qrScript('/beta/js/vendor/jsQR.js', 'jsQR'), navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false }).then(function (s) {
          if (qrCam !== cam) s.getTracks().forEach(function (t) { t.stop(); }); else cam.stream = s;
        })]).then(function () {
          if (qrCam !== cam) return; box.hidden = false; go.style.display = 'none'; v.muted = true; v.srcObject = cam.stream;
          return v.play().then(function () { cam.raf = requestAnimationFrame(loop); });
        }).catch(function (e) {
          if (qrCam !== cam) return;
          if (cam.stream) { cam.stream.getTracks().forEach(function (t) { t.stop(); }); cam.stream = null; }
          box.hidden = true; go.style.display = ''; go.disabled = false; go.textContent = 'Kamera aktivieren';
          msg(e && e.name === 'NotAllowedError' ? 'Der Kamerazugriff wurde nicht erlaubt. Erlaube ihn in den Browser-Einstellungen.' : 'Die Kamera konnte nicht gestartet werden.', 'warning');
        });
      };
      function loop(now) {
        if (qrCam !== cam) return;
        if (now - last > 120 && v.readyState >= 2 && v.videoWidth) {
          last = now;
          var sc = Math.min(1, 720 / v.videoWidth), w = Math.round(v.videoWidth * sc), h = Math.round(v.videoHeight * sc);
          cv.width = w; cv.height = h; var cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(v, 0, 0, w, h);
          var q = window.jsQR(cx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
          if (q && q.data) {
            var m = /^RSQR1:([0-9a-f]{64})$/.exec(q.data);
            if (m) { qrStopCam(); qrRedeem(m[1]); return; }
            msg('Das ist kein Rätslio-Anmeldecode.', 'warning');
          }
        }
        cam.raf = requestAnimationFrame(loop);
      }
    }
  });
  /* ---------- Start ---------- */
  /* Anmeldeseite auf einem Gerät mit eingerichtetem Passkey: die Passkey-Abfrage (Face ID / Fingerabdruck) öffnet sich sofort.
     Nicht nach „Abmelden“, wartet auf das Captcha, nur einmal je Seitenaufruf; bei Abbruch bleibt die normale Anmeldung. */
  var autoPkDone = false;
  function autoPasskey() {
    if (!ON_LOGIN || autoPkDone || user) return;
    try { if (localStorage.getItem('rs_pk_dev') !== '1' || sessionStorage.getItem('rs_no_autopk')) return; } catch (e) { return; }
    var tries = 0;
    (function wait() {
      if (autoPkDone || user) return;
      if (pkOk() && (!capOn() || capToken)) { /* Captcha löst sich meist von selbst in ein bis zwei Sekunden */
        var em = $('acct-email'), pw = $('acct-pw');
        if (view !== 'login' || otpGate || (em && em.value) || (pw && pw.value)) return;
        autoPkDone = true; RSAUTH.passkeyLogin(true); return;
      }
      if (++tries < 50) setTimeout(wait, 150);
    })();
  }
  if (ON_LOGIN) { /* Anmeldeseite: Darstellung immer „Gerät“, gespeicherte Wahl bleibt unberührt */
    try { var sv = localStorage.getItem('rs_theme'); if (typeof applyTheme === 'function') applyTheme('system'); if (sv === null) localStorage.removeItem('rs_theme'); else lsSetRaw.call(localStorage, 'rs_theme', sv); } catch (e) {}
  }
  if (ON_LOGIN) nextUrl(); /* Ziel merken, falls die Anmeldung über Google/GitHub die Seite verlässt */
  renderBtn(); lockModal(); pkDetect();
  try { if (/[#?&]type=email_change\b/.test(location.hash + location.search)) localStorage.setItem('rs_mail_notice', '1'); } catch (e) {} /* Link aus der Bestätigungs-E-Mail */
  if (configured && window.supabase) {
    try {
      sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, experimental: { passkey: true } } });
      /* eigenes Abmelden merken, damit dafür kein „Du wurdest abgemeldet“ erscheint */
      var selfOut = false, libSignOut = sb.auth.signOut.bind(sb.auth);
      sb.auth.signOut = function (o) { selfOut = true; return libSignOut(o).finally(function () { setTimeout(function () { selfOut = false; }, 0); }); };
      sb.auth.onAuthStateChange(function (ev, session) {
        dbg('Ereignis ' + ev + ' Sitzung=' + !!session);
        if (ev === 'SIGNED_IN' && otpGate) return; /* Passwort-Anmeldung läuft: erst nach Code-Prüfung entscheiden */
        if (ev === 'PASSWORD_RECOVERY') { try { if (!pwKind()) sessionStorage.setItem('rs_welcome', 'recovery'); } catch (e) {} if (!inviteShown) showPw(session); }
        else if (ev === 'SIGNED_OUT') { if (user && !selfOut) signedOut(); else loggedIn(null); }
        else if (ev === 'USER_UPDATED' && session && user) { user = session.user; setTimeout(mailDonePopup, 300); }
        else if (ev === 'SIGNED_IN' && needWelcome() && !inviteShown && session) { showPw(session); }
        else if (ev === 'SIGNED_IN' && enforcePw(session)) { }
        else if (ev === 'SIGNED_IN' && !user) { loggedIn(session); setTimeout(sync, 0); }
      });
      sb.auth.getSession().then(function (r) {
        dbg('getSession Sitzung=' + !!(r.data && r.data.session) + (r.error ? ' Fehler=' + r.error.message : ''));
        var out = false; try { out = sessionStorage.getItem('rs_logout') === '1'; if (!(r.data && r.data.session)) sessionStorage.removeItem('rs_logout'); } catch (e) {}
        if (out && r.data && r.data.session) { /* /logout: nur dieses Gerät abmelden */
          loggedIn(r.data.session);
          setTimeout(function () {
            try { sessionStorage.removeItem('rs_logout'); } catch (e) {}
            RSAUTH.logout(true).finally(function () { location.replace('/beta/login/'); });
          }, 400);
        }
        else if (r.data && r.data.session && enforcePw(r.data.session)) { }
        else if (r.data && r.data.session && needWelcome() && !inviteShown) { showPw(r.data.session); }
        else if (r.data && r.data.session) { loggedIn(r.data.session); setTimeout(sync, 400); }
        else { loggedIn(null); showNoPw(); showGone(); showOut(); if (LINKERR && ON_LOGIN) { view = 'login'; render(); msg('Dieser Link ist abgelaufen oder wurde schon benutzt (manche E-Mail-Programme öffnen Links vorab). Bitte lass dir eine neue Einladung senden oder wähle „Passwort vergessen?“.', 'warning'); } else autoPasskey(); }
      });
    } catch (e) { sb = null; }
  }
  /* Dienst nicht verfügbar: mit gespeicherter Anmeldung offline weiterspielen, sonst zur Anmeldeseite */
  if (!sb) {
    var hasTok = false; try { hasTok = !!localStorage.getItem('sb-dnhjzlnbuqmyqgjxxygx-auth-token'); } catch (e) {}
    if (hasTok && !ON_LOGIN) reveal(); else if (!ON_LOGIN) toLogin(); else { lockModal(); render(); }
  }
  /* Von Hand geänderter #Bereich in den Einstellungen */
  window.addEventListener('hashchange', function () {
    if (!user || view !== 'login' || !onSettingsPath()) return;
    var k = hashTab(); if (k !== acctTab) RSAUTH.tab(k);
  });
  /* Kontobereich: Layout beim Wechsel zwischen Handy- und PC-Breite neu aufbauen */
  (function () { try { var mq = window.matchMedia('(min-width: 99999px)'), f = function () { if (user && document.body.classList.contains('rs-konto') && view === 'login') render(); }; if (mq.addEventListener) mq.addEventListener('change', f); else if (mq.addListener) mq.addListener(f); } catch (e) {} })();
})();
/* Maskottchen antippen: Login-Maskottchen hüpft 1x, die oberen Maskottchen hüpfen 1x (pro Tippen) */
(function () {
  function jg(svg) { var s = svg.querySelector('.rsm-sway'); if (!s) return null; if (s.parentNode.classList && s.parentNode.classList.contains('rsm-jg')) return s.parentNode; var w = document.createElementNS('http://www.w3.org/2000/svg', 'g'); w.setAttribute('class', 'rsm-jg'); s.parentNode.insertBefore(w, s); w.appendChild(s); return w; }
  window.rsmJg = jg;
  function restart(el, cls) { el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls); }
  document.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var card = t.closest('.rs-mascot-card');
    if (card) {
      var g = card.querySelector('.rsm-hi-g'); if (!g) return;
      restart(g, 'rsm-hi-once'); restart(card, 'rsm-card-hop');
      g.addEventListener('animationend', function f() { g.classList.remove('rsm-hi-once'); card.classList.remove('rsm-card-hop'); g.removeEventListener('animationend', f); });
      return;
    }
    var top = t.closest('.rs-mascot-top'); if (!top) return;
    var svg = top.querySelector('svg'); if (!svg) return;
    var w = jg(svg); if (!w) return;
    restart(w, 'rsm-hopg'); svg.classList.remove('rsm-sd-hop'); void svg.getBoundingClientRect(); svg.classList.add('rsm-sd-hop');
    w.addEventListener('animationend', function f() { w.classList.remove('rsm-hopg'); svg.classList.remove('rsm-sd-hop'); w.removeEventListener('animationend', f); });
  });
})();

/* Rätsel gelöst: das obere Maskottchen freut sich (hüpft sanft, Konfetti fällt, Mund offen). Erkennt grüne Erfolgsmeldungen mit „gelöst“ usw., aber nur kurz nach einer Eingabe des Nutzers (nicht beim Laden). */
(function () {
  var lastIn = 0, busy = false, RE = /gelöst|Glückwunsch|Geschafft|erfolgreich gefunden|Ziel erreicht/i;
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (n) { document.addEventListener(n, function () { lastIn = Date.now(); }, true); });
  function celebrate() {
    if (busy || window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var tops = document.querySelectorAll('.rs-mascot-top'); if (!tops.length) return;
    busy = true; var undo = [];
    tops.forEach(function (top) {
      var svg = top.querySelector('svg'); if (!svg || !top.offsetParent) return;
      var mouth = svg.querySelector('.rsm-mouth'), eyes = svg.querySelectorAll('.rsm-eye');
      var d = mouth && mouth.getAttribute('d');
      if (mouth) { mouth.setAttribute('d', 'M56 138Q70 156 84 138Z'); mouth.style.fill = '#27404f'; }
      eyes.forEach(function (e) { e.style.animation = 'none'; e.style.transform = 'translateY(-3px)'; });
      var conf = document.createElement('div'); conf.className = 'rsm-conf'; var C = ['#fff', '#d9946e', '#fff', '#d9946e', '#fff', '#d9946e', '#fff'];
      for (var i = 0; i < 48; i++) { var p = document.createElement('i'); p.style.left = (2 + ((i * 37) % 96)) + '%'; p.style.background = C[i % 7]; p.style.animationDelay = ((i % 7) * 0.17) + 's'; p.style.animationDuration = (1.1 + (i % 5) * 0.15) + 's'; if (i % 3 === 0) { p.style.width = '5px'; p.style.height = '8px'; } conf.appendChild(p); }
      top.appendChild(conf); var w = window.rsmJg(svg); if (w) w.classList.add('rsm-cele'); svg.classList.add('rsm-sd-cele');
      undo.push(function () { if (w) w.classList.remove('rsm-cele'); svg.classList.remove('rsm-sd-cele'); conf.remove(); if (mouth) { mouth.setAttribute('d', d); mouth.style.fill = ''; } eyes.forEach(function (e) { e.style.animation = ''; e.style.transform = ''; }); });
    });
    setTimeout(function () { undo.forEach(function (u) { u(); }); busy = false; }, 4800);
  }
  /* Für common.js: Lösungs-Meldungen nicht als Hinweis oben zeigen, sondern unter dem Maskottchen lassen */
  window.rsIsSolvedMsg = function (el) { return el.classList.contains('success') && RE.test(el.textContent || '') && Date.now() - lastIn < 4000 && !!vis() && shown(el); };
  /* Nur Meldungen der gerade sichtbaren Rätselseite zählen (nicht die ausgeblendeter Rätselarten) */
  function shown(el) { return !!(el && el.offsetParent !== null && !el.classList.contains('rs-toast')); }
  function vis() { var a = document.querySelectorAll('.rs-mascot-top'); for (var i = 0; i < a.length; i++) if (a[i].offsetParent) return a[i]; return null; }
  function moveMsg(b) {
    var top = vis(); if (!top || b._rsMark) return;
    var m = document.createComment('rsm'); b.parentNode.insertBefore(m, b); b._rsMark = m;
    top.parentNode.insertBefore(b, top.nextSibling);
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); top.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
  }
  function unmoveMsg(b) { var m = b._rsMark; if (!m) return; b._rsMark = null; if (m.parentNode) { m.parentNode.insertBefore(b, m); m.remove(); } }
  function scan(el) {
    var b = el && el.closest && el.closest('.feedback-banner'); if (!b) return;
    var ok = b.classList.contains('success') && !b.classList.contains('hidden') && RE.test(b.textContent || '');
    if (!ok) { b._rsSolved = false; unmoveMsg(b); return; }
    if (!shown(b)) { /* alte Meldung einer ausgeblendeten Rätselart: nicht feiern, nicht verschieben, still ausblenden */
      if (!b.classList.contains('rs-toast') && !b._rsMark) b.classList.add('hidden'); return; }
    var now = Date.now(), fresh = now - lastIn < 4000;
    if (b._rsSolved && !(fresh && now - (b._rsAt || 0) > 1500)) return; /* gleiche Meldung erneut nach neuer Eingabe: nochmal feiern */
    b._rsSolved = true; b._rsAt = now;
    if (fresh) { celebrate(); /* Ausnahme: Lösungs-Meldung sitzt unter dem feiernden Maskottchen (Seite scrollt hoch) und verschwindet nach 10 s */
      moveMsg(b); clearTimeout(b._rsH); b._rsH = setTimeout(function () { b.classList.add('hidden'); unmoveMsg(b); }, 10000); }
  }
  new MutationObserver(function (ms) { ms.forEach(function (m) { scan(m.target.nodeType === 3 ? m.target.parentNode : m.target); }); })
    .observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
})();
