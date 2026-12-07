/* ======================================================================
   Offline-Nutzung
   Registriert den Service Worker (Datei sw.js liegt im Hauptordner).
   ====================================================================== */

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
}


/* Handy im Querformat: Seite gegendrehen, damit sie immer wie im Hochformat aussieht */
(function () {
  var de = document.documentElement;
  function upd() {
    var a = typeof window.orientation === 'number' ? window.orientation : -((screen.orientation && screen.orientation.angle) || 0);
    var land = window.innerWidth > window.innerHeight && Math.min(screen.width, screen.height) <= 500 && (!window.matchMedia || matchMedia('(pointer: coarse)').matches);
    de.classList.remove('rs-rot', 'rs-rot-r', 'rs-rot-l');
    if (land && (a === 90 || a === -90 || a === 270)) { de.classList.add('rs-rot', a === 90 ? 'rs-rot-l' : 'rs-rot-r'); }
  }
  upd();
  window.addEventListener('resize', upd);
  window.addEventListener('orientationchange', function () { setTimeout(upd, 120); });
})();
