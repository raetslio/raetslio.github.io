/* Mehrere angemeldete Konten auf einem Gerät. Muss als erstes Skript im Kopf laufen:
   Jedes Konto bekommt einen eigenen Bereich im Gerätespeicher („slot“), jeder Tab wählt seinen (?k=0, ?k=1 …).
   Der erste Bereich ('') nutzt die bisherigen Schlüssel, dort ändert sich nichts. */
'use strict';
(function () {
  var HIST = 'rs_sync_hash', REG = 'rs_slots', TOKEN = 'sb-dnhjzlnbuqmyqgjxxygx-auth-token', WEEK = 7 * 864e5;
  var real, ss, SP = Storage.prototype, rawGet = SP.getItem, rawSet = SP.setItem, rawDel = SP.removeItem, rawKey = SP.key;
  try { real = window.localStorage; ss = window.sessionStorage; rawGet.call(real, REG); } catch (e) { return; }

  function load() { try { var a = JSON.parse(rawGet.call(real, REG) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function save(a) { try { rawSet.call(real, REG, JSON.stringify(a)); } catch (e) {} }
  function list() { return load().filter(function (x) { return !x.gone && !x.hidden; }); }
  function find(a, s) { return a.filter(function (x) { return x.s === s; })[0]; }
  function raw(slot, k) { return slot ? 'u:' + slot + ':' + k : k; }
  function idx(s) { return list().map(function (x) { return x.s; }).indexOf(s); }
  function onPage(n) { return new RegExp('\\/' + n + '\\/?(index\\.html)?$').test(location.pathname); }
  function latest() { var l = list().sort(function (a, b) { return (!!(a.out || a.lock) - !!(b.out || b.lock)) || (b.last - a.last); }); return l[0] ? l[0].s : ''; }

  /* 1) Bereich dieses Tabs bestimmen */
  var urlK = new URLSearchParams(location.search).get('k'), cur = ss.getItem('rs_slot');
  if (urlK !== null && urlK !== ss.getItem('rs_k') && list()[+urlK]) cur = list()[+urlK].s;
  else if (cur === null) cur = latest();
  if (!onPage('login')) {
    var known = find(load(), cur);
    /* ein gerade angemeldetes, noch nicht eingetragenes Konto behalten (auch Rückkehr von Google) */
    var fresh = rawGet.call(real, raw(cur, TOKEN)) || /access_token=|[?&]code=/.test(location.search + location.hash);
    if (load().length && (known ? known.gone || known.hidden || (known.lock && !fresh) : !fresh)) cur = latest();
    ss.removeItem('rs_adding'); ss.removeItem('rs_relogin');
  }
  ss.setItem('rs_slot', cur);

  /* 2) 7 Tage nicht benutzt: abmelden (das offene Konto nie). 3) Offenes Konto als benutzt merken */
  function touch() {
    var a = load(), me = find(a, cur), changed = false, now = Date.now();
    if (me && !me.out) { me.last = now; changed = true; }
    a.forEach(function (x) { if (x.s !== cur && !x.out && now - x.last > WEEK) { x.out = true; delete x.lock; rawDel.call(real, raw(x.s, TOKEN)); changed = true; } });
    if (changed) save(a);
  }
  touch();
  (function () { /* „gemerkte“ Konten der Willkommen-Seite und die Kontenliste sind dasselbe */
    var a = load(), ka = [], changed = false, more = false;
    try { ka = JSON.parse(rawGet.call(real, 'rs_known_accts') || '[]'); } catch (e) {}
    ka.forEach(function (y, i) { if (y.e && !a.some(function (x) { return x.e === y.e; })) { a.push({ s: 'm' + Date.now().toString(36) + i, e: y.e, n: y.n || '', p: y.p || '', out: true, last: 0 }); changed = true; } });
    a.forEach(function (x) { if (x.e && !x.gone && !x.hidden && !ka.some(function (y) { return y.e === x.e; })) { ka.push({ e: x.e, n: x.n || '', p: x.p || '' }); more = true; } });
    var shown = ka.filter(function (y) { return !a.some(function (x) { return x.e === y.e && (x.gone || x.hidden); }); });
    if (changed) save(a);
    if (more || shown.length !== ka.length) try { rawSet.call(real, 'rs_known_accts', JSON.stringify(shown)); } catch (e) {}
  })();
  (function () { var a = load(), changed = false; a.forEach(function (x) { if (!x.out && !x.lock && x.id && !rawGet.call(real, raw(x.s, TOKEN)) && !/access_token=|[?&]code=/.test(location.search + location.hash)) { x.out = true; changed = true; } }); if (changed) save(a); })();
  setInterval(function () { if (!document.hidden) touch(); }, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) touch(); });

  /* 4) Getrennter Gerätespeicher, sobald es mehr als den ersten Bereich gibt */
  if (cur || load().some(function (x) { return x.s; })) {
    var shared = function (k) { return k === REG || k === 'rs_known_accts' || k.indexOf('rs_beta') === 0; };
    var map = function (k) { k = String(k); return shared(k) ? k : raw(cur, k); };
    var keys = function () {
      var out = [], pre = 'u:' + cur + ':';
      for (var i = 0; i < real.length; i++) { var k = rawKey.call(real, i); if (shared(k)) out.push(k); else if (cur) { if (k.indexOf(pre) === 0) out.push(k.slice(pre.length)); } else if (k.indexOf('u:') !== 0) out.push(k); }
      return out;
    };
    var own = {
      getItem: function (k) { return SP.getItem.call(proxy, k); },
      setItem: function (k, v) { SP.setItem.call(proxy, k, v); },
      removeItem: function (k) { SP.removeItem.call(proxy, k); },
      key: function (i) { var a = keys(); return i < a.length ? a[i] : null; },
      clear: function () { keys().forEach(function (k) { if (!shared(k)) rawDel.call(real, map(k)); }); }
    };
    var proxy = new Proxy({}, {
      get: function (t, p) { if (p === 'length') return keys().length; if (own[p]) return own[p]; if (typeof p !== 'string') return undefined; var v = rawGet.call(real, map(p)); return v === null ? undefined : v; },
      set: function (t, p, v) { own.setItem(p, v); return true; },
      deleteProperty: function (t, p) { own.removeItem(p); return true; },
      has: function (t, p) { return keys().indexOf(p) >= 0; },
      ownKeys: keys,
      getOwnPropertyDescriptor: function (t, p) { return keys().indexOf(p) < 0 ? undefined : { configurable: true, enumerable: true, writable: true, value: rawGet.call(real, map(p)) }; }
    });
    try {
      Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { return proxy; } });
      SP.getItem = function (k) { return this === proxy ? rawGet.call(real, map(k)) : rawGet.call(this, k); };
      SP.setItem = function (k, v) { if (this === proxy) rawSet.call(real, map(k), v); else rawSet.call(this, k, v); };
      SP.removeItem = function (k) { if (this === proxy) rawDel.call(real, map(k)); else rawDel.call(this, k); };
    } catch (e) {}
    /* Anmeldedienst: Tabs verschiedener Konten dürfen sich nichts zurufen */
    if (cur && window.BroadcastChannel) {
      var BC = window.BroadcastChannel;
      window.BroadcastChannel = function (n) { return new BC(String(n).indexOf('sb-') === 0 ? n + ':' + cur : n); };
    }
  }

  /* 5) ?k= im Link, sobald mehrere Konten da sind */
  function withK(url) {
    var u = new URL(url == null ? location.href : url, location.href), i = idx(cur);
    if (u.origin !== location.origin || onPage('login') || onPage('select') || i < 0) return url;
    if (list().length > 1) u.searchParams.set('k', i); else u.searchParams.delete('k');
    ss.setItem('rs_k', String(i));
    return u.pathname + u.search + u.hash;
  }
  ['pushState', 'replaceState'].forEach(function (n) {
    var f = history[n].bind(history);
    history[n] = function (s, t, u) { f(s, t, u == null ? u : withK(u)); };
  });
  function stamp() { if (list().length > 1 || urlK !== null) history.replaceState(history.state, '', location.href); }
  stamp();
  window.addEventListener('storage', function (e) {
    if (e.key !== REG) return;
    var x = find(load(), cur);
    if (x && (x.out || x.lock || x.hidden) && !rawGet.call(real, raw(cur, TOKEN)) && !onPage('login') && !onPage('select')) { location.replace(x.lock || x.hidden ? '/beta/select/' : '/beta/login/'); return; }
    stamp();
  });

  /* 6) Abgemeldet und noch andere Konten da: zur Auswahl statt zur Anmeldeseite */
  if (onPage('login') && !ss.getItem('rs_adding') && !ss.getItem('rs_relogin')) {
    var me = find(load(), cur);
    if (me && me.lock) location.replace('/beta/select/');
  }

  /* ---------- Wechseln, hinzufügen, vergessen ---------- */
  function go(url) { location.href = url; }
  function clearTab() { ['rs_k', 'rs_next', 'rs_konto_back', 'rs_adding', 'rs_relogin', 'rs_welcome', 'rs_logout', 'rs_oauth_go'].forEach(function (k) { ss.removeItem(k); }); }
  /* ---------- Schutz beim Wechseln und PIN ---------- */
  var API = 'https://dnhjzlnbuqmyqgjxxygx.supabase.co/functions/v1/konto-pin', KEY = 'sb_publishable_BrUErzbAbLbrL2LXEPBiuQ_1ijwQtWQ';
  function token() { try { return JSON.parse(rawGet.call(real, raw(cur, TOKEN))).access_token; } catch (e) { return ''; } }
  function api(body) {
    return fetch(API, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + (body.action === 'unlock' ? KEY : token()), 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.status === 404 ? { error: 'Die PIN-Funktion ist auf dem Server noch nicht eingerichtet (konto-pin).' } : r.json().then(function (j) { if (!r.ok && !j.error) j.error = 'Serverfehler ' + r.status + (j.message ? ': ' + j.message : ''); return j; }); }).catch(function () { return { error: 'Keine Verbindung. Bitte versuche es mit Internet erneut.' }; });
  }
  function bytes(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  function text(a) { return btoa(String.fromCharCode.apply(null, new Uint8Array(a))); }
  function aes(secret) { return crypto.subtle.importKey('raw', bytes(secret), 'AES-GCM', false, ['encrypt', 'decrypt']); }
  function update(s, fn) { var a = load(), x = find(a, s); if (x) { fn(x); save(a); } }
  /* das Konto, das dieser Tab verlässt, je nach Einstellung schützen */
  async function leave() {
    var me = find(load(), cur), val = rawGet.call(real, raw(cur, TOKEN));
    if (!me || me.out || !val || !me.prot) return;
    var lock = null;
    if (me.prot === 'pin') {
      var r = await api({ action: 'lock' });
      if (r.secret) {
        var iv = crypto.getRandomValues(new Uint8Array(12));
        val = rawGet.call(real, raw(cur, TOKEN)) || val;
        lock = { id: r.id, iv: text(iv), data: text(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, await aes(r.secret), new TextEncoder().encode(val))) };
      }
    }
    update(cur, function (x) { if (lock) x.lock = lock; else { x.out = true; x.hidden = me.prot === 'hide'; } }); /* Sperren nicht möglich: sicherheitshalber abmelden */
    rawDel.call(real, raw(cur, TOKEN));
  }
  /* 5x falsche PIN: wie ein normales Abmelden (Anmeldeseite, lokale Kontodaten weg, keine neue PIN), dazu die Hinweiskarte */
  async function pinLogout(x) {
    update(x.s, function (y) { delete y.lock; delete y.pinreset; y.out = true; });
    rawDel.call(real, raw(x.s, TOKEN));
    if (x.id) rawDel.call(real, raw(x.s, HIST + '_' + x.id));
    rawDel.call(real, raw(x.s, 'rs_pw_email'));
    if (x.s !== cur) await leave();
    clearTab(); ss.setItem('rs_slot', x.s); ss.setItem('rs_pinfail', x.n || x.e); ss.setItem('rs_no_autopk', '1');
    go('/beta/login/');
  }
  function askPin(x) {
    function relogin() { update(x.s, function (y) { delete y.lock; y.out = true; if (lost.textContent === 'Vergessen?') y.pinreset = true; }); k.end(); select(x.s); }
    var k = keypad('PIN für ' + (x.n || x.e), async function (pin) {
      var r = await api({ action: 'unlock', id: x.lock.id, pin: pin });
      if (!r.secret && r.gone && /Fehlversuche/.test(r.error)) { await pinLogout(x); return; }
      if (!r.secret) { k.say(r.error || 'Fehlgeschlagen.'); if (r.gone) { k.hideGrid(); lost.textContent = 'Neu anmelden'; } return false; }
      try {
        var val = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(x.lock.iv) }, await aes(r.secret), bytes(x.lock.data)));
        rawSet.call(real, raw(x.s, TOKEN), val);
        update(x.s, function (y) { delete y.lock; y.last = Date.now(); });
        k.end(); select(x.s);
      } catch (e) { k.say('Fehlgeschlagen. Bitte melde dich neu an.'); lost.textContent = 'Neu anmelden'; }
    });
    var lost = el('button', 'btn', 'Vergessen?'); lost.type = 'button'; lost.onclick = relogin; k.actions.appendChild(lost);
  }
  function setPin(needOld, done, closed) {
    var old, first, step = needOld ? 0 : 1, titles = ['Alte PIN', 'Neue PIN', 'Neue PIN wiederholen'];
    var k = keypad(titles[step], async function (v) {
      if (step === 0) { old = v; step = 1; }
      else if (step === 1) { first = v; step = 2; }
      else if (v !== first) { step = 1; k.title(titles[1]); k.say('Die PINs waren verschieden. Bitte noch einmal.'); return false; }
      else {
        var r = await api({ action: 'set', pin: v, old: old });
        if (!r.ok) { step = needOld ? 0 : 1; k.title(titles[step]); k.say(r.error || 'Fehlgeschlagen.'); return false; }
        k.end(); if (done) done(); return;
      }
      k.title(titles[step]); k.say('');
    }, closed);
    if (needOld) {
      var lost = el('button', 'btn', 'PIN vergessen?'); lost.type = 'button'; k.actions.appendChild(lost);
      lost.onclick = async function () {
        k.end();
        if (window.RSAUTH && RSAUTH.reauthFor && await RSAUTH.reauthFor('Zum Zurücksetzen deiner PIN brauchen wir dein Passwort oder einen Code per E-Mail.')) setPin(false, done);
      };
    }
  }
  var frame = null, poll = 0;
  function loginCard(x) {
    if (window.parent !== window) return;
    clearTab(); ss.setItem('rs_prev', cur);
    ss.setItem('rs_slot', x ? x.s : 'a' + Date.now().toString(36));
    var flag = x ? 'rs_relogin' : 'rs_adding'; ss.setItem(flag, x ? x.e : '1');
    if (x) try { var ka = JSON.parse(rawGet.call(real, 'rs_known_accts') || '[]'); if (!ka.some(function (y) { return y.e === x.e; })) { ka.unshift({ e: x.e, n: x.n || '', p: x.p || '' }); rawSet.call(real, 'rs_known_accts', JSON.stringify(ka)); } } catch (e) {}
    Array.prototype.forEach.call(document.querySelectorAll('.rs-confirm[aria-label="Konten"]'), function (n) { n.remove(); });
    frame = el('iframe'); frame.title = x ? 'Erneut anmelden' : 'Anderes Konto'; frame.setAttribute('allow', 'publickey-credentials-get *'); frame.setAttribute('allowtransparency', 'true');
    frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483002;background:rgba(0,0,0,.5);color-scheme:normal';
    function signed() { return !ss.getItem(flag) && !!rawGet.call(real, raw(ss.getItem('rs_slot'), TOKEN)); }
    async function finish() {
      clearInterval(poll); frame.style.display = 'none';
      var target = ss.getItem('rs_slot');
      if (target !== cur) await leave(); /* erst nach erfolgreicher Anmeldung schützen */
      location.href = '/beta/sudoku/?k=' + Math.max(0, idx(target));
    }
    poll = setInterval(function () { if (frame && signed()) finish(); }, 150);
    frame.onload = function () { try { var l = frame.contentWindow.location; if (l.protocol !== 'about:' && !/\/login\/?(index\.html)?$/.test(l.pathname) && !signed()) location.href = l.pathname + l.search; } catch (e) {} };
    frame.src = '/beta/login/';
    /* auf Seiten mit Schnee schneit es auch über der Karte weiter */
    if (!document.getElementById('rs-card-snow')) { var sn = el('style'); sn.id = 'rs-card-snow'; sn.textContent = 'html.rs-cardopen #rs-snow{z-index:2147483003!important}'; document.head.appendChild(sn); }
    document.documentElement.classList.add('rs-cardopen');
    (document.body.classList.contains('rs-login') || document.body.classList.contains('rs-konto') ? document.getElementById('acct-modal') : document.body).appendChild(frame);
  }
  function closeRelogin() { if (!frame) return; clearInterval(poll); document.documentElement.classList.remove('rs-cardopen'); frame.remove(); frame = null; clearTab(); ss.setItem('rs_slot', cur); stamp(); }
  async function select(s) {
    var x = find(load(), s); if (!x) return;
    if (x.lock && s !== cur) { askPin(x); return; }
    if (x.out) { loginCard(x); return; }
    if (s !== cur) await leave();
    clearTab(); ss.setItem('rs_slot', s);
    update(s, function (y) { y.last = Date.now(); });
    var here = onPage('login') || onPage('select') || onPage('logout') ? '/beta/sudoku/' : location.pathname;
    go(here + '?k=' + idx(s) + (here === location.pathname ? location.hash : ''));
  }
  function add() { loginCard(null); }
  function forget(s) {
    var a = load(), x = find(a, s); if (!x) return;
    x.gone = true; x.out = true; delete x.lock; rawDel.call(real, raw(s, TOKEN)); save(a); /* Rätsel und Einstellungen bleiben für eine neue Anmeldung erhalten */
    try { var k = JSON.parse(rawGet.call(real, 'rs_known_accts') || '[]').filter(function (y) { return y.e !== x.e; }); rawSet.call(real, 'rs_known_accts', JSON.stringify(k)); } catch (e) {}
    if (s === cur) { clearTab(); ss.setItem('rs_slot', latest()); go(list().length ? '/beta/select/' : '/beta/login/'); }
    else stamp();
  }
  function move(to) { var v = rawGet.call(real, raw(cur, TOKEN)); if (v) rawSet.call(real, raw(to, TOKEN), v); rawDel.call(real, raw(cur, TOKEN)); }

  window.rsKonten = {
    closeRelogin: closeRelogin,
    render: function (box) { render(box, false, true); },
    /* Google und GitHub lassen sich nicht in der Karte öffnen: dafür die ganze Seite */
    oauth: function (n) { if (window.parent !== window) { ss.setItem('rs_oauth_go', n); window.parent.location.href = '/beta/login/'; } else window.RSAUTH[n](); },
    /* von der Anmeldung aufgerufen; true = Seite lädt neu */
    signedIn: function (u, photo) {
      if (!u || !u.id) return false;
      var a = load(), me = find(a, cur);
      a = a.filter(function (x) { return !(x.s !== cur && !x.id && x.e === u.email); }); /* Platzhalter ohne eigene Daten */
      var other = a.filter(function (x) { return x.id === u.id && x.s !== cur; })[0];
      var m = u.user_metadata || {}, data = { id: u.id, e: u.email || '', n: m.full_name || m.name || m.display_name || '', p: photo || m.avatar_url || m.picture || '', prov: [].concat((u.app_metadata || {}).providers || [], (u.identities || []).map(function (i) { return i.provider; })), out: false, gone: false, last: Date.now() };
      var target = other ? other.s : (me && me.id && me.id !== u.id ? 'a' + Date.now().toString(36) : null);
      var slot = target === null ? cur : target, entry = find(a, slot);
      if (!entry) { entry = { s: slot }; a.push(entry); }
      Object.keys(data).forEach(function (k) { if (data[k] !== '') entry[k] = data[k]; });
      entry.hidden = false; entry.last = Date.now(); delete entry.lock; delete entry.out; delete entry.gone; /* sonst gilt das Konto auf der nächsten Seite weiter als abgemeldet */
      var reg = find(a, cur); if (target !== null) move(target);
      if (target !== null && reg && !reg.id) a.splice(a.indexOf(reg), 1);
      save(a); ss.removeItem('rs_adding'); ss.removeItem('rs_relogin');
      if (target !== null) { ss.setItem('rs_slot', target); ss.removeItem('rs_k'); location.reload(); return true; }
      stamp(); avatar(); return false;
    },
    settingsHtml: function () {
      var me = find(load(), cur); if (!me) return '';
      var o = [['', 'Angemeldet bleiben'], ['out', 'Dieses Konto abmelden'], ['hide', 'Abmelden und aus der Liste ausblenden'], ['pin', 'Mit PIN sperren']].map(function (p) { return '<option value="' + p[0] + '"' + ((me.prot || '') === p[0] ? ' selected' : '') + '>' + p[1] + '</option>'; }).join('');
      return '<div class="panel-subblock"><span class="label">Beim Wechsel zu einem anderen Konto</span><select class="select-control" aria-label="Schutz beim Kontowechsel" onchange="rsKonten.protect(this)">' + o + '</select>' +
        '<button type="button" class="btn btn-sm rs-pinbtn" onclick="rsKonten.changePin()"' + (me.prot === 'pin' ? '' : ' hidden style="display:none"') + '>PIN ändern</button>' +
        '<p class="muted-note">Gilt für dieses Konto auf diesem Gerät. Ausgeblendete Konten holst du über „Anderes Konto“ zurück.</p></div>';
    },
    protect: async function (sel) {
      var v = sel.value, btn = sel.parentNode.querySelector('.rs-pinbtn');
      var show = function (on) { btn.hidden = !on; btn.style.display = on ? '' : 'none'; };
      var apply = function () { update(cur, function (x) { x.prot = v; }); show(v === 'pin'); };
      if (v !== 'pin') { apply(); return; }
      var me = find(load(), cur); sel.value = me.prot || '';
      var r = await api({ action: 'status' });
      var done = function () { apply(); sel.value = 'pin'; };
      if (r.has) done(); else if (r.has === false) setPin(false, done); else if (window.rsTopToast) rsTopToast(r.error || 'Gerade nicht verfügbar.', 'info');
    },
    changePin: async function () {
      var r = await api({ action: 'status' });
      if (r.has !== undefined) setPin(r.has); else if (window.rsTopToast) rsTopToast(r.error || 'Gerade nicht verfügbar.', 'info');
    },
    signedOut: function () {
      if (rawGet.call(real, raw(cur, TOKEN))) return;
      var a = load(), x = find(a, cur); if (x && !x.out && !x.lock) { x.out = true; save(a); }
      avatar();
    },
    relogin: function () { return ss.getItem('rs_relogin'); },
    pinReset: function () { var x = find(load(), cur); return !!(x && x.pinreset); },
    /* womit sich ein Konto anmelden kann (leer = unbekannt) */
    providers: function (email) { var x = load().filter(function (y) { return y.e === email && y.prov && y.prov.length; })[0]; return x ? x.prov : null; }
  };

  /* ---------- Oberfläche ---------- */
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
  function pic(x, size) {
    var n;
    if (x.p && /^(data:image\/|https:\/\/)/.test(x.p)) { n = el('img'); n.src = x.p; n.alt = ''; n.referrerPolicy = 'no-referrer'; }
    else n = el('span', '', (x.n || x.e || '?').charAt(0).toUpperCase());
    n.style.cssText = 'width:' + size + 'px;height:' + size + 'px;border-radius:50%;flex:none;object-fit:cover;display:inline-flex;align-items:center;justify-content:center;background:var(--primary);color:var(--surface-container-low);font-weight:600';
    return n;
  }
  var SYM = { off: '<path d="M12 3v9M7 6.5a8 8 0 1 0 10 0"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', del: '<path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7zM12 9l6 6M18 9l-6 6"/>' };
  function sym(n) { var s = el('span'); s.style.cssText = 'display:inline-flex;flex:none'; s.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + SYM[n] + '</svg>'; return s; }
  function state(name, label) { var s = el('small'); s.style.cssText = 'display:inline-flex;align-items:center;gap:4px'; s.appendChild(sym(name)); s.appendChild(document.createTextNode(label)); return s; }
  var CHEV = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="rs-ka-chev"><path d="M9 6l6 6-6 6"/></svg>';
  /* gleiches Aussehen und gleiche Animation wie „Willkommen zurück“ */
  function render(box, edit, welcome) {
    box.textContent = ''; box.style.cssText = 'display:flex;flex-direction:column;gap:10px';
    var l = list();
    if (edit) { var top = el('div', 'rs-ka-top'), ck = el('button', 'rs-ka-check'); ck.type = 'button'; ck.setAttribute('aria-label', 'Fertig'); ck.appendChild(sym('check')); ck.onclick = function () { render(box, false, welcome); }; top.appendChild(ck); box.appendChild(top); }
    var wrap = el('div', 'rs-ka-list' + (edit ? ' rs-ka-edit' : '')); box.appendChild(wrap);
    l.forEach(function (x) {
      var row = el('div', 'rs-ka-row'), inner = el('div', 'rs-ka-in'), main = el('button', 'rs-ka-main'), txt = el('span', 'rs-ka-txt'); main.type = 'button';
      txt.appendChild(el('b', '', x.n || x.e)); txt.appendChild(el('span', '', x.e)); main.appendChild(pic(x, 44)); main.appendChild(txt);
      if (x.out) main.appendChild(state('off', 'abgemeldet')); else if (x.lock) main.appendChild(state('lock', 'PIN'));
      if (edit) {
        var min = el('button', 'rs-ka-min'); min.type = 'button'; min.setAttribute('aria-label', 'Entfernen: ' + x.e);
        min.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#ff453a"/><path d="M7 12h10" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>';
        min.onclick = function () { var was = row.classList.contains('rs-ka-open'); Array.prototype.forEach.call(wrap.children, function (r) { r.classList.remove('rs-ka-open'); }); if (!was) row.classList.add('rs-ka-open'); };
        inner.appendChild(min);
      } else {
        if (x.s === cur && !x.out && !welcome) main.appendChild(sym('check')); else main.insertAdjacentHTML('beforeend', CHEV);
        main.onclick = function () { if (x.s !== cur || x.out || welcome || onPage('select')) select(x.s); };
      }
      inner.appendChild(main); row.appendChild(inner);
      if (edit) { var del = el('button', 'rs-ka-del', 'Entfernen'); del.type = 'button'; del.onclick = function () { row.style.maxHeight = '0'; row.style.opacity = '0'; setTimeout(function () { forget(x.s); render(box, list().length > 0, welcome); avatar(); }, 290); }; row.appendChild(del); }
      wrap.appendChild(row);
    });
    if (!welcome && !edit && l.length === 1) box.appendChild(el('p', 'muted-note', 'Nur ein Konto ist angemeldet.'));
    var ed = button(edit ? 'Fertig' : 'Konten bearbeiten', ''); ed.onclick = function () { render(box, !edit, welcome); }; box.appendChild(ed);
    if (!welcome && !edit) { var other = button('Anderes Konto', 'btn-primary'); other.onclick = add; box.insertBefore(other, ed); }
  }
  function button(label, cls) { var b = el('button', 'btn ' + cls, label); b.type = 'button'; b.style.cssText = 'width:100%;margin-top:8px'; return b; }
  function keypad(title, done, closed) {
    var busy = false, open = true, vv = window.visualViewport;
    var c = card(title, function () { open = false; if (vv) { vv.removeEventListener('resize', resized); vv.removeEventListener('scroll', place); } if (closed) closed(); });
    var m = c.body.closest('.modal-backdrop'), msg = el('p', 'muted-note'), box = el('div'), dots = el('div'), input = el('input');
    msg.setAttribute('role', 'status'); msg.style.textAlign = 'center';
    box.style.cssText = 'position:relative;padding:10px 0';
    dots.style.cssText = 'display:flex;justify-content:center;gap:16px';
    input.type = 'tel'; input.inputMode = 'numeric'; input.maxLength = 6; input.autocomplete = 'off'; input.setAttribute('aria-label', 'PIN, 6 Ziffern');
    input.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;opacity:0;font-size:16px;border:0;caret-color:transparent';
    function draw() { dots.textContent = ''; for (var i = 0; i < 6; i++) { var d = el('span'); d.style.cssText = 'width:15px;height:15px;border-radius:50%;box-sizing:border-box;border:2px solid currentColor' + (i < input.value.length ? ';background:currentColor' : ''); dots.appendChild(d); } }
    function focus() { if (open && m.isConnected) input.focus({ preventScroll: true }); }
    /* oben endet die Karte normal, nach unten reicht sie immer bis zum Rand; der Inhalt sitzt mittig im sichtbaren Teil */
    var cardEl = c.body.parentNode, seen = vv ? vv.height : 0;
    function css(n, o) { Object.keys(o).forEach(function (k) { n.style.setProperty(k, o[k], 'important'); }); }
    css(m, { 'align-items': 'flex-start', 'justify-content': 'center', padding: '0 8px' });
    css(cardEl, { display: 'flex', 'flex-direction': 'column', width: '100%', 'max-height': 'none', margin: '0', 'border-radius': '20px 20px 0 0', 'box-shadow': '0 -8px 32px rgba(0,0,0,.18)', 'text-align': 'center' });
    css(c.actions, { position: 'static', 'justify-content': 'center' });
    function place() {
      if (!m.isConnected) return;
      m.style.top = (vv ? vv.offsetTop : 0) + 'px';
      var view = vv ? vv.height : window.innerHeight, used = c.body.offsetTop + c.body.offsetHeight - cardEl.offsetTop + 16;
      var top = Math.max(8, Math.round((view - used) / 2));
      css(cardEl, { 'margin-top': top + 'px', height: 'calc(100% - ' + top + 'px)' });
    }
    /* Tastatur geschlossen (sichtbarer Bereich wird deutlich größer): sofort wieder öffnen */
    function resized() { var closed = vv.height - seen > 120; seen = vv.height; place(); if (closed && open && document.activeElement === input) { input.blur(); focus(); } }
    if (vv) { vv.addEventListener('resize', resized); vv.addEventListener('scroll', place); }
    input.oninput = async function () {
      if (busy) { input.value = input.value.slice(0, 6); return; }
      input.value = input.value.replace(/\D/g, '').slice(0, 6); draw();
      if (input.value.length < 6) return;
      busy = true;
      var ok = await done(input.value, api2);
      if (ok === false) { /* 0,8 Sekunden rot wackeln */
        dots.style.color = '#e5383b';
        if (dots.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) dots.animate([0, -12, 12, -10, 10, -6, 6, 0].map(function (p) { return { transform: 'translateX(' + p + 'px)' }; }), { duration: 800 });
        await new Promise(function (r) { setTimeout(r, 800); });
        dots.style.color = '';
      }
      input.value = ''; draw(); busy = false; focus();
    };
    input.onblur = function () { focus(); setTimeout(focus, 0); };
    m.addEventListener('click', function (e) { if (!e.target.closest('button')) { input.blur(); focus(); } });
    m.onclick = null; /* nur „Abbrechen“ schließt */
    box.appendChild(dots); box.appendChild(input); c.body.appendChild(msg); c.body.appendChild(box); c.body.style.order = '2';
    draw(); focus(); place();
    if (window.ResizeObserver) { var ro = new ResizeObserver(place); ro.observe(c.body); ro.observe(c.actions); }
    var api2 = { actions: c.actions, say: function (t) { msg.textContent = t; }, title: function (t) { c.title.textContent = t; }, end: c.end, body: c.body, hideGrid: function () { open = false; input.blur(); box.style.display = 'none'; } };
    return api2;
  }
  function card(title, onEnd) {
    var m = el('div', 'modal-backdrop rs-confirm'); m.setAttribute('data-open', 'true'); m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', title);
    m.style.cssText = 'z-index:1100;align-items:center;justify-content:center;padding:var(--space-lg)';
    var c = el('div', 'modal-card'); c.style.cssText = 'max-height:90dvh;overflow:auto';
    var body = el('div'), actions = el('div', 'rs-confirm-actions'), no = el('button', 'btn', 'Abbrechen'); no.type = 'button';
    actions.style.cssText = 'position:sticky;bottom:0;background:inherit';
    function end() { document.removeEventListener('keydown', key, true); m.remove(); if (onEnd) onEnd(); }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); } }
    no.onclick = end; m.onclick = function (e) { if (e.target === m) end(); };
    document.addEventListener('keydown', key, true);
    /* „Abbrechen“ sitzt oben; beim Scrollen wird daraus eine Leiste mit dem Titel */
    var h = el('h2', 'section-title', title); h.style.cssText = 'min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
    var bar = el('div', 'rs-card-bar'), name = el('span', 'rs-card-name');
    name.setAttribute('aria-hidden', 'true'); bar.appendChild(name); bar.appendChild(no); c.classList.add('rs-has-bar');
    c.addEventListener('scroll', function () { name.textContent = h.textContent; bar.classList.toggle('stuck', c.scrollTop > 4); }, { passive: true });
    c.appendChild(bar); c.appendChild(h); c.appendChild(body); c.appendChild(actions); m.appendChild(c);
    (document.body.classList.contains('rs-login') ? document.getElementById('acct-modal') : document.body).appendChild(m); no.focus();
    return { body: body, actions: actions, end: end, title: h };
  }
  function menu() { var box = el('div'); card('Konten').body.appendChild(box); render(box, false); }
  function avatar() {
    var head = document.querySelector('header.site-header .header-controls'), me = find(load(), cur), b = document.getElementById('rs-avatar');
    if (b) b.remove();
    document.documentElement.classList.remove('rs-av-fix');
    var modal = document.getElementById('acct-modal'), konto = document.body && document.body.classList.contains('rs-konto') && modal;
    if ((!head && !konto) || !me || me.out || me.gone) return;
    b = el('button'); b.type = 'button'; b.id = 'rs-avatar'; b.title = 'Konten'; b.setAttribute('aria-label', 'Konten, angemeldet als ' + me.e);
    b.style.cssText = 'border:0;background:none;padding:0;width:40px;height:40px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;flex:none;order:99';
    b.appendChild(pic(me, 26)); b.onclick = menu;
    if (konto && !head) { document.documentElement.classList.add('rs-av-fix'); /* ohne Kopfzeile fest oben rechts */
      if (!document.getElementById('rs-av-css')) { var av = el('style'); av.id = 'rs-av-css'; av.textContent = 'html.rs-av-fix #rs-snowbtn.rs-snow-fix{right:60px!important}'; document.head.appendChild(av); }
      b.style.cssText += ';position:fixed;right:10px;top:calc(env(safe-area-inset-top,0px) + ' + (document.documentElement.classList.contains('rs-beta') ? 44 : 10) + 'px);z-index:2147483001'; modal.appendChild(b); }
    else head.appendChild(b);
  }
  /* nach der automatischen Abmeldung wegen falscher PIN */
  function pinFailCard() {
    var name = ss.getItem('rs_pinfail');
    if (!name || window.parent !== window) return;
    ss.removeItem('rs_pinfail');
    var c = card('Abgemeldet');
    c.body.appendChild(el('p', '', 'Die PIN für ' + name + ' wurde 5-mal falsch eingegeben. Deshalb wurde das Konto abgemeldet. Bitte melde dich neu an.'));
    var no = c.body.parentNode.querySelector('.rs-card-bar button'); no.textContent = 'OK'; no.focus();
  }
  function ready() {
    var box = document.getElementById('rs-select');
    if (box) { if (!list().length) location.replace('/beta/login/'); else { render(box, false); pinFailCard(); } return; }
    avatar();
    pinFailCard();
    /* Anmeldeseite: oben rechts zu einem anderen Konto wechseln */
    if (onPage('login') && !ss.getItem('rs_relogin') && !ss.getItem('rs_adding') && window.parent === window && list().length) {
      var sw = el('button'); sw.type = 'button'; sw.id = 'rs-switch'; sw.title = 'Konto wechseln'; sw.setAttribute('aria-label', sw.title);
      sw.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3.2"/><path d="M6 19c1.5-2.6 3.6-3.8 6-3.8s4.5 1.2 6 3.8"/></svg>';
      sw.style.cssText = 'position:fixed;right:10px;top:calc(env(safe-area-inset-top,0px) + 10px);z-index:2147483001;width:40px;height:40px;padding:6px;border:0;background:none;color:inherit;cursor:pointer';
      sw.onclick = menu;
      (document.getElementById('acct-modal') || document.body).appendChild(sw);
    }
    if (onPage('login')) { var gap = el('style'); gap.textContent = 'html:has(body.rs-login){padding-top:0!important}'; document.head.appendChild(gap); }
    var go2 = ss.getItem('rs_oauth_go');
    if (go2 && onPage('login') && window.parent === window) { ss.removeItem('rs_oauth_go'); var t = setInterval(function () { if (window.RSAUTH && window.supabase) { clearInterval(t); setTimeout(function () { window.RSAUTH[go2](); }, 800); } }, 200); }
    var was = document.body.classList.contains('rs-konto');
    new MutationObserver(function () { var now = document.body.classList.contains('rs-konto'); if (now !== was) { was = now; avatar(); } }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    var me = find(load(), cur);
    if (me && me.pinreset && !me.out && !onPage('login') && window.parent === window) {
      var forget2 = function () { update(cur, function (x) { delete x.pinreset; }); };
      var wait = setInterval(function () { if (window.RSAUTH) { clearInterval(wait); setTimeout(function () { setPin(false, forget2, forget2); }, 2500); } }, 200);
    }
    if (onPage('login') && (ss.getItem('rs_adding') || ss.getItem('rs_relogin'))) {
      document.documentElement.classList.add('rs-relogin');
      /* Anmeldekarte im Fenster: Hell/Dunkel wie die Seite darunter, nicht wie das Gerät */
      if (window.parent !== window) try {
        var outer = window.parent.document.documentElement, inner = document.documentElement;
        var sync = function () {
          var d = outer.getAttribute('data-theme') === 'dark';
          inner.style.colorScheme = window.frameElement.style.colorScheme = d ? 'dark' : 'light';
          if ((inner.getAttribute('data-theme') === 'dark') === d) return;
          if (d) inner.setAttribute('data-theme', 'dark'); else inner.removeAttribute('data-theme');
          if (typeof applyAccent === 'function' && typeof appState !== 'undefined') applyAccent(appState.accent);
        };
        [outer, inner].forEach(function (n) { new MutationObserver(sync).observe(n, { attributes: true, attributeFilter: ['data-theme'] }); });
        sync();
      } catch (e) {}
      if (window.parent !== window) { var oa = setInterval(function () { if (!window.RSAUTH) return; clearInterval(oa); ['google', 'github'].forEach(function (n) { window.RSAUTH[n] = function () { window.rsKonten.oauth(n); }; }); }, 100); }
      /* „Abbrechen“ sitzt oben in der Karte; beim Scrollen wird daraus eine Leiste */
      var c = el('button', 'btn', 'Abbrechen'); c.type = 'button';
      c.onclick = function () { if (window.parent !== window && window.parent.rsKonten) { window.parent.rsKonten.closeRelogin(); return; } var p = ss.getItem('rs_prev') || ''; clearTab(); ss.setItem('rs_slot', find(load(), p) ? p : latest()); go('/beta/sudoku/'); };
      var bar = el('div', 'rs-card-bar'), name = el('span', 'rs-card-name', ss.getItem('rs_relogin') ? 'Erneut anmelden' : 'Anderes Konto');
      name.setAttribute('aria-hidden', 'true'); bar.appendChild(name); bar.appendChild(c);
      var mount = function () {
        var card = document.querySelector('#acct-modal .modal-card');
        if (!card || bar.parentNode === card) return;
        card.insertBefore(bar, card.firstChild);
        card.addEventListener('scroll', function () { bar.classList.toggle('stuck', card.scrollTop > 4); }, { passive: true });
      };
      new MutationObserver(mount).observe(document.body, { childList: true, subtree: true }); mount();
      var st = el('style'), R = 'html.rs-relogin body.rs-login #acct-modal';
      st.textContent = '#rs-snowbtn{display:none!important}html.rs-relogin,html.rs-relogin body{background:transparent!important}' +
        R + '{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:' + (window.parent === window ? 'var(--background)' : 'transparent') + '!important;padding:16px!important}' +
        R + ' .modal-card{max-width:420px!important;width:100%;height:auto!important;min-height:0!important;max-height:100%!important;overflow:auto!important;margin:0;background:var(--background);border-radius:20px!important;padding:0 20px 20px!important;gap:10px}' +
        R + ' .rs-card-bar{margin:0 -20px;padding:12px 20px 8px}' + R + ' .rs-card-bar.stuck{background:var(--background)}' +
        R + ' .rs-login-logo,' + R + ' .rs-mascot-card,' + R + ' .modal-header,' + R + ' .rs-ka-back,' + R + ' #rs-copy{display:none!important}' +
        (ss.getItem('rs_relogin') ? R + ' #acct-title{display:none!important}' : '');
      document.head.appendChild(st);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();

/* „Bewegung reduzieren“ pro Gerät (localStorage 'rs_calm'): '1' = an, 'off' = aus, sonst wie Gerät (Standard).
   „Aus“ überstimmt die Geräteeinstellung: matchMedia und die CSS-Regeln zu prefers-reduced-motion verhalten sich wie ohne sie. */
(function () {
  var root = document.documentElement, Q = /\(\s*prefers-reduced-motion\s*(?::\s*(reduce|no-preference)\s*)?\)/g;
  function get() { try { var v = localStorage.getItem('rs_calm'); return v === '1' ? 'on' : v === 'off' ? 'off' : 'device'; } catch (e) { return 'device'; } }
  function neutral(q) { return q.replace(Q, function (m, v) { return v === 'no-preference' ? '(min-width: 0px)' : '(max-width: 0px)'; }); }
  var mm = window.matchMedia && window.matchMedia.bind(window);
  if (mm) window.matchMedia = function (q) {
    var real = mm(q);
    if (String(q).indexOf('prefers-reduced-motion') < 0) return real;
    var none = mm(neutral(String(q)));
    return {
      media: real.media,
      get matches() { return get() === 'off' ? none.matches : real.matches; },
      addEventListener: function (t, f) { real.addEventListener(t, f); }, removeEventListener: function (t, f) { real.removeEventListener(t, f); },
      addListener: function (f) { real.addListener(f); }, removeListener: function (f) { real.removeListener(f); }
    };
  };
  function walk(rules, off) {
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      if (r.media && r.cssRules) {
        var orig = r.rsMedia || r.media.mediaText;
        if (orig.indexOf('prefers-reduced-motion') >= 0) { r.rsMedia = orig; r.media.mediaText = off ? neutral(orig) : orig; }
      }
      if (r.styleSheet) { try { walk(r.styleSheet.cssRules, off); } catch (e) {} }
      if (r.cssRules) walk(r.cssRules, off);
    }
  }
  function apply() {
    var off = get() === 'off';
    root.classList.toggle('rs-nocalm', off); /* Klassenwechsel: js/schnee.js prüft daraufhin neu */
    for (var i = 0; i < document.styleSheets.length; i++) { try { walk(document.styleSheets[i].cssRules, off); } catch (e) {} } /* fremde Stylesheets sind nicht lesbar */
  }
  window.rsCalm = { get: get, set: function (v) { try { localStorage.setItem('rs_calm', v === 'on' ? '1' : v === 'off' ? 'off' : '0'); } catch (e) {} apply(); if (window.rsViewPrefs) window.rsViewPrefs.apply(); } };
  /* später geladene oder eingefügte Stylesheets ebenfalls anpassen */
  function later() { if (get() === 'off') apply(); }
  document.addEventListener('load', function (e) { if (e.target && e.target.tagName === 'LINK') later(); }, true);
  if (window.MutationObserver) new MutationObserver(function (list) {
    if (list.some(function (m) { return m.target.tagName === 'STYLE' || Array.prototype.some.call(m.addedNodes, function (n) { return n.tagName === 'STYLE'; }); })) later();
  }).observe(root, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', later);
  window.addEventListener('load', later);
  later();
})();
