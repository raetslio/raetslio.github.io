
  /* ---------- Anmeldung mit QR-Code (Funktion "twofa", supabase/qr_login.sql) ---------- */
  var qrSt = null, qrCur = null, qrTimer = 0, qrBusy = false, qrCam = null;
  var QR_ICON = '<svg class="icon-svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2"/></svg>';
  function qrScript(src, name) {
    if (window[name]) return Promise.resolve();
    return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { s.remove(); no(new Error(name)); }; document.head.appendChild(s); });
  }
  async function qrLoad() {
    if (!user) return;
    if (acctTab !== '') qrDrop();
    if (!qrSt || qrSt.uid !== user.id) {
      var id = user.id, r = await tfCall('qrstate'); if (!user || user.id !== id) return;
      if (r.ok) qrSt = { uid: id, on: !!r.on, has2fa: !!r.has2fa }; else qrSt = null;
    }
    qrDraw();
  }
  function qrDraw() {
    var m = $('acct-qrm');
    if (m) m.innerHTML = '<span style="display:inline-flex;align-items:center;gap:8px;font-weight:600">' + QR_ICON + 'QR-Code</span><p class="muted-note">' +
      (!qrSt ? 'Gerade nicht verfügbar.' : qrSt.on ? 'Aktiv. Oben in den Einstellungen kannst du einen QR-Code erzeugen und mit einem anderen Gerät scannen.' : 'Melde ein anderes Gerät an, indem du dort einen QR-Code von diesem Gerät scannst.') + '</p>' +
      (qrSt ? '<button type="button" class="btn btn-sm" onclick="RSAUTH.qrToggle(' + !qrSt.on + ')">' + (qrSt.on ? 'Deaktivieren' : 'Aktivieren') + '</button>' : '');
    var box = $('acct-qr'); if (!box) return;
    var show = !!(user && qrSt && qrSt.on && acctTab === '');
    box.hidden = !show;
    if (!show) { box.innerHTML = ''; return; }
    if (qrCur && box.querySelector('img')) return; /* laufenden Code nicht neu zeichnen */
    box.innerHTML = '<div class="panel-subblock" style="text-align:center"><span class="label">Anderes Gerät anmelden</span>' +
      '<button type="button" class="btn btn-primary" onclick="RSAUTH.qrNew()">QR-Code erzeugen</button></div>';
  }
  function qrDrop() {
    clearInterval(qrTimer); qrTimer = 0;
    var c = qrCur; qrCur = null; if (!c) return;
    qrDraw(); /* „Erzeugen“-Knopf wiederherstellen */
    tfCall('qrcancel', { id: c.id });
  }
  function qrEnd(text, kind) { clearInterval(qrTimer); qrTimer = 0; qrCur = null; qrDraw(); msg(text, kind); }
  function qrLeft() { var s = Math.max(0, Math.ceil((qrCur.until - Date.now()) / 1000)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function qrTick() {
    var box = $('acct-qr'), c = qrCur; if (!c) return;
    if (!box || !box.offsetParent || acctTab !== '') { qrDrop(); return; } /* Einstellungen verlassen: Code verfällt */
    var t = $('acct-qr-time'); if (t) t.textContent = qrLeft();
    if (Date.now() >= c.until) { qrEnd('Der QR-Code ist abgelaufen. Erzeuge einen neuen.', 'info'); return; }
    if (++c.n % 2 || c.asking) return;
    c.asking = true;
    tfCall('qrstatus', { id: c.id }).then(function (r) {
      c.asking = false; if (qrCur !== c || !r.ok) return;
      if (r.status === 'used') qrEnd('Der QR-Code wurde gescannt. Das andere Gerät wird angemeldet.', 'success');
      else if (r.status !== 'pending') qrEnd('Dieser QR-Code ist nicht mehr gültig.', 'info');
    });
  }
  function qrStopCam() {
    var c = qrCam; qrCam = null; if (!c) return;
    cancelAnimationFrame(c.raf); if (c.stream) c.stream.getTracks().forEach(function (t) { t.stop(); }); c.el.remove();
  }
  async function qrRedeem(code) {
    msg('Anmeldung läuft …', 'info');
    var r = await tfCall('qrlogin', { code: code });
    if (!r.ok || !r.tokens) { msg(r.error || 'Die Anmeldung ist fehlgeschlagen.', 'error'); return; }
    try { localStorage.removeItem('rs_pw_email'); sessionStorage.removeItem('rs_no_autopk'); } catch (e) {}
    markFresh();
    var s = await tfApply(r.tokens);
    if (!s) { msg('Die Anmeldung ist fehlgeschlagen. Bitte versuche es mit einem neuen QR-Code.', 'error'); return; }
    loggedIn(s); msg('Angemeldet.', 'success'); sync();
  }
  window.addEventListener('pagehide', function () { qrDrop(); qrStopCam(); });
  Object.assign(window.RSAUTH, {
    qrToggle: async function (on) {
      if (qrBusy) return; qrBusy = true;
      try {
        if (on && qrSt && qrSt.has2fa && !(await rsConfirm('Das bringt Sicherheitsrisiken mit sich: Bei der Anmeldung per QR-Code wird deine Zwei-Faktor-Anmeldung nicht abgefragt. Wer deinen QR-Code scannt, ist sofort in deinem Konto. Zeige ihn niemandem.', { title: 'Sicherheitshinweis', ok: 'Trotzdem aktivieren', danger: true }))) return;
        if (on && !(await reauth('Zum Aktivieren der Anmeldung mit QR-Code brauchen wir noch einmal deine Bestätigung.'))) return;
        var r = await tfCall('qrset', { on: on });
        if (!r.ok) { if (on) reauthAt = 0; msg(r.error || 'Fehlgeschlagen.', 'error'); return; }
        if (r.tokens) await tfApply(r.tokens);
        if (!on) qrDrop();
        if (qrSt) qrSt.on = !!r.on;
        qrDraw(); msg(on ? 'Anmeldung mit QR-Code ist aktiviert.' : 'Anmeldung mit QR-Code ist ausgeschaltet.', 'success');
      } finally { qrBusy = false; }
    },
    qrNew: async function () {
      if (qrBusy) return; qrBusy = true;
      try {
        qrDrop(); msg('QR-Code wird erzeugt …', 'info');
        try { await qrScript('/beta/js/vendor/qrcode.js', 'qrcode'); } catch (e) { msg('Der QR-Code konnte nicht geladen werden. Prüfe deine Verbindung.', 'error'); return; }
        var r = await tfCall('qrcreate'); if (!r.ok) { msg(r.error || 'Fehlgeschlagen.', 'error'); return; }
        if (r.tokens) await tfApply(r.tokens);
        var box = $('acct-qr'); if (!box || !box.offsetParent || acctTab !== '') { tfCall('qrcancel', { id: r.id }); return; }
        var q = window.qrcode(0, 'M'); q.addData('RSQR1:' + r.code); q.make();
        qrCur = { id: r.id, until: Date.now() + r.ttl * 1000, n: 0 };
        box.innerHTML = '<div class="panel-subblock" style="text-align:center"><span class="label">Anderes Gerät anmelden</span>' +
          '<img src="' + q.createDataURL(6, 16) + '" alt="Einmaliger Anmelde-QR-Code" style="display:block;width:100%;max-width:240px;height:auto;margin:8px auto;border-radius:8px;image-rendering:pixelated">' +
          '<p class="muted-note">Tippe auf dem anderen Gerät auf der Anmeldeseite auf „Mit QR-Code anmelden“ und scanne diesen Code. Gültig noch <b id="acct-qr-time">' + qrLeft() + '</b></p>' +
          '<button type="button" class="btn btn-sm" onclick="RSAUTH.qrNew()">Neu erzeugen</button></div>';
        msg(''); clearInterval(qrTimer); qrTimer = setInterval(qrTick, 1000);
      } finally { qrBusy = false; }
    },
    qrScan: function () {
      if (qrCam) return;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg('Dieses Gerät oder dieser Browser erlaubt keinen Kamerazugriff.', 'warning'); return; }
      autoPkDone = true; /* keine Passkey-Abfrage während des Scannens */
      var el = document.createElement('div'); el.id = 'rs-qrcam'; el.className = 'modal-backdrop rs-confirm'; el.setAttribute('data-open', 'true'); el.setAttribute('data-rs-confirm', '1'); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.style.zIndex = '1100';
      el.innerHTML = '<div class="modal-card"><h2 class="section-title">Mit QR-Code anmelden</h2><p>Öffne auf deinem angemeldeten Gerät die Einstellungen und tippe oben auf „QR-Code erzeugen“. Aktiviere dann hier die Kamera und halte den Code ins Bild.</p>' +
        '<div class="ls-cam" style="aspect-ratio:1;max-width:min(100%,45vh);flex:none" hidden><video muted playsinline></video></div>' +
        '<div class="rs-confirm-actions"><button type="button" class="btn" data-a="no">Abbrechen</button><button type="button" class="btn btn-primary" data-a="go">Kamera aktivieren</button></div></div>';
      document.body.appendChild(el);
      var cam = qrCam = { el: el, raf: 0, stream: null }, v = el.querySelector('video'), box = el.querySelector('.ls-cam'), go = el.querySelector('[data-a="go"]'), cv = document.createElement('canvas'), last = 0;
      el.querySelector('[data-a="no"]').onclick = qrStopCam;
      go.onclick = function () {
        go.disabled = true; go.textContent = 'Kamera wird gestartet …';
        Promise.all([qrScript('/beta/js/vendor/jsQR.js', 'jsQR'), navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false }).then(function (s) {
          if (qrCam !== cam) s.getTracks().forEach(function (t) { t.stop(); }); else cam.stream = s;
        })]).then(function () {
          if (qrCam !== cam) return; box.hidden = false; go.style.display = 'none'; v.muted = true; v.srcObject = cam.stream;
          return v.play().then(function () { cam.raf = requestAnimationFrame(loop); });
        }).catch(function (e) {
          if (qrCam !== cam) return;
          if (cam.stream) { cam.stream.getTracks().forEach(function (t) { t.stop(); }); cam.stream = null; }
          box.hidden = true; go.style.display = ''; go.disabled = false; go.textContent = 'Kamera aktivieren';
          msg(e && e.name === 'NotAllowedError' ? 'Der Kamerazugriff wurde nicht erlaubt. Erlaube ihn in den Browser-Einstellungen.' : 'Die Kamera konnte nicht gestartet werden.', 'warning');
        });
      };
      function loop(now) {
        if (qrCam !== cam) return;
        if (now - last > 120 && v.readyState >= 2 && v.videoWidth) {
          last = now;
          var sc = Math.min(1, 720 / v.videoWidth), w = Math.round(v.videoWidth * sc), h = Math.round(v.videoHeight * sc);
          cv.width = w; cv.height = h; var cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(v, 0, 0, w, h);
          var q = window.jsQR(cx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
          if (q && q.data) {
            var m = /^RSQR1:([0-9a-f]{64})$/.exec(q.data);
            if (m) { qrStopCam(); qrRedeem(m[1]); return; }
            msg('Das ist kein Rätslio-Anmeldecode.', 'warning');
          }
        }
        cam.raf = requestAnimationFrame(loop);
      }
    }
  });
