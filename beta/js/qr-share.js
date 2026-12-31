/* Rätsel per QR-Code teilen und empfangen. Alles passiert auf dem Gerät, auch ohne Internet. */
'use strict';
(function () {
  var ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM17.5 14v7M14 17.5h7"/></svg>';
  /* Empfangen: wie das Symbol von „Lösen“, unten rechts Plus statt Haken */
  var RECV_ICON = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3"/><rect x="7" y="7" width="4" height="4" rx=".6"/><rect x="13" y="7" width="4" height="4" rx=".6"/><rect x="7" y="13" width="4" height="4" rx=".6"/><path d="M15.5 13v5M13 15.5h5"/></svg>';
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

  /* ---------- Gescannte Codes einordnen und Karten dazu (auch für „Lösen“) ---------- */
  function ownLink(t) { try { var u = new URL(t); return /^https?:$/.test(u.protocol) && (u.host === 'raetslio.github.io' || u.host === location.host) ? u : null; } catch (e) { return null; } }
  function classify(text) {
    var t = String(text || '').trim(), u = ownLink(t), m;
    if (t.indexOf('RS1-') === 0 || (u && u.hash.indexOf('#rs=') === 0)) return { kind: 'raetsel' };
    m = u ? /\/loesen\/(?:\?id=)?(?:ID-)?([A-Za-z0-9]{4})-?([A-Za-z0-9]{4})\/?$/.exec(u.pathname + u.search) : /^(?:ID-)?([A-Za-z0-9]{4})-([A-Za-z0-9]{4})$/.exec(t);
    if (m) return { kind: 'loesung', id: m[1] + m[2] };
    if (/^RSQR1:[0-9a-f]{64}$/.test(t)) return { kind: 'anmeldung' };
    return { kind: u ? 'raetslio' : 'fremd' };
  }
  function para(body, text) { var p = el('p', '', text); body.appendChild(p); return p; }
  function actions(body, node) { var a = el('div', 'rs-confirm-actions'); a.appendChild(node); body.appendChild(a); }
  function button(text, fn) { var b = el('button', 'btn btn-primary', text); b.type = 'button'; b.onclick = fn; return b; }
  function linkCard(title, note, text) {
    var k = card(title); para(k.body, note);
    var url = /^www\.[^\s]+$/i.test(text) ? 'https://' + text : text, p = para(k.body, text);
    p.style.cssText = 'overflow-wrap:anywhere;word-break:break-word;user-select:text';
    if (!/^https?:\/\/[^\s]+$/i.test(url)) return; /* nur Web-Adressen sind zum Öffnen erlaubt */
    var a = el('a', 'btn btn-primary', 'Link öffnen'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.style.textDecoration = 'none';
    actions(k.body, a);
  }
  function raetselCard(text) {
    shDecode(text).then(function (o) {
      var k = card('Rätslio-Rätsel erkannt');
      para(k.body, 'Ein QR-Code eines Rätslio-Rätsels wurde gescannt.');
      para(k.body, 'Rätselart: ' + (TYPE_LABEL[o.type] || o.type));
      actions(k.body, button('Rätsel öffnen', function () { k.end(); shOpenCode(text).then(function (ok) { if (window.rsTopToast) rsTopToast(ok ? 'Das geteilte Rätsel wurde geöffnet.' : 'Das Rätsel konnte nicht geöffnet werden.', 'info'); }); }));
    }).catch(function (e) { para(card('Rätslio-Rätsel erkannt').body, 'Das Rätsel konnte nicht gelesen werden: ' + e.message); });
  }
  function show(c, text) {
    if (c.kind === 'raetsel') return raetselCard(text);
    if (c.kind === 'anmeldung') return void para(card('Anmelde-Code erkannt').body, 'Das ist ein Anmelde-QR-Code von Rätslio. Er funktioniert nur auf der Anmeldeseite unter „Mit QR-Code anmelden“.');
    if (c.kind === 'raetslio') return linkCard('Rätslio-Link erkannt', 'Ein QR-Code mit einem Link zu Rätslio wurde gescannt.', String(text).trim());
    linkCard('Fremder QR-Code', 'Ein QR-Code, der nicht zu Rätslio gehört, wurde erkannt.', String(text).trim());
  }
  window.rsQrCards = { classify: classify, show: show };

  /* „Empfangen“ hat einen Lösungs-Code erkannt: erst nachsehen, ob er zu einem Blatt oder Heft gehört */
  function loesungCard(id) {
    var k = card('Lösungen erkannt'), p = para(k.body, 'Der QR-Code wird geprüft …');
    function offer(what) {
      p.textContent = 'Ein QR-Code der Lösungen ' + what + ' wurde gescannt. Möchtest du die Lösungen öffnen?';
      actions(k.body, button('Lösungen öffnen', function () { k.end(); window.rsLoesenOpen(id); }));
    }
    window.rsLoesenInfo(id).then(function (rows) {
      if (!rows || !rows.length || !rows[0].daten) p.textContent = 'Dieser Code/QR-Code ist abgelaufen oder existiert nicht.';
      else offer(rows[0].daten.heft ? 'eines Rätslio-Heftes' : 'eines Rätslio-Blattes');
    }).catch(function () { offer('von Rätslio'); }); /* ohne Internet ist die Art unbekannt */
  }

  /* ---------- QR-Code aus einem Bild lesen (auch für „Lösen“) ---------- */
  var picking = false;
  function readImage(file) {
    return lib('/beta/js/qr-decode.js', 'rsQrDecode').then(function () { return window.rsQrDecode.load(); }).then(function () {
      return new Promise(function (ok, no) {
        var url = URL.createObjectURL(file), img = new Image();
        img.onload = function () { URL.revokeObjectURL(url); ok(img); };
        img.onerror = function () { URL.revokeObjectURL(url); no(); };
        img.src = url;
      });
    }).then(function (img) {
      var sizes = [1000, 600, 1800]; /* große Fotos in mehreren Größen versuchen */
      return (function next(i) {
        if (i >= sizes.length) return '';
        var f = Math.min(1, sizes[i] / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * f)), h = Math.max(1, Math.round(img.height * f));
        var cv = el('canvas'); cv.width = w; cv.height = h;
        var g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
        return window.rsQrDecode.read(g.getImageData(0, 0, w, h)).then(function (t) { return t || next(i + 1); });
      })(0);
    });
  }
  /* runder Knopf wie die Taschenlampe; before läuft, sobald ein Bild gewählt ist (Kamera stoppen) */
  function imageButton(model, before, done) {
    var b = model.cloneNode(false); b.removeAttribute('id'); b.removeAttribute('aria-pressed'); b.classList.remove('hidden'); b.type = 'button';
    b.title = 'Bild mit QR-Code auswählen'; b.setAttribute('aria-label', b.title);
    b.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4M7 9l5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/></svg>';
    b.onclick = function () {
      var i = el('input'); i.type = 'file'; i.accept = 'image/*'; i.style.display = 'none';
      picking = true;
      i.addEventListener('cancel', function () { picking = false; i.remove(); });
      i.onchange = function () {
        var file = i.files && i.files[0]; picking = false; i.remove(); if (!file) return;
        before();
        readImage(file).then(function (t) { done(t, t ? '' : 'In diesem Bild wurde kein QR-Code gefunden.'); }, function () { done('', 'Das Bild konnte nicht gelesen werden.'); });
      };
      document.body.appendChild(i); i.click();
    };
    return b;
  }
  window.rsQrImageButton = imageButton;

  /* ---------- Empfangen ---------- */
  function scan() {
    var stream = null, raf = 0, done = false, run = 0, wanted = false, torch = false, t = 0, busy = false;
    var k = card('Rätsel empfangen', close);
    var note = el('p', '', '');
    var box = el('div', 'ls-cam'); box.style.aspectRatio = '1';
    var v = el('video', 'hidden'); v.muted = true; v.setAttribute('playsinline', '');
    var idle = el('div', 'ls-cam-idle', 'Hier erscheint das Kamerabild.');
    box.appendChild(v); box.appendChild(idle);
    k.body.appendChild(note); k.body.appendChild(box);
    /* dieselben Knöpfe wie auf der Seite „Lösen“ */
    function copy(id) { var o = document.getElementById(id); if (!o) return el('button'); var n = o.cloneNode(true); n.removeAttribute('id'); return n; }
    var row = el('div', 'ls-row'), camBtn = copy('ls-cam-btn'), torchBtn = copy('ls-torch-btn');
    row.appendChild(camBtn); row.appendChild(torchBtn);
    row.appendChild(imageButton(torchBtn, function () { stopCam(); note.textContent = 'Das Bild wird geprüft …'; }, function (text, error) {
      if (done) return;
      if (error) note.textContent = error; else handle(text);
    }));
    k.body.appendChild(row);
    function handle(text) {
      var c = classify(text);
      if (c.kind !== 'raetsel') { k.end(); if (c.kind === 'loesung') loesungCard(c.id); else show(c, text); return; }
      k.end(); shOpenCode(text).then(function (ok) { if (window.rsTopToast) rsTopToast(ok ? 'Das geteilte Rätsel wurde geöffnet.' : 'Das Rätsel konnte nicht geöffnet werden.', 'info'); });
    }
    function label(b, text, on) { b.setAttribute('aria-label', text); b.title = text; b.setAttribute('aria-pressed', String(on)); }
    function track() { return stream && stream.getVideoTracks()[0]; }
    function syncTorch() {
      var tr = track(), can = false;
      try { can = !!(tr && tr.getCapabilities && tr.getCapabilities().torch); } catch (e) {}
      torchBtn.classList.toggle('hidden', !can); label(torchBtn, torch ? 'Taschenlampe aus' : 'Taschenlampe an', torch);
    }
    var torchQueue = Promise.resolve();
    torchBtn.onclick = function () {
      var tr = track(), on = !torch; if (!tr) return;
      torch = on; syncTorch();
      torchQueue = torchQueue.then(function () { return new Promise(function (ok) { requestAnimationFrame(function () { requestAnimationFrame(ok); }); }); })
        .then(function () { return tr.applyConstraints({ advanced: [{ torch: on }] }); })
        .catch(function () { if (tr === track() && torch === on) { torch = !on; syncTorch(); note.textContent = 'Die Taschenlampe konnte nicht geschaltet werden.'; } });
    };
    function stopCam() {
      wanted = false; run++; cancelAnimationFrame(raf); busy = false;
      if (stream) stream.getTracks().forEach(function (x) { x.stop(); });
      stream = null; torch = false; syncTorch(); label(camBtn, 'Kamera starten', false);
      v.srcObject = null; v.classList.add('hidden'); idle.classList.remove('hidden');
    }
    function fail() { stopCam(); note.textContent = 'Die Kamera ist nicht verfügbar. Erlaube Rätslio den Kamerazugriff in den Einstellungen deines Geräts oder Browsers.'; }
    function startCam() {
      wanted = true; var mine = ++run; label(camBtn, 'Kamera stoppen', true);
      note.textContent = 'Halte die Kamera auf den QR-Code eines Rätsels.';
      lib('/beta/js/qr-decode.js', 'rsQrDecode').then(function () { return window.rsQrDecode.load(); })
        .then(function () { if (mine === run) return navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } }); })
        .then(function (s) {
          if (!s) return;
          if (mine !== run || done) { s.getTracks().forEach(function (x) { x.stop(); }); return; }
          stream = s; v.srcObject = s; v.classList.remove('hidden'); idle.classList.add('hidden'); v.play().catch(function () {});
          syncTorch(); setTimeout(syncTorch, 600); raf = requestAnimationFrame(tick);
        }).catch(function () { if (mine === run) fail(); });
    }
    camBtn.onclick = function () { if (wanted) { stopCam(); note.textContent = ''; } else startCam(); };
    function close() { done = true; stopCam(); }
    var cv = el('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
    function tick(now) {
      if (done || !stream) return;
      if (!k.root.isConnected) return close();
      raf = requestAnimationFrame(tick);
      if (busy || now - t < 150 || !v.videoWidth) return;
      t = now; busy = true;
      var f = Math.min(1, 1000 / Math.max(v.videoWidth, v.videoHeight)), w = Math.round(v.videoWidth * f), h = Math.round(v.videoHeight * f), mine = run;
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      g.drawImage(v, 0, 0, w, h);
      window.rsQrDecode.read(g.getImageData(0, 0, w, h)).then(function (text) {
        if (mine !== run || done) return;
        busy = false;
        if (!text) return;
        handle(text);
      });
    }
    syncTorch(); startCam();
    document.addEventListener('visibilitychange', function hidden() { if (done) document.removeEventListener('visibilitychange', hidden); else if (document.hidden && !picking) { document.removeEventListener('visibilitychange', hidden); k.end(); } });
  }

  /* Knopf oben neben der Schneeflocke */
  var head = document.querySelector('header.site-header .header-controls');
  if (head) {
    var st = el('style'); st.textContent = 'header.site-header .header-controls #btn-open-print{width:40px!important;height:40px!important;min-width:0;min-height:0;padding:0}#rs-qrbtn{width:40px;height:40px;flex:none;padding:8px;border:0;background:none;color:inherit;cursor:pointer}body.rs-login #rs-qrbtn{display:none}@media print{#rs-qrbtn{display:none!important}}';
    document.head.appendChild(st);
    var btn = el('button'); btn.type = 'button'; btn.id = 'rs-qrbtn'; btn.title = 'Rätsel per QR-Code empfangen'; btn.setAttribute('aria-label', btn.title); btn.innerHTML = RECV_ICON; btn.onclick = scan;
    var snow = document.getElementById('rs-snowbtn');
    head.insertBefore(btn, snow && snow.parentNode === head ? snow.nextSibling : head.firstChild);
  }
})();
