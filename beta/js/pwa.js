/* ======================================================================
   Offline-Nutzung
   Registriert den Service Worker (Datei sw.js liegt im Hauptordner).
   ====================================================================== */

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
}


/* Handy im Querformat: schwindeliges Maskottchen mit Hinweis, das Gerät zu drehen */
(function () {
  var de = document.documentElement;
  function build() {
    if (document.getElementById('rs-turn')) return;
    var d = document.createElement('div'); d.id = 'rs-turn'; d.setAttribute('role', 'alert');
    d.innerHTML = '<svg viewBox="0 0 140 180" aria-hidden="true"><defs><radialGradient id="rsturn-g" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#f0b690"/><stop offset="1" stop-color="#d9946e"/></radialGradient></defs><ellipse class="gs" cx="70" cy="172" rx="30" ry="5"/><g class="sway"><path class="hk" d="M38 38C38 16 54 6 70 6C86 6 100 17 100 33C100 52 82 58 74 68C70 74 70 80 70 88"/><circle cx="70" cy="128" r="38" fill="url(#rsturn-g)"/><ellipse cx="54" cy="108" rx="10" ry="5" fill="#fff" opacity=".35"/><circle cx="58" cy="124" r="9" fill="#fff"/><circle cx="82" cy="124" r="9" fill="#fff"/><g class="spin" style="transform-origin:58px 124px"><circle class="pup" cx="62" cy="124" r="4.5"/></g><g class="spin" style="transform-origin:82px 124px"><circle class="pup" cx="86" cy="124" r="4.5"/></g><path class="m" d="M56 146q4-6 8 0t8 0t8 0t8 0"/></g></svg><div class="t">Bitte drehe dein Handy</div><div class="s">Rätslio gibt es nur im Hochformat.</div>';
    de.appendChild(d);
  }
  function upd() {
    var land = window.innerWidth > window.innerHeight && Math.min(screen.width, screen.height) <= 500 && (!window.matchMedia || matchMedia('(pointer: coarse)').matches);
    if (land) build();
    de.classList.toggle('rs-rot', !!land);
  }
  upd();
  document.addEventListener('DOMContentLoaded', upd);
  window.addEventListener('resize', upd);
  window.addEventListener('orientationchange', function () { setTimeout(upd, 120); });
})();


/* Computer und Tablets: Hinweis, dass Rätslio für Handys gemacht ist, mit Knopf „Trotzdem fortfahren“ (pro Sitzung einmal) */
(function () {
  var KEY = 'rs_desktop_ok';
  function ok() { try { return sessionStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function isDesktop() {
    /* alles außer Handys: Computer (Maus/Trackpad) und Tablets (Touch, kürzere Bildschirmseite ab 600 px) */
    try { var sh = Math.min(screen.width, screen.height), lg = Math.max(screen.width, screen.height), touch = matchMedia('(pointer: coarse)').matches; return touch ? sh >= 600 : (matchMedia('(hover: hover) and (pointer: fine)').matches && lg > 700); } catch (e) { return false; }
  }
  function show() {
    if (document.getElementById('rs-desktop') || ok() || !isDesktop()) return;
    var dark = document.documentElement.getAttribute('data-theme') === 'dark' || (document.documentElement.getAttribute('data-theme') !== 'light' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    var d = document.createElement('div'); d.id = 'rs-desktop'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'rs-desktop-h');
    d.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;font-family:inherit;background:' + (dark ? '#1c2023' : '#f5f6f5') + ';color:' + (dark ? '#e3e6e8' : '#23272a');
    d.innerHTML = '<img src="/beta/logo-icon.svg" alt="" width="72" height="72" style="margin-bottom:20px">' +
      '<h1 id="rs-desktop-h" style="margin:0 0 10px;font-size:1.5rem;line-height:1.25">Rätslio ist nicht für Computer und Tablets optimiert</h1>' +
      '<p style="margin:0 0 24px;max-width:420px;line-height:1.5;opacity:.85">Rätslio ist für Handys gemacht und am Handy am besten nutzbar. Am Computer oder Tablet wird alles wie am Handy angezeigt, mit leerem Platz an den Seiten.</p>' +
      '<button type="button" id="rs-desktop-go" style="min-height:44px;padding:0 24px;border:0;border-radius:999px;background:#3c5a6e;color:#fff;font:inherit;font-weight:600;cursor:pointer">Trotzdem fortfahren</button>';
    document.documentElement.appendChild(d);
    var b = d.querySelector('button');
    b.onclick = function () { try { sessionStorage.setItem(KEY, '1'); } catch (e) {} d.remove(); };
    try { b.focus(); } catch (e) {}
  }
  show(); document.addEventListener('DOMContentLoaded', show);
})();

/* iPhone/iPad, Home-Bildschirm-App: keine neuen Verlaufseinträge, damit Wischen vom Rand nicht zurückspringt. Android bleibt unverändert. */
(function () {
  if (window.navigator.standalone !== true) return;
  history.pushState = function (s, t, u) { history.replaceState(s, t, u); };
  window.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || a.hasAttribute('download') || (a.target && a.target !== '_self') || a.origin !== location.origin) return;
    e.preventDefault(); location.replace(a.href);
  });
})();
