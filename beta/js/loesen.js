/* ======================================================================
   Seite /loesen: QR-Code im Livebild erkennen (jsQR, lokal), Kurzcode eingeben, Lösungen anzeigen.
   Die Lösungen liegen als SVG-Blätter in Supabase (supabase/loesungen.sql, Funktion loesung_holen, öffentlich lesbar).
   ====================================================================== */
(function () {
  'use strict';
  var SB = 'https://dnhjzlnbuqmyqgjxxygx.supabase.co', KEY = 'sb_publishable_BrUErzbAbLbrL2LXEPBiuQ_1ijwQtWQ';
  var ID_RE = /^[2-9A-HJ-NP-Za-km-z]{8}$/, $ = function (i) { return document.getElementById(i); };
  var stream = null, raf = 0, jsqrLoading = null, busy = false, torch = false;
  var ERR = 'Dieser Code/QR-Code ist abgelaufen oder existiert nicht.';

  /* Akzeptiert Link, „ID-Q4h8-dT5s“, „Q4h8-dT5s“ oder „Q4h8dT5s“ */
  function parse(raw, needLink) {
    var s = String(raw || '').trim(), m = /\/loesen\/(?:\?id=)?([^\s?#]+)/.exec(s);
    if (m) s = m[1]; else if (needLink && !/^(ID-)?[A-Za-z0-9]{4}-?[A-Za-z0-9]{4}$/.test(s)) return null;
    try { s = decodeURIComponent(s); } catch (e) {}
    s = s.replace(/^ID-/, '').replace(/[-\s]/g, '');
    return ID_RE.test(s) ? s : null;
  }
  function msg(t, kind) { var el = $('ls-msg'); if (!el) return; el.className = 'feedback-banner ' + (kind || 'info') + (t ? '' : ' hidden'); el.textContent = t || ''; }
  function loggedIn() { return !document.documentElement.classList.contains('rs-anon-support'); }
  function syncCode() { var w = $('ls-code-wrap'); if (w) w.classList.toggle('hidden', !loggedIn()); }

  function fetchSheets(id) {
    return fetch(SB + '/rest/v1/rpc/loesung_holen', { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_id: id }) })
      .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); });
  }
  function show(id) {
    if (busy) return; busy = true; msg('Lösungen werden geladen …', 'info');
    fetchSheets(id).then(function (rows) {
      busy = false;
      if (!rows || !rows.length || !rows[0].daten) { render(null); msg(ERR, 'warning'); return; }
      var svgs = null, dd = rows[0].daten; try { svgs = dd.heft ? window.rsHeftSolutions(dd) : [window.hvSheet(dd, 'sheet2')]; } catch (e) {}
      if (!svgs || !svgs.length || !svgs[0]) { render(null); msg('Die Lösungen konnten nicht angezeigt werden.', 'error'); return; }
      msg(''); render({ svgs: svgs, heft: !!dd.heft, ablauf: rows[0].ablauf });
    }).catch(function () { busy = false; render(null); msg(navigator.onLine === false ? 'Keine Verbindung. Zum Anzeigen der Lösungen brauchst du Internet.' : 'Die Lösungen konnten nicht geladen werden. Bitte versuche es gleich noch einmal.', 'error'); });
  }
  function render(row) {
    var res = $('ls-result'), box = $('ls-sheets'); if (!res || !box) return;
    box.innerHTML = '';
    if (!row) { res.classList.add('hidden'); return; }
    var d = /^(\d{4})-(\d{2})-(\d{2})/.exec(row.ablauf || '');
    $('ls-result-note').textContent = 'Lösungen aller Rätsel auf deinem ' + (row.heft ? 'Heft' : 'Blatt') + (d ? '. Abrufbar bis ' + d[3] + '.' + d[2] + '.' + d[1] + '.' : '.');
    row.svgs.forEach(function (svg, i) {
      var img = new Image(); /* als Bild laden: Skripte im SVG werden nie ausgeführt */
      img.className = 'ls-sheet'; img.alt = 'Lösungsseite' + (row.svgs.length > 1 ? ' ' + (i + 1) : '');
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(String(svg));
      box.appendChild(img);
    });
    res.classList.remove('hidden');
    try { res.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
  }

  /* ---------- Kamera ---------- */
  function loadJsQR() {
    if (window.rsQrDecode) return window.rsQrDecode.load();
    if (!jsqrLoading) jsqrLoading = new Promise(function (ok, no) { var s = document.createElement('script'); s.src = '/beta/js/qr-decode.js'; s.onload = ok; s.onerror = function () { jsqrLoading = null; s.remove(); no(new Error('jsqr')); }; document.head.appendChild(s); });
    return jsqrLoading.then(function () { return window.rsQrDecode.load(); });
  }
  /* Taschenlampe: Knopf nur, wenn die laufende Kamera ein Licht meldet. Den Zustand selbst merken (getSettings ist in manchen iOS-Versionen veraltet). */
  function track() { return stream && stream.getVideoTracks()[0]; }
  function syncTorch() {
    var b = $('ls-torch-btn'), t = track(), can = false; if (!b) return;
    try { can = !!(t && t.getCapabilities && t.getCapabilities().torch); } catch (e) {}
    b.classList.toggle('hidden', !can);
    var label = torch ? 'Taschenlampe aus' : 'Taschenlampe an'; b.setAttribute('aria-label', label); b.setAttribute('title', label); b.setAttribute('aria-pressed', String(torch));
  }
  /* Knopf sofort umschalten, das Licht folgt; Befehle nacheinander, damit schnelles Tippen nichts durcheinanderbringt */
  var torchQueue = Promise.resolve();
  function toggleTorch() {
    var t = track(), on = !torch; if (!t) return;
    torch = on; syncTorch();
    torchQueue = torchQueue.then(function () { return new Promise(function (ok) { requestAnimationFrame(function () { requestAnimationFrame(ok); }); }); }) /* erst die Animation starten, dann das Licht schalten */
      .then(function () { return t.applyConstraints({ advanced: [{ torch: on }] }); })
      .catch(function () { if (t === track() && torch === on) { torch = !on; syncTorch(); msg('Die Taschenlampe konnte nicht geschaltet werden.', 'warning'); } });
  }
  /* wanted: Kamera läuft oder startet gerade; der Knopf zeigt das sofort an */
  var wanted = false, run = 0;
  function syncCam() {
    var b = $('ls-cam-btn'); if (!b) return;
    var label = wanted ? 'Kamera stoppen' : 'Kamera starten';
    b.setAttribute('aria-pressed', String(wanted)); b.setAttribute('aria-label', label); b.setAttribute('title', label);
  }
  function stopCam() {
    wanted = false; run++; syncCam();
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
    torch = false; syncTorch(); /* mit der Kamera geht auch das Licht aus */
    var v = $('ls-video'), i = $('ls-cam-idle');
    if (v) { v.srcObject = null; v.classList.add('hidden'); } if (i) i.classList.remove('hidden');
  }
  function startCam() {
    if (wanted) { stopCam(); msg(''); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg('Dieses Gerät oder dieser Browser erlaubt keinen Kamerazugriff. Gib stattdessen den Kurzcode ein.', 'warning'); return; }
    wanted = true; syncCam(); var mine = ++run;
    msg('Kamera wird gestartet …', 'info');
    Promise.all([loadJsQR(), navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false })]).then(function (r) {
      if (mine !== run) { r[1].getTracks().forEach(function (t) { t.stop(); }); return; } /* inzwischen abgebrochen */
      stream = r[1]; var v = $('ls-video'); v.srcObject = stream; v.setAttribute('playsinline', 'true'); v.muted = true;
      return v.play();
    }).then(function () {
      if (mine !== run) return;
      $('ls-video').classList.remove('hidden'); $('ls-cam-idle').classList.add('hidden'); 
      msg('Halte den QR-Code ins Bild.', 'info'); loop(0);
      syncTorch(); setTimeout(syncTorch, 600); /* manche Geräte melden das Licht erst kurz nach dem Start */
    }).catch(function (e) {
      if (mine !== run) return;
      stopCam();
      msg(e && e.name === 'NotAllowedError' ? 'Der Kamerazugriff wurde nicht erlaubt. Erlaube ihn in den Browser-Einstellungen oder gib den Kurzcode ein.' : 'Die Kamera konnte nicht gestartet werden. Gib stattdessen den Kurzcode ein.', 'warning');
    });
  }
  function handle(text) {
    var c = window.rsQrCards.classify(text), id = c.kind === 'loesung' && parse(c.id, false);
    msg('');
    if (id) show(id); else window.rsQrCards.show(c, text);
  }
  function loop(last) {
    raf = requestAnimationFrame(function (now) {
      if (!stream) return;
      var v = $('ls-video');
      if (now - last > 120 && v.readyState >= 2 && v.videoWidth) {
        var cv = $('ls-canvas'), sc = Math.min(1, 720 / v.videoWidth), w = Math.round(v.videoWidth * sc), h = Math.round(v.videoHeight * sc), mine = run;
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        var cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(v, 0, 0, w, h);
        window.rsQrDecode.read(cx.getImageData(0, 0, w, h)).then(function (text) {
          if (mine !== run || !stream) return; /* Kamera inzwischen gestoppt */
          if (text) {
            stopCam(); handle(text);
            return;
          }
          loop(now);
        });
        return;
      }
      loop(last);
    });
  }

  /* für die Karte im Fenster „Rätsel empfangen“ */
  window.rsLoesenInfo = fetchSheets;
  window.rsLoesenOpen = function (id) { window.switchMode('loesen'); show(id); };

  function init() {
    if (!$('view-loesen')) return;
    syncCode();
    $('ls-cam-btn').addEventListener('click', startCam);
    $('ls-torch-btn').addEventListener('click', toggleTorch);
    var torchBtn = $('ls-torch-btn');
    torchBtn.parentNode.insertBefore(window.rsQrImageButton(torchBtn, function () { stopCam(); msg('Das Bild wird geprüft …', 'info'); }, function (text, error) {
      if (error) msg(error, 'warning'); else handle(text);
    }), torchBtn.nextSibling);
    function byCode() {
      if (!loggedIn()) { msg('Die Eingabe des Kurzcodes ist nur angemeldet möglich. Scanne den QR-Code oder melde dich an.', 'warning'); return; }
      var id = parse($('ls-code').value, false);
      if (!id) { render(null); msg(ERR, 'warning'); return; }
      show(id);
    }
    $('ls-code-btn').addEventListener('click', byCode);
    $('ls-code').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); byCode(); } });
    var osw = window.switchMode;
    window.switchMode = function (m) { if (m !== 'loesen') stopCam(); else syncCode(); return osw.apply(this, arguments); };
    document.addEventListener('visibilitychange', function () { if (document.hidden) stopCam(); });
    var q = null; try { q = new URLSearchParams(location.search).get('id'); } catch (e) {}
    if (q && /^\/beta\/loesen\/?/.test(location.pathname)) { var id = parse(q, false); if (id) show(id); else msg(ERR, 'warning'); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
