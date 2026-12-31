/* Rätsel per QR-Code teilen und empfangen. Alles passiert auf dem Gerät, auch ohne Internet. */
'use strict';
(function () {
  var ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM18 18h3v3h-3zM18 14h3M14 18v3"/></svg>';
  var libs = {};
  function lib(src, name) {
    if (window[name]) return Promise.resolve();
    return libs[name] || (libs[name] = new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { libs[name] = null; s.remove(); no(); }; document.head.appendChild(s); }));
  }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }

  /* Karte in der Mitte, wie die Abfrage beim Abmelden */
  function card(title, onEnd) {
    var m = el('div', 'modal-backdrop rs-confirm'); m.setAttribute('data-open', 'true'); m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', title);
    m.style.cssText = 'z-index:1100;align-items:center;justify-content:center;padding:16px';
    var c = el('div', 'modal-card'); c.style.cssText = 'position:relative;max-width:420px;max-height:90dvh;overflow:auto';
    var x = el('button', 'sc-info-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Schließen');
    var h = el('h2', 'section-title', title); h.style.paddingRight = '44px';
    c.appendChild(x); c.appendChild(h); m.appendChild(c);
    function end() { document.removeEventListener('keydown', key, true); m.remove(); if (onEnd) onEnd(); }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); } }
    x.onclick = end; m.onclick = function (e) { if (e.target === m) end(); };
    document.addEventListener('keydown', key, true); document.body.appendChild(m); x.focus();
    return { body: c, root: m, end: end };
  }

  /* ---------- Teilen ---------- */
  function info() {
    var c = card('QR-Code teilen').body;
    ['Zeige den QR-Code der anderen Person. Sie tippt in Rätslio oben auf das QR-Symbol neben der Schneeflocke und hält die Kamera darauf.',
      'Das geht auch ohne Internet: Das ganze Rätsel steckt im Code. Rätslio muss auf beiden Geräten schon einmal geladen und angemeldet sein.',
      'Geteilt wird nur das Rätsel, ohne Lösung und ohne deinen Fortschritt.'].forEach(function (t) { c.appendChild(el('p', '', t)); });
  }
  function draw(url, canvas) {
    var q;
    try { q = window.qrcode(0, 'M'); q.addData(url); q.make(); } catch (e) { q = window.qrcode(0, 'L'); q.addData(url); q.make(); } /* M liest sich zuverlässiger */
    var n = q.getModuleCount(), s = Math.max(3, Math.floor(900 / (n + 8))), g = canvas.getContext('2d');
    canvas.width = canvas.height = (n + 8) * s;
    g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); g.fillStyle = '#000';
    for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect((k + 4) * s, (r + 4) * s, s, s);
  }
  /* wird vom Teilen-Fenster aufgerufen */
  window.rsQrShare = function (box, url) {
    if (url.indexOf('#rs=') < 0) return;
    var act = box.querySelector('.qr-act'); if (!act) return;
    var b = el('button', 'btn rs-ib'); b.type = 'button'; b.title = 'Per QR-Code teilen'; b.setAttribute('aria-label', b.title); b.innerHTML = ICON;
    var i = el('button', 'sc-info', 'i'); i.type = 'button'; i.setAttribute('aria-label', 'Erklärung zum QR-Code'); i.style.cssText = 'position:absolute;top:-4px;right:-4px;margin:0;z-index:1;background:var(--background)'; i.onclick = info;
    var cv = el('canvas'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'QR-Code des Rätsels'); cv.style.cssText = 'display:none;width:100%;max-width:340px;margin:10px auto 0;border-radius:8px';
    b.onclick = function () {
      if (cv.style.display !== 'none') { cv.style.display = 'none'; return; }
      lib('/beta/js/vendor/qrcode.js', 'qrcode').then(function () { draw(url, cv); cv.style.display = 'block'; cv.scrollIntoView({ block: 'nearest' }); })
        .catch(function () { if (window.rsTopToast) rsTopToast('Der QR-Code konnte nicht erstellt werden.', 'info'); });
    };
    /* neben den anderen Symbolen, vor „Schließen“ */
    var pair = el('span'); pair.style.cssText = 'position:relative;display:inline-flex'; pair.appendChild(b); pair.appendChild(i); act.insertBefore(pair, act.lastElementChild);
    box.insertBefore(cv, act);
  };

  /* ---------- Empfangen ---------- */
  function scan() {
    var stream = null, raf = 0, done = false;
    var k = card('Rätsel empfangen', stop);
    var note = el('p', '', 'Halte die Kamera auf den QR-Code eines Rätsels.');
    var v = el('video'); v.muted = true; v.setAttribute('playsinline', ''); v.style.cssText = 'width:100%;aspect-ratio:1;object-fit:cover;border-radius:12px;background:#000';
    k.body.appendChild(note); k.body.appendChild(v);
    function stop() { done = true; cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); }
    var cv = el('canvas'), g = cv.getContext('2d', { willReadFrequently: true }), t = 0;
    function tick(now) {
      if (done) return;
      if (!k.root.isConnected) return stop();
      raf = requestAnimationFrame(tick);
      if (now - t < 150 || !v.videoWidth) return;
      t = now;
      var f = Math.min(1, 1000 / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * f), h = Math.round(v.videoHeight * f);
      cv.width = w; cv.height = h; g.drawImage(v, 0, 0, w, h);
      var q = window.jsQR(g.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
      if (!q || !q.data) return;
      if (q.data.indexOf('#rs=') < 0 && q.data.indexOf('RS1-') !== 0) { note.textContent = 'Das ist kein Rätsel-QR-Code.'; return; }
      k.end(); shOpenCode(q.data).then(function (ok) { if (window.rsTopToast) rsTopToast(ok ? 'Das geteilte Rätsel wurde geöffnet.' : 'Das Rätsel konnte nicht geöffnet werden.', 'info'); });
    }
    lib('/beta/js/vendor/jsQR.js', 'jsQR').then(function () { return navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } }); })
      .then(function (s) { stream = s; if (done) return stop(); v.srcObject = s; v.play().catch(function () {}); raf = requestAnimationFrame(tick); })
      .catch(function () { v.style.display = 'none'; note.textContent = 'Die Kamera ist nicht verfügbar. Erlaube Rätslio den Kamerazugriff in den Einstellungen deines Geräts oder Browsers.'; });
    document.addEventListener('visibilitychange', function hidden() { if (done) document.removeEventListener('visibilitychange', hidden); else if (document.hidden) { document.removeEventListener('visibilitychange', hidden); k.end(); } });
  }

  /* Knopf oben neben der Schneeflocke */
  var head = document.querySelector('header.site-header .header-controls');
  if (head) {
    var st = el('style'); st.textContent = 'header.site-header .header-controls #btn-open-print{width:40px!important;height:40px!important;min-width:0;min-height:0;padding:0}#rs-qrbtn{width:40px;height:40px;flex:none;padding:8px;border:0;background:none;color:inherit;cursor:pointer}body.rs-login #rs-qrbtn{display:none}@media print{#rs-qrbtn{display:none!important}}';
    document.head.appendChild(st);
    var btn = el('button'); btn.type = 'button'; btn.id = 'rs-qrbtn'; btn.title = 'Rätsel per QR-Code empfangen'; btn.setAttribute('aria-label', btn.title); btn.innerHTML = ICON; btn.onclick = scan;
    var snow = document.getElementById('rs-snowbtn');
    head.insertBefore(btn, snow && snow.parentNode === head ? snow.nextSibling : head.firstChild);
  }
})();
