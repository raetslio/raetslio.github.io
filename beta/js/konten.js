/* Mehrere angemeldete Konten auf einem Gerät. Muss als erstes Skript im Kopf laufen:
   Jedes Konto bekommt einen eigenen Bereich im Gerätespeicher („slot“), jeder Tab wählt seinen (?k=0, ?k=1 …).
   Der erste Bereich ('') nutzt die bisherigen Schlüssel, dort ändert sich nichts. */
'use strict';
(function () {
  var REG = 'rs_slots', TOKEN = 'sb-dnhjzlnbuqmyqgjxxygx-auth-token', WEEK = 7 * 864e5;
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
  function clearTab() { ['rs_k', 'rs_next', 'rs_konto_back', 'rs_adding', 'rs_relogin', 'rs_welcome', 'rs_logout'].forEach(function (k) { ss.removeItem(k); }); }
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
  function askPin(x) {
    var c = card('PIN eingeben'), f = pinField(c.body, 'PIN für ' + (x.n || x.e)), msg = el('p', 'muted-note'); msg.setAttribute('role', 'status');
    var ok = button('Entsperren', 'btn-primary'), lost = button('Vergessen?', '');
    c.body.appendChild(msg); c.body.appendChild(ok); c.body.appendChild(lost); f.focus();
    function relogin() { update(x.s, function (y) { delete y.lock; y.out = true; y.pinreset = true; }); c.end(); select(x.s); }
    lost.onclick = relogin;
    ok.onclick = async function () {
      if (!/^\d+$/.test(f.value)) return;
      ok.disabled = true;
      var r = await api({ action: 'unlock', id: x.lock.id, pin: f.value });
      if (!r.secret) { ok.disabled = false; f.value = ''; msg.textContent = r.error || 'Fehlgeschlagen.'; if (r.gone) { ok.style.display = 'none'; lost.textContent = 'Neu anmelden'; } return; }
      try {
        var val = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(x.lock.iv) }, await aes(r.secret), bytes(x.lock.data)));
        rawSet.call(real, raw(x.s, TOKEN), val);
        update(x.s, function (y) { delete y.lock; y.last = Date.now(); });
        c.end(); select(x.s);
      } catch (e) { msg.textContent = 'Fehlgeschlagen. Bitte melde dich neu an.'; lost.textContent = 'Neu anmelden'; }
    };
    f.onkeydown = function (e) { if (e.key === 'Enter') ok.onclick(); };
  }
  function setPin(needOld, done) {
    var c = card('PIN festlegen'), old = needOld ? pinField(c.body, 'Alte PIN') : null, a = pinField(c.body, 'Neue PIN (nur Zahlen)'), b = pinField(c.body, 'Neue PIN wiederholen');
    var msg = el('p', 'muted-note'); msg.setAttribute('role', 'status');
    var ok = button('Speichern', 'btn-primary'); c.body.appendChild(msg); c.body.appendChild(ok);
    if (needOld) {
      var lost = button('Alte PIN vergessen?', ''); c.body.appendChild(lost);
      lost.onclick = async function () {
        c.end();
        if (window.RSAUTH && RSAUTH.reauthFor && await RSAUTH.reauthFor('Zum Zurücksetzen deiner PIN brauchen wir dein Passwort oder einen Code per E-Mail.')) setPin(false, done);
      };
    }
    ok.onclick = async function () {
      if (!/^\d+$/.test(a.value) || a.value !== b.value) { msg.textContent = 'Gib zweimal dieselben Zahlen ein.'; return; }
      ok.disabled = true;
      var r = await api({ action: 'set', pin: a.value, old: old ? old.value : undefined });
      if (!r.ok) { ok.disabled = false; msg.textContent = r.error || 'Fehlgeschlagen.'; return; }
      c.end(); if (done) done();
    };
  }
  async function select(s) {
    var x = find(load(), s); if (!x) return;
    if (x.lock && s !== cur) { askPin(x); return; }
    if (s !== cur) await leave();
    var back = cur; clearTab(); ss.setItem('rs_slot', s);
    if (x.out) { ss.setItem('rs_relogin', x.e); ss.setItem('rs_prev', back);
      try { var ka = JSON.parse(rawGet.call(real, 'rs_known_accts') || '[]'); if (!ka.some(function (y) { return y.e === x.e; })) { ka.unshift({ e: x.e, n: x.n || '', p: x.p || '' }); rawSet.call(real, 'rs_known_accts', JSON.stringify(ka)); } } catch (e) {} go('/beta/login/'); return; }
    update(s, function (y) { y.last = Date.now(); });
    var here = onPage('login') || onPage('select') || onPage('logout') ? '/beta/sudoku/' : location.pathname;
    go(here + '?k=' + idx(s) + (here === location.pathname ? location.hash : ''));
  }
  async function add() { await leave(); var back = cur; clearTab(); ss.setItem('rs_prev', back); ss.setItem('rs_slot', 'a' + Date.now().toString(36)); ss.setItem('rs_adding', '1'); go('/beta/login/'); }
  function forget(s) {
    var a = load(), x = find(a, s); if (!x) return;
    x.gone = true; x.out = true; delete x.lock; rawDel.call(real, raw(s, TOKEN)); save(a); /* Rätsel und Einstellungen bleiben für eine neue Anmeldung erhalten */
    try { var k = JSON.parse(rawGet.call(real, 'rs_known_accts') || '[]').filter(function (y) { return y.e !== x.e; }); rawSet.call(real, 'rs_known_accts', JSON.stringify(k)); } catch (e) {}
    if (s === cur) { clearTab(); ss.setItem('rs_slot', latest()); go(list().length ? '/beta/select/' : '/beta/login/'); }
    else stamp();
  }
  function move(to) { var v = rawGet.call(real, raw(cur, TOKEN)); if (v) rawSet.call(real, raw(to, TOKEN), v); rawDel.call(real, raw(cur, TOKEN)); }

  window.rsKonten = {
    /* von der Anmeldung aufgerufen; true = Seite lädt neu */
    signedIn: function (u, photo) {
      if (!u || !u.id) return false;
      var a = load(), me = find(a, cur), other = a.filter(function (x) { return x.id === u.id && x.s !== cur; })[0];
      var m = u.user_metadata || {}, data = { id: u.id, e: u.email || '', n: m.full_name || m.name || m.display_name || '', p: photo || m.avatar_url || m.picture || '', prov: [].concat((u.app_metadata || {}).providers || [], (u.identities || []).map(function (i) { return i.provider; })), out: false, gone: false, last: Date.now() };
      var target = other ? other.s : (me && me.id && me.id !== u.id ? 'a' + Date.now().toString(36) : null);
      var slot = target === null ? cur : target, entry = find(a, slot);
      if (!entry) { entry = { s: slot }; a.push(entry); }
      Object.keys(data).forEach(function (k) { if (data[k] !== '') entry[k] = data[k]; });
      entry.hidden = false; delete entry.lock;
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
  var SYM = { off: '<path d="M12 3v9M7 6.5a8 8 0 1 0 10 0"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', minus: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>' };
  function sym(n) { var s = el('span'); s.style.cssText = 'display:inline-flex;flex:none'; s.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + SYM[n] + '</svg>'; return s; }
  function state(name, label) { var s = el('small'); s.style.cssText = 'display:inline-flex;align-items:center;gap:4px'; s.appendChild(sym(name)); s.appendChild(document.createTextNode(label)); return s; }
  function render(box, edit) {
    box.textContent = '';
    var l = list();
    l.forEach(function (x) {
      var row = el('div'); row.style.cssText = 'display:flex;align-items:center;gap:8px;margin-bottom:6px';
      var main = el('button', 'btn'), txt = el('span'), del = el('button', 'btn btn-sm', 'Entfernen');
      main.type = del.type = 'button'; main.style.cssText = 'flex:1;min-width:0;display:flex;align-items:center;gap:10px;text-align:left;justify-content:flex-start';
      txt.style.cssText = 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;line-height:1.3';
      txt.appendChild(el('b', '', x.n || x.e)); txt.appendChild(el('br')); txt.appendChild(el('small', '', x.e));
      if (!edit) main.appendChild(pic(x, 40)); main.appendChild(txt);
      if (x.out) { main.appendChild(state('off', 'abgemeldet')); }
      else if (x.lock) main.appendChild(state('lock', 'PIN'));
      else if (x.s === cur) main.appendChild(sym('check'));
      if (edit) {
        var min = el('button', 'btn btn-sm'); min.appendChild(sym('minus')); min.type = 'button'; min.setAttribute('aria-label', 'Entfernen: ' + x.e); min.style.cssText = 'color:#ff453a';
        del.style.cssText = 'display:none;background:#c62828;color:#fff';
        min.onclick = function () { del.style.display = del.style.display === 'none' ? 'inline-flex' : 'none'; };
        del.onclick = function () { forget(x.s); render(box, list().length > 0); avatar(); };
        row.appendChild(min); row.appendChild(main); row.appendChild(del);
      } else { main.onclick = function () { if (x.s !== cur || x.out || onPage('select')) select(x.s); }; row.appendChild(main); }
      box.appendChild(row);
    });
    if (!edit && l.length === 1) box.appendChild(el('p', 'muted-note', 'Nur ein Konto ist angemeldet.'));
    var other = el('button', 'btn btn-primary', 'Anderes Konto'), ed = el('button', 'btn', edit ? 'Fertig' : 'Bearbeiten');
    other.type = ed.type = 'button'; other.style.cssText = ed.style.cssText = 'width:100%;margin-top:8px';
    other.onclick = add; ed.onclick = function () { render(box, !edit); };
    if (!edit) box.appendChild(other);
    box.appendChild(ed);
  }
  function button(label, cls) { var b = el('button', 'btn ' + cls, label); b.type = 'button'; b.style.cssText = 'width:100%;margin-top:8px'; return b; }
  function pinField(box, label) {
    var l = el('label', '', label), i = el('input', 'input-control'); i.type = 'password'; i.inputMode = 'numeric'; i.autocomplete = 'off'; i.maxLength = 64; i.setAttribute('data-rs-eye', '1');
    l.style.cssText = 'display:block;margin-bottom:8px'; i.style.cssText = 'width:100%;box-sizing:border-box'; l.appendChild(i); box.appendChild(l); return i;
  }
  function card(title) {
    var m = el('div', 'modal-backdrop rs-confirm'); m.setAttribute('data-open', 'true'); m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', title);
    m.style.cssText = 'z-index:1100;align-items:center;justify-content:center;padding:16px';
    var c = el('div', 'modal-card'); c.style.cssText = 'position:relative;max-width:420px;max-height:90dvh;overflow:auto';
    var x = el('button', 'sc-info-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Schließen');
    function end() { document.removeEventListener('keydown', key, true); m.remove(); }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); } }
    x.onclick = end; m.onclick = function (e) { if (e.target === m) end(); };
    document.addEventListener('keydown', key, true);
    c.appendChild(x); c.appendChild(el('h2', 'section-title', title)); m.appendChild(c);
    (document.body.classList.contains('rs-login') ? document.getElementById('acct-modal') : document.body).appendChild(m); x.focus();
    return { body: c, end: end };
  }
  function menu() { var box = el('div'); card('Konten').body.appendChild(box); render(box, false); }
  function avatar() {
    var head = document.querySelector('header.site-header .header-controls'), me = find(load(), cur), b = document.getElementById('rs-avatar');
    if (b) b.remove();
    var modal = document.getElementById('acct-modal'), konto = document.body && document.body.classList.contains('rs-konto') && modal;
    if ((!head && !konto) || !me || me.out || me.gone) return;
    b = el('button'); b.type = 'button'; b.id = 'rs-avatar'; b.title = 'Konten'; b.setAttribute('aria-label', 'Konten, angemeldet als ' + me.e);
    b.style.cssText = 'border:0;background:none;padding:4px;cursor:pointer;display:inline-flex;flex:none;order:99';
    b.appendChild(pic(me, 34)); b.onclick = menu;
    if (konto) { b.style.cssText += ';position:fixed;right:56px;top:calc(env(safe-area-inset-top,0px) + ' + (document.documentElement.classList.contains('rs-beta') ? 44 : 10) + 'px);z-index:2147483001'; modal.appendChild(b); }
    else head.appendChild(b);
  }
  function ready() {
    var box = document.getElementById('rs-select');
    if (box) { if (!list().length) location.replace('/beta/login/'); else render(box, false); return; }
    avatar();
    var was = document.body.classList.contains('rs-konto');
    new MutationObserver(function () { var now = document.body.classList.contains('rs-konto'); if (now !== was) { was = now; avatar(); } }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    var me = find(load(), cur);
    if (me && me.pinreset && !me.out && !onPage('login')) { update(cur, function (x) { delete x.pinreset; }); setPin(false); }
    if (onPage('login') && (ss.getItem('rs_adding') || ss.getItem('rs_relogin'))) {
      if (ss.getItem('rs_relogin')) document.documentElement.classList.add('rs-relogin');
      var c = button('Abbrechen', 'btn-primary');
      c.style.cssText = 'position:fixed;top:calc(env(safe-area-inset-top, 0px) + 8px);left:8px;z-index:5000;width:auto;margin:0;opacity:1';
      c.onclick = function () { var p = ss.getItem('rs_prev') || ''; clearTab(); ss.setItem('rs_slot', find(load(), p) ? p : latest()); go('/beta/sudoku/'); };
      (document.getElementById('acct-modal') || document.body).appendChild(c);
      var st = el('style'); st.textContent = '#rs-snowbtn{display:none!important}' +
        'html.rs-relogin body.rs-login #acct-modal{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.5)!important;padding:64px 16px 16px!important;overflow:auto}' +
        'html.rs-relogin body.rs-login #acct-modal .modal-card{max-width:420px!important;max-height:100%!important;margin:auto;overflow:auto!important;background:var(--background);border-radius:24px;padding:20px!important}';
      document.head.appendChild(st);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
