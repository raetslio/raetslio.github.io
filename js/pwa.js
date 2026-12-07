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
    if (document.getElementById('rs-turn') || !document.body) return;
    var d = document.createElement('div'); d.id = 'rs-turn'; d.setAttribute('role', 'alert');
    d.innerHTML = '<svg viewBox="0 0 140 180" aria-hidden="true"><defs><radialGradient id="rsturn-g" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#f0b690"/><stop offset="1" stop-color="#d9946e"/></radialGradient></defs><ellipse class="gs" cx="70" cy="172" rx="30" ry="5"/><g class="sway"><path class="hk" d="M38 38C38 16 54 6 70 6C86 6 100 17 100 33C100 52 82 58 74 68C70 74 70 80 70 88"/><circle cx="70" cy="128" r="38" fill="url(#rsturn-g)"/><ellipse cx="54" cy="108" rx="10" ry="5" fill="#fff" opacity=".35"/><circle cx="58" cy="124" r="9" fill="#fff"/><circle cx="82" cy="124" r="9" fill="#fff"/><g class="spin" style="transform-origin:58px 124px"><circle class="pup" cx="62" cy="124" r="4.5"/></g><g class="spin" style="transform-origin:82px 124px"><circle class="pup" cx="86" cy="124" r="4.5"/></g><path class="m" d="M56 146q4-6 8 0t8 0t8 0t8 0"/></g></svg><div class="t">Bitte drehe dein Handy</div><div class="s">Rätslio gibt es nur im Hochformat.</div>';
    document.body.appendChild(d);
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
