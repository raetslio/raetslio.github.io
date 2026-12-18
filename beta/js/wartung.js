/* Wartungssperre für das Rätselheft (Ansicht #view-heft).
   SCHALTER: Zum Beenden der Wartung unten AKTIV auf false setzen (und in sw.js die Cache-Nummer erhöhen).
   Wer die Sperre sieht: alle Nutzer und Beta-Tester. Oberadmins sehen das Heft normal, mit einem kleinen Hinweis und einer Vorschau-Taste
   (oder Adresse mit ?wartung=vorschau). Solange nicht sicher ist, dass jemand Oberadmin ist, bleibt das Heft gesperrt. */
(function () {
  'use strict';
  var AKTIV = true;
  if (!AKTIV) return;

  var FN = 'https://dnhjzlnbuqmyqgjxxygx.supabase.co/functions/v1/beta', KEY = 'sb_publishable_BrUErzbAbLbrL2LXEPBiuQ_1ijwQtWQ', TOK = 'sb-dnhjzlnbuqmyqgjxxygx-auth-token', CK = 'rs_wartung_admin';
  var admin = null, preview = /[?&]wartung=vorschau/.test(location.search), checking = false, view = null;

  var css = document.createElement('style');
  css.textContent =
    '#view-heft.rs-wartung>*:not(#rs-wartung){display:none!important}' +
    '#rs-wartung{display:none;max-width:520px;margin:6vh auto 0;padding:0 16px 120px;box-sizing:border-box}' +
    '#view-heft.rs-wartung #rs-wartung{display:block}' +
    '#rs-wartung .rsw-card{background:var(--card,#fff);color:var(--ink,#23272a);border:1px solid var(--line,#dde2df);border-radius:26px;box-shadow:0 2px 10px rgba(35,39,42,.07);overflow:hidden;text-align:center}' +
    '#rs-wartung .rsw-band{height:10px;background:linear-gradient(90deg,#3c5a6e 0 34%,#4f6b53 34% 66%,#b0883b 66%)}' +
    '#rs-wartung .rsw-pad{padding:30px 24px 30px}' +
    '#rs-wartung .rsw-ic{font-size:3rem;line-height:1}' +
    '#rs-wartung h2{font:800 1.5rem/1.25 Outfit,system-ui,sans-serif;margin:12px 0 10px;color:inherit}' +
    '#rs-wartung p{margin:0 0 14px;line-height:1.55;color:var(--ink2,#5c6468)}' +
    '#rs-wartung .rsw-btn{min-height:46px;padding:0 22px;border-radius:14px;border:0;background:#3c5a6e;color:#fff;font:700 1rem Hanken Grotesk,system-ui,sans-serif;cursor:pointer;margin-top:6px}' +
    '[data-theme=dark] #rs-wartung .rsw-card{background:#24292d;color:#e6e9e7;border-color:#343b40}' +
    '[data-theme=dark] #rs-wartung p{color:#a9b2b6}' +
    '[data-theme=dark] #rs-wartung .rsw-btn{background:#9db8cc;color:#1c2023}' +
    '#rs-wartung-adm{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 12px;padding:10px 14px;border-radius:14px;background:#fff3cd;color:#23272a;font:600 14px/1.4 system-ui,sans-serif}' +
    '#rs-wartung-adm button{border:0;border-radius:8px;padding:7px 12px;background:#23272a;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer}';
  document.head.appendChild(css);

  function go() { if (typeof window.switchMode === 'function') window.switchMode('start'); else location.href = '/beta/start/'; }

  function build() {
    if (document.getElementById('rs-wartung')) return;
    var d = document.createElement('div'); d.id = 'rs-wartung'; d.setAttribute('role', 'status');
    d.innerHTML = '<div class="rsw-card"><div class="rsw-band"></div><div class="rsw-pad"><div class="rsw-ic" aria-hidden="true">\uD83D\uDEA7</div>' +
      '<h2>Rätselheft: Wartungsarbeiten</h2>' +
      '<p>Wir arbeiten gerade am Rätselheft. Deshalb ist es vorübergehend gesperrt.</p>' +
      '<p>Deine bereits erstellten Hefte bleiben erhalten. Alle anderen Rätsel kannst du wie gewohnt spielen und drucken. Schau später gern wieder vorbei.</p>' +
      '<button type="button" class="rsw-btn" id="rsw-go">Zu den Rätseln</button></div></div>';
    view.insertBefore(d, view.firstChild);
    d.querySelector('#rsw-go').onclick = go;
  }

  function adminBar() {
    var b = document.getElementById('rs-wartung-adm');
    if (admin !== true) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('div'); b.id = 'rs-wartung-adm';
      b.innerHTML = '<span id="rsw-t"></span><button type="button" id="rsw-p"></button>';
      view.insertBefore(b, view.firstChild);
      b.querySelector('#rsw-p').onclick = function () { preview = !preview; apply(); };
    }
    /* Die Leiste ist ein Kind von #view-heft und würde in der Vorschau ausgeblendet: dann bliebe kein Weg zurück. Darum steht sie in der Vorschau außerhalb. */
    b.querySelector('#rsw-t').textContent = preview ? '\uD83D\uDEA7 Vorschau: So sehen Nutzer und Beta-Tester das Heft.' : '\uD83D\uDEA7 Wartungsmodus aktiv. Nur du siehst das Heft, alle anderen sehen die Wartungsseite.';
    b.querySelector('#rsw-p').textContent = preview ? 'Vorschau beenden' : 'Vorschau ansehen';
  }

  function apply() {
    view = view || document.getElementById('view-heft'); if (!view) return;
    build();
    var lock = admin !== true || preview;
    view.classList.toggle('rs-wartung', lock);
    adminBar();
    var b = document.getElementById('rs-wartung-adm');
    if (b && lock) view.parentNode.insertBefore(b, view); /* in der Vorschau: Leiste vor die Ansicht, damit sie sichtbar bleibt */
    else if (b && b.parentNode !== view) view.insertBefore(b, view.firstChild);
  }

  function readTok() { try { return JSON.parse(localStorage.getItem(TOK) || 'null'); } catch (e) { return null; } }
  function check(n) {
    var s = readTok(), now = Date.now() / 1000;
    if (!s || !s.access_token) { admin = false; apply(); return; }
    if (s.expires_at && s.expires_at < now + 20 && n < 10) { setTimeout(function () { check(n + 1); }, 1000); return; } /* abgelaufen: warten, bis die App die Sitzung erneuert */
    fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + s.access_token }, body: JSON.stringify({ action: 'check' }) })
      .then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (j) {
        admin = !!(j && j.ok && j.role === 'super');
        try { if (admin) sessionStorage.setItem(CK, String(Date.now())); else sessionStorage.removeItem(CK); } catch (e) {}
        apply();
      })
      .catch(function () { admin = false; apply(); });
  }

  function start() {
    view = document.getElementById('view-heft'); if (!view) return;
    try { var c = +sessionStorage.getItem(CK) || 0; if (c && Date.now() - c < 10 * 6e4) admin = true; } catch (e) {}
    apply();
    var done = false;
    function visible() { return !view.classList.contains('hidden'); }
    function maybeCheck() { if (admin === true && !done) { done = true; check(0); return; } if (!done && visible()) { done = true; check(0); } }
    new MutationObserver(function () { if (!visible() && preview) { preview = false; apply(); } maybeCheck(); }).observe(view, { attributes: true, attributeFilter: ['class'] });
    maybeCheck();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
