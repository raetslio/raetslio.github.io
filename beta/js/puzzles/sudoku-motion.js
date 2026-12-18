/* ======================================================================
   Sudoku: Feldwechsel durch Neigen des Handys (Gyro-/Lagesensor)
   Nur wenn in den Einstellungen eingeschaltet (localStorage 'rs_motion', gilt nur auf diesem Gerät).
   Das Handy muss geneigt werden (seitlich ca. 35 Grad, hoch/runter nur ca. 25 Grad, weil das Kippen nach vorn/hinten schwerer fällt) und 0,2 s gehalten werden:
   nach rechts/links = Feld rechts/links, Oberkante vom Körper weg = Feld darüber, zur Brust hin = Feld darunter.
   Kein Sensor: Einstellung bleibt ausgeblendet. Nicht erlaubt: Fehlermeldung.
   ====================================================================== */
(function () {
  'use strict';
  var KEY = 'rs_motion', DKEY = 'rs_motion_denied', TH = 35, THV = 25, REST_N = 0.5, DWELL = 200, REPEAT = 700, REPEAT_V = 550;
  var needsPerm = typeof window.DeviceOrientationEvent !== 'undefined' && typeof window.DeviceOrientationEvent.requestPermission === 'function';
  var supported = null; /* null = noch unbekannt, true/false */
  var listening = false, base = null, armed = true, since = 0, lastDir = '', lastMove = 0, stableSince = 0, prev = null;

  function get() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function put(on) { try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch (e) {} }
  /* Merker "Erlaubnis abgelehnt": die Einstellungen zeigen dazu dauerhaft einen Hinweis unter dem Schalter (kein kurzer Toast auf der falschen Seite). */
  function denied() { try { return localStorage.getItem(DKEY) === '1'; } catch (e) { return false; } }
  function setDenied(on) { try { if (on) localStorage.setItem(DKEY, '1'); else localStorage.removeItem(DKEY); } catch (e) {} }
  function angle() {
    try { if (window.screen && screen.orientation && typeof screen.orientation.angle === 'number') return screen.orientation.angle; } catch (e) {}
    return typeof window.orientation === 'number' ? window.orientation : 0;
  }
  function toast(msg) {
    var t = document.getElementById('rs-motion-toast');
    if (!t) {
      t = document.createElement('div'); t.id = 'rs-motion-toast'; t.setAttribute('role', 'alert');
      t.style.cssText = 'position:fixed;left:12px;right:12px;bottom:84px;z-index:99999;max-width:420px;margin:0 auto;padding:12px 14px;border-radius:12px;background:#b3261e;color:#fff;font:500 .92rem/1.35 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25)';
      document.body.appendChild(t);
    }
    t.textContent = msg; t.style.display = 'block';
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.style.display = 'none'; }, 7000);
  }
  var DENIED = 'Der Bewegungssensor ist nicht erlaubt. Erlaube den Zugriff auf Bewegung und Ausrichtung in den Einstellungen deines Browsers oder Geräts (iPhone: Safari ganz schließen und neu öffnen) und schalte die Option danach erneut ein.';

  /* Sensor vorhanden? Unter iOS gibt es ihn auf Handys und iPads, sonst muss ein Ereignis mit echten Werten ankommen. */
  function probe(done, ms) {
    var got = false;
    function h(e) { if (e.beta != null && e.gamma != null) { got = true; window.removeEventListener('deviceorientation', h); done(true); } }
    window.addEventListener('deviceorientation', h);
    setTimeout(function () { if (!got) { window.removeEventListener('deviceorientation', h); done(false); } }, ms);
  }
  if (typeof window.DeviceOrientationEvent === 'undefined') supported = false;
  else if (needsPerm) supported = true;
  else probe(function (ok) { supported = ok; if (!ok) stop(); else if (window.RSAUTH && RSAUTH.motionReady) RSAUTH.motionReady(); }, 2000);

  function modalOpen() { var m = document.getElementById('print-modal'); return !!(m && m.getAttribute('data-open') === 'true'); }

  function step(dir) {
    var A = window.appState; if (!A || A.mode !== 'sudoku' || modalOpen() || document.hidden) return;
    var s = A.sudoku; if (!s || !s.selected) return;
    var n = s.size, r = s.selected.r, c = s.selected.c;
    if (dir === 'up') r = (r - 1 + n) % n; else if (dir === 'down') r = (r + 1) % n;
    else if (dir === 'left') c = (c - 1 + n) % n; else c = (c + 1) % n;
    s.selected = { r: r, c: c }; window.digitBuffer = ''; try { digitBuffer = ''; } catch (e) {}
    if (typeof window.renderSudokuGrid === 'function') window.renderSudokuGrid();
  }

  /* Neigung aus der Schwerkraft statt aus beta/gamma: beta und gamma beeinflussen sich (Kardan-Effekt), deshalb löste
     "nach oben" teils seitlich aus. p = Neigung vor/zurück, r = Neigung rechts/links (jeweils in Grad, gleiche Vorzeichen wie beta/gamma). */
  function tilt(b, g) {
    var rb = b * Math.PI / 180, rg = g * Math.PI / 180;
    var ax = -Math.cos(rb) * Math.sin(rg), ay = Math.sin(rb), az = Math.cos(rb) * Math.cos(rg);
    /* Beide Winkel durch az teilen: so bleibt seitliches Neigen auch bei schräg gehaltenem Handy voll messbar (vorher schrumpfte es mit cos(beta)). */
    if (az < 0.08) return null;
    return { p: Math.atan2(ay, az) * 180 / Math.PI, r: Math.atan2(-ax, az) * 180 / Math.PI };
  }
  function wrap(d) { return ((d + 540) % 360) - 180; }
  var sm = null;

  function onOri(e) {
    var b = e.beta, g = e.gamma; if (b == null || g == null) return;
    var now = Date.now();
    if (angle() !== 0) { base = null; since = 0; sm = null; return; } /* nur im Hochformat */
    var t = tilt(b, g); if (!t) return;
    if (!sm) sm = t; else { sm.p += wrap(t.p - sm.p) * 0.3; sm.r += (t.r - sm.r) * 0.3; } /* glätten gegen Zittern */
    var p = sm.p, r = sm.r;
    if (!base) { base = { b: p, g: r }; prev = { b: p, g: r }; stableSince = now; return; }
    if (Math.abs(wrap(p - prev.b)) + Math.abs(r - prev.g) > 1.2) stableSince = now;
    prev = { b: p, g: r };
    var db = wrap(p - base.b), dg = r - base.g;
    /* Abstände in Schwellen-Einheiten: 1 = Auslösung. Hoch/runter hat eine kleinere Schwelle als rechts/links. */
    var nb = Math.abs(db) / THV, ng = Math.abs(dg) / TH, mx = Math.max(nb, ng);
    if (mx < REST_N) { base.b += db * 0.02; base.g += dg * 0.02; armed = true; since = 0; return; }
    if (mx < 1) { since = 0; if (now - stableSince > 2500 && now - lastMove > 2500) base = { b: p, g: r }; return; }
    /* Richtung muss eindeutig sein (sonst kein Wechsel): verhindert "oben" mit Ausschlag zur Seite. */
    if (mx < Math.min(nb, ng) * 1.6) { since = 0; return; }
    var dir = ng >= nb ? (dg > 0 ? 'right' : 'left') : (db > 0 ? 'down' : 'up');
    if (!since || dir !== lastDir) { since = now; lastDir = dir; return; }
    if (now - since >= DWELL && (armed || now - lastMove >= (dir === 'up' || dir === 'down' ? REPEAT_V : REPEAT))) {
      if (!armed && now - stableSince > 2500 && now - lastMove > 2500) { base = { b: p, g: r }; return; }
      armed = false; lastMove = now; step(dir);
    }
  }

  function start() { if (listening) return; listening = true; base = null; sm = null; armed = true; since = 0; window.addEventListener('deviceorientation', onOri); }
  function stop() { listening = false; window.removeEventListener('deviceorientation', onOri); }

  /* Einschalten: unter iOS muss die Erlaubnis aus einem Tippen heraus erfragt werden. cb(true/false) */
  function enable(cb) {
    /* Jeder Versuch fragt die Erlaubnis neu ab (auch nach einer Ablehnung), nie stillschweigend nichts tun. */
    stop(); base = null; prev = null; armed = true; since = 0;
    function fail() { put(false); stop(); setDenied(true); cb(false); }
    function ok() {
      var got = false;
      function h(e) { if (e.beta != null && e.gamma != null) { got = true; window.removeEventListener('deviceorientation', h); put(true); setDenied(false); start(); cb(true); } }
      window.addEventListener('deviceorientation', h);
      setTimeout(function () { if (!got) { window.removeEventListener('deviceorientation', h); fail(); } }, 1500);
    }
    if (needsPerm) {
      /* Zweiter Versuch über DeviceMotionEvent (gleiche Erlaubnis, aber manchmal anderer Weg), bevor aufgegeben wird. */
      var again = function () {
        try { if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') { DeviceMotionEvent.requestPermission().then(function (r) { if (r === 'granted') ok(); else fail(); }, fail); return; } } catch (e) {}
        fail();
      };
      try { DeviceOrientationEvent.requestPermission().then(function (r) { if (r === 'granted') ok(); else again(); }, again); } catch (e) { again(); }
    } else ok();
  }
  function disable() { put(false); stop(); }

  window.rsMotion = {
    supported: function () { return supported === true; },
    get: get,
    denied: denied,
    set: function (on, cb) { cb = cb || function () {}; if (on) enable(cb); else { disable(); cb(false); } }
  };

  /* Ist die Funktion schon an: Listener starten. Unter iOS gilt die Erlaubnis nur für die laufende Sitzung,
     deshalb beim ersten Tippen im Sudoku erneut anfragen (meist ohne neue Abfrage). Abgelehnt = aus + Hinweis in den Einstellungen (keine Meldung im Sudoku). */
  function resume() {
    if (!get() || supported === false) return;
    if (!needsPerm) { start(); return; }
    function onTap() {
      if (!window.appState || window.appState.mode !== 'sudoku') return;
      document.removeEventListener('click', onTap, true);
      try {
        DeviceOrientationEvent.requestPermission().then(function (r) { if (r === 'granted') start(); else { disable(); setDenied(true); } }, function () { disable(); setDenied(true); });
      } catch (e) { disable(); setDenied(true); }
    }
    document.addEventListener('click', onTap, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', resume); else resume();
})();
