/* Anonyme Nutzungsstatistik (ohne Nutzer-ID, E-Mail, IP, ohne Speicherung auf dem Gerät).
   Die zufällige Sitzungs-ID lebt nur im Arbeitsspeicher dieser Seite. Auswertung: Admin-Seite /answer/#statistik. Nicht abschaltbar (Entscheidung des Betreibers). */
(function () {
  var URL_ = 'https://dnhjzlnbuqmyqgjxxygx.supabase.co/functions/v1/stats', KEY = 'sb_publishable_BrUErzbAbLbrL2LXEPBiuQ_1ijwQtWQ';
  var sess = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 8), q = [], de = document.documentElement, curMode = '', cur = null, left = {};
  function ctx() {
    var w = window.innerWidth || 0, th = de.getAttribute('data-theme') || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    var pwa = false; try { pwa = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; } catch (e) {}
    return { dev: w < 600 ? 'phone' : w < 1024 ? 'tablet' : 'desktop', th: th, pwa: pwa, viv: de.classList.contains('rs-vivid') };
  }
  function add(ev, p) { if (q.length < 100) q.push({ ev: ev, p: p || {} }); }
  function flush(unload) {
    if (!q.length || !window.RS_VERSION) return;
    var body = JSON.stringify({ sess: sess, v: window.RS_VERSION, events: q.splice(0, 40) });
    try { fetch(URL_, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: body, keepalive: !!unload }).catch(function () {}); } catch (e) {}
  }
  /* Spielverlauf beobachten (js/history/play-history.js): neu = gestartet, done = gelöst */
  var known = null;
  function items() { try { var d = JSON.parse(localStorage.getItem('raetsel_heft_spiele') || 'null'); return d && Array.isArray(d.items) ? d.items : []; } catch (e) { return []; } }
  function scan() {
    var it = items(), first = known === null; if (first) known = {};
    it.forEach(function (x) {
      if (!x || !x.id) return; var k = known[x.id];
      var info = { t: x.type, d: x.diff != null ? x.diff : (x.size || '') };
      if (!k) { known[x.id] = { done: !!x.done, sig: x.sig }; if (!first) { add('ps', info); cur = x.id; } }
      else {
        if (!k.done && x.done) { var s = 0; try { s = window.tmGet ? window.tmGet(x.id) : 0; } catch (e) {} info.s = s; add('pd', info); k.done = true; }
        if (k.sig !== x.sig) { k.sig = x.sig; if (!first) cur = x.id; }
      }
    });
  }
  function leave() {
    if (!cur || left[cur]) return;
    var x = items().filter(function (i) { return i && i.id === cur; })[0];
    if (x && !x.done) { left[cur] = 1; add('pl', { t: x.type, d: x.diff != null ? x.diff : (x.size || ''), pct: x.pct || 0 }); }
    cur = null;
  }
  function mode(m) { if (m === curMode) return; leave(); curMode = m; add('pv', { m: m }); }
  function hook() {
    if (typeof window.switchMode === 'function' && !window.switchMode.__st) {
      var o = window.switchMode; window.switchMode = function (m) { try { mode(String(m)); } catch (e) {} return o.apply(this, arguments); }; window.switchMode.__st = 1;
    }
    if (window.RSAUTH && typeof RSAUTH.tab === 'function' && !RSAUTH.tab.__st) {
      var t = RSAUTH.tab; RSAUTH.tab = function (k) { try { if (k) add('sv', { k: String(k) }); } catch (e) {} return t.apply(this, arguments); }; RSAUTH.tab.__st = 1;
    }
  }
  /* Einstellungen: nur Schalter/Auswahl (keine Textfelder, keine Namen/E-Mails) */
  document.addEventListener('change', function (e) {
    try {
      var t = e.target; if (!t || !t.closest || !t.closest('.acct-layout')) return;
      var ty = (t.type || '').toLowerCase(); if (/^(text|email|password|search|tel|url|number|textarea|file)$/.test(ty) || t.tagName === 'TEXTAREA') return;
      var v = ty === 'checkbox' ? (t.checked ? 'an' : 'aus') : String(t.value || '').slice(0, 30); if (v.indexOf('@') >= 0) v = '';
      add('st', { k: String(t.id || t.name || '?').slice(0, 40), v: v });
    } catch (x) {}
  }, true);
  document.addEventListener('click', function (e) {
    try {
      var b = e.target && e.target.closest && e.target.closest('.acct-layout button'); if (!b) return;
      var k = b.id || (b.dataset && (b.dataset.theme || b.dataset.mode || b.dataset.icon || b.dataset.k || b.dataset.value)); if (!k) return;
      add('st', { k: 'klick:' + String(b.id || Object.keys(b.dataset)[0]).slice(0, 30), v: b.id ? '' : String(k).slice(0, 30) });
    } catch (x) {}
  }, true);
  window.addEventListener('error', function (e) { try { add('er', { msg: String(e.message || '').slice(0, 140), m: String(e.filename || '').split('/').pop().slice(0, 40) }); } catch (x) {} });
  window.addEventListener('unhandledrejection', function (e) { try { add('er', { msg: 'Promise: ' + String((e.reason && e.reason.message) || e.reason || '').slice(0, 120) }); } catch (x) {} });
  function pageHide() { try { scan(); leave(); } catch (e) {} flush(true); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) pageHide(); });
  window.addEventListener('pagehide', pageHide);
  setTimeout(function () { hook(); scan(); var c = ctx(); add('ses', c); var m = window.appState && window.appState.mode; if (m) { curMode = String(m); add('pv', { m: curMode }); } }, 3000);
  setInterval(function () { hook(); try { scan(); } catch (e) {} }, 3000);
  setInterval(function () { flush(false); }, 20000);
})();
