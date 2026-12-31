/* QR-Codes in einem eigenen Thread erkennen, damit Animationen (Schnee) bei laufender Kamera nicht ruckeln.
   Ohne Worker läuft jsQR wie bisher direkt auf der Seite. */
'use strict';
(function () {
  var worker = null, waiting = null, ready = null;
  function script() {
    return new Promise(function (ok, no) {
      if (window.jsQR) return ok();
      var s = document.createElement('script'); s.src = '/beta/js/vendor/jsQR.js'; s.onload = ok; s.onerror = function () { s.remove(); no(new Error('jsqr')); }; document.head.appendChild(s);
    });
  }
  function direct(img) { var q = window.jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' }); return q && q.data || ''; }
  /* Worker starten; meldet er sich nicht, gilt der direkte Weg */
  function load() {
    if (!ready) ready = new Promise(function (ok, no) {
      var w;
      function fallback() { if (w) w.terminate(); worker = null; script().then(function () { if (waiting) { var c = waiting; waiting = null; c(''); } ok(); }, function (e) { ready = null; no(e); }); }
      try { w = new Worker('/beta/js/qr-worker.js'); } catch (e) { return fallback(); }
      var timer = setTimeout(fallback, 8000);
      w.onmessage = function (e) {
        if (e.data.ready) { clearTimeout(timer); worker = w; return ok(); }
        if (waiting) { var c = waiting; waiting = null; c(e.data.text); }
      };
      w.onerror = function () { clearTimeout(timer); fallback(); };
    });
    return ready;
  }
  /* liefert den Text des QR-Codes oder '' */
  function read(img) {
    if (!worker) return Promise.resolve(window.jsQR ? direct(img) : '');
    if (waiting) return Promise.resolve('');
    return new Promise(function (ok) { waiting = ok; worker.postMessage({ data: img.data, width: img.width, height: img.height }, [img.data.buffer]); });
  }
  window.rsQrDecode = { load: load, read: read };
})();
