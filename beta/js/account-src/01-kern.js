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

  /* GitHub-Anmeldung: standardmäßig ausgeblendet, Schalter auf /answer (Tabelle login_flags). Alles mit Klasse rs-gh. */
  (function () {
    var st = document.createElement('style'); st.textContent = 'html:not(.rs-gh-on) .rs-gh{display:none!important}'; document.head.appendChild(st);
    function set(on) { document.documentElement.classList.toggle('rs-gh-on', on); }
    try { set(localStorage.getItem('rs_gh') === '1'); } catch (e) {}
    fetch(SUPABASE_URL + '/rest/v1/login_flags?name=eq.github&select=aktiv', { headers: { apikey: SUPABASE_ANON_KEY }, cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        if (!d) return;
        var on = !!(d[0] && d[0].aktiv); set(on);
        try { localStorage.setItem('rs_gh', on ? '1' : '0'); } catch (e) {}
      }).catch(function () {});
  })();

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
    /* ?k= (Konto-Nummer) aus dem alten Ziel entfernen: Es gilt das Konto, das sich gerade angemeldet hat */
    return n.replace(/([?&])k=\d+(&|(?=#)|$)/, '$1$2').replace(/[?&](?=#|$)/, '');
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

