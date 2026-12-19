/* ======================================================================
   Sudoku: Feldwechsel durch Neigen des Handys (Gyro-/Lagesensor)
   Nur wenn in den Einstellungen eingeschaltet (localStorage 'rs_motion', gilt nur auf diesem Gerät).
   Das Handy muss geneigt werden (Standard je ca. 25 Grad, per Kalibrierung in den Einstellungen persönlich einstellbar, gemessen als echte Drehung des Handys um seine Achsen) und 0,2 s gehalten werden:
   nach rechts/links = Feld rechts/links, Oberkante vom Körper weg = Feld darüber, zur Brust hin = Feld darunter.
   Kein Sensor: Einstellung bleibt ausgeblendet. Nicht erlaubt: Fehlermeldung.
   ====================================================================== */
(function () {
  'use strict';
  var KEY = 'rs_motion', DKEY = 'rs_motion_denied', TH = 25, THV = 25, REST_N = 0.5, DWELL = 200, REPEAT = 700, REPEAT_V = 550;
  /* Eigene Schwellen je Richtung (Grad), aus der Kalibrierung. Standard: TH/THV. Gilt nur auf diesem Gerät (localStorage 'rs_motion_cal'). */
  var CKEY = 'rs_motion_cal', cal = { l: TH, r: TH, u: THV, d: THV };
  function loadCal() { try { var o = JSON.parse(localStorage.getItem(CKEY) || 'null'); if (o) ['l', 'r', 'u', 'd'].forEach(function (k) { var v = +o[k]; if (v >= 12 && v <= 45) cal[k] = v; }); } catch (e) {} }
  function hasCal() { try { return !!localStorage.getItem(CKEY); } catch (e) { return false; } }
  function resetCal() { try { localStorage.removeItem(CKEY); } catch (e) {} cal = { l: TH, r: TH, u: THV, d: THV }; }
  loadCal();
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
      t.style.cssText = 'position:fixed;left:12px;right:12px;bottom:84px;z-index:2147483646;max-width:420px;margin:0 auto;padding:12px 14px;border-radius:12px;background:#b3261e;color:#fff;font:500 .92rem/1.35 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25)';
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

  /* Messwerte: wieder die rohen Winkel beta (vor/zurück) und gamma (rechts/links), geglättet. Die Gravitations-Umrechnung aus v483/v484
     hat rechts/links verschlechtert und wurde zurückgenommen. Die Ruhelage folgt der Haltung langsam (auch zwischen Ruhe- und
     Auslöse-Bereich), damit langsames Wegkippen der Haltung nichts auslöst. */
  /* Drehung als Quaternion aus alpha/beta/gamma (Reihenfolge Z-X-Y wie in der Spezifikation). Die Abweichung zur Ruhelage wird als
     Drehung um die Handy-Achsen gemessen (x = Oberkante zur Brust/weg, y = Handy um die Längsachse nach rechts/links drehen, wie eine Tür).
     Das funktioniert in jeder Haltung, auch bei fast senkrechtem Handy, wo beta/gamma einzeln und die Schwerkraft allein versagen. */
  function qmul(a, b) { return [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]]; }
  function qconj(a) { return [a[0], -a[1], -a[2], -a[3]]; }
  function qnorm(a) { var n = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2] + a[3] * a[3]) || 1; return [a[0] / n, a[1] / n, a[2] / n, a[3] / n]; }
  function qlerp(a, b, k) { var s = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]) < 0 ? -1 : 1; return qnorm([a[0] + (s * b[0] - a[0]) * k, a[1] + (s * b[1] - a[1]) * k, a[2] + (s * b[2] - a[2]) * k, a[3] + (s * b[3] - a[3]) * k]); }
  function qaxis(deg, x, y, z) { var h = deg * Math.PI / 360, s = Math.sin(h); return [Math.cos(h), x * s, y * s, z * s]; }
  function qeuler(al, be, ga) { return qmul(qmul(qaxis(al, 0, 0, 1), qaxis(be, 1, 0, 0)), qaxis(ga, 0, 1, 0)); }
  function rel(qb, q) { /* Drehung von qb nach q, in Handy-Achsen, Grad */
    var r = qmul(qconj(qb), q); if (r[0] < 0) r = [-r[0], -r[1], -r[2], -r[3]];
    var s = Math.sqrt(r[1] * r[1] + r[2] * r[2] + r[3] * r[3]); if (s < 1e-9) return { x: 0, y: 0, z: 0 };
    var k = (2 * Math.atan2(s, r[0]) * 180 / Math.PI) / s; return { x: r[1] * k, y: r[2] * k, z: r[3] * k };
  }
  /* Ruhelage (base) folgt der Handhaltung immer langsam (Zeitkonstante TAU): eine bewusste, schnelle Drehung ist weit weg von ihr, eine
     langsame Änderung der Haltung wird mitgenommen und löst nichts aus. Es gibt keine Sperr-/Neu-Setzen-Sonderfälle mehr. */
  var sm = null, dbg = null, reps = 0, lastT = 0, lastTrig = '', oldBase = null, TAU = 4000;
  /* ---------- Kalibrierung: jede Richtung 2x vormachen, Schwelle = 60 % des eigenen Ausschlags (12 bis 40 Grad) ---------- */
  /* z-index 2147483646 ist Absicht: css/modals.css blendet auf Konto-/Login-Seiten alle direkten body-Kinder aus, außer solche mit diesem Wert im style. */
  var calib = null;
  var CSTEPS = [
    { k: 'l', name: 'Nach links', how: 'Drehe das Handy so nach links, wie du es zum Wechseln des Feldes machen würdest, und bringe es dann wieder in die Ausgangshaltung.' },
    { k: 'r', name: 'Nach rechts', how: 'Drehe das Handy so nach rechts, wie du es zum Wechseln des Feldes machen würdest, und bringe es dann wieder in die Ausgangshaltung.' },
    { k: 'u', name: 'Nach oben', how: 'Kippe die Oberkante vom Körper weg, wie du es zum Wechseln des Feldes machen würdest, und dann wieder zurück.' },
    { k: 'd', name: 'Nach unten', how: 'Kippe die Oberkante zur Brust hin, wie du es zum Wechseln des Feldes machen würdest, und dann wieder zurück.' }
  ];
  var CN = { l: 'Links', r: 'Rechts', u: 'Oben', d: 'Unten' };
  function closeCal() { var o = document.getElementById('rs-motion-cal'); if (o && o.parentNode) o.parentNode.removeChild(o); calib = null; try { window.RSAUTH.motionReady(); } catch (e) {} }
  function calUi() {
    var o = document.getElementById('rs-motion-cal');
    if (!o) {
      o = document.createElement('div'); o.id = 'rs-motion-cal'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
      o.style.cssText = 'position:fixed;inset:0;z-index:2147483646;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px';
      document.body.appendChild(o);
    }
    var c = calib, h = '', B = function (id, txt, pri) { return '<button type="button" id="' + id + '" class="btn btn-sm' + (pri ? ' btn-primary' : '') + '" style="margin:4px 6px 0 0">' + txt + '</button>'; };
    if (c.phase === 'intro') {
      h = '<h3 style="margin:0 0 8px">Neigung kalibrieren</h3><p style="margin:0 0 10px">Halte das Handy so, wie du Sudoku spielst, und ruhig. Dann machst du jede Richtung zweimal so vor, wie du sie später zum Wechseln des Feldes benutzen willst. Rätslio misst deinen Ausschlag und stellt die Empfindlichkeit passend ein. Es dauert etwa eine halbe Minute.</p>' + B('rsmc-go', 'Start', true) + B('rsmc-x', 'Abbrechen');
    } else if (c.phase === 'step') {
      var s = CSTEPS[c.i];
      h = '<p style="margin:0 0 2px;font-size:.85rem;opacity:.75">Richtung ' + (c.i + 1) + ' von 4 · Runde ' + (c.round + 1) + ' von 2</p><h3 style="margin:0 0 6px">' + s.name + '</h3><p style="margin:0 0 10px">' + s.how + '</p>' +
        '<div style="height:10px;border-radius:5px;background:rgba(127,127,127,.3);overflow:hidden;margin:0 0 4px"><div id="rsmc-bar" style="height:100%;width:0;background:var(--primary,#4a8)"></div></div><p style="margin:0 0 10px;font-size:.9rem">Gemessen: <b id="rsmc-live">0</b>° (Höchstwert <b id="rsmc-peak">0</b>°)</p>' + B('rsmc-skip', 'Richtung überspringen') + B('rsmc-x', 'Abbrechen');
    } else {
      var rows = ['l', 'r', 'u', 'd'].map(function (k) { return CN[k] + ': ' + c.res[k] + '°' + (c.peaks[k].length ? '' : ' (übersprungen, bleibt wie bisher)'); }).join('<br>');
      h = '<h3 style="margin:0 0 8px">Fertig</h3><p style="margin:0 0 6px">Ab diesen Winkeln wechselt das Feld:</p><p style="margin:0 0 10px">' + rows + '</p>' + B('rsmc-save', 'Speichern', true) + B('rsmc-again', 'Nochmal') + B('rsmc-x', 'Verwerfen');
    }
    o.innerHTML = '<div style="max-width:420px;width:100%;box-sizing:border-box;padding:18px;border-radius:16px;background:var(--surface-container-high,#fff);color:var(--on-surface,#111);font:400 .95rem/1.4 system-ui,sans-serif;box-shadow:0 8px 32px rgba(0,0,0,.35)">' + h + '</div>';
    var $ = function (id) { return document.getElementById(id); };
    if ($('rsmc-x')) $('rsmc-x').onclick = closeCal;
    if ($('rsmc-go')) $('rsmc-go').onclick = function () { if (sm) base = sm; c.phase = 'step'; c.i = 0; c.round = 0; c.peak = 0; calUi(); };
    if ($('rsmc-skip')) $('rsmc-skip').onclick = function () { calNext(); };
    if ($('rsmc-again')) $('rsmc-again').onclick = function () { calibrate(); };
    if ($('rsmc-save')) $('rsmc-save').onclick = function () { cal = { l: c.res.l, r: c.res.r, u: c.res.u, d: c.res.d }; try { localStorage.setItem(CKEY, JSON.stringify(cal)); } catch (e) {} closeCal(); };
  }
  function calNext() {
    var c = calib; c.i++; c.round = 0; c.peak = 0; /* Ausgangshaltung bleibt die vom Start (das Handy ist am Rundenende noch leicht geneigt, daher hier nicht neu setzen) */
    if (c.i >= CSTEPS.length) {
      c.phase = 'done';
      ['l', 'r', 'u', 'd'].forEach(function (k) {
        var a = c.peaks[k], v = cal[k];
        if (a.length) { var avg = a.reduce(function (x, y) { return x + y; }, 0) / a.length; v = Math.max(12, Math.min(40, Math.round(avg * 0.6))); }
        c.res[k] = v;
      });
    }
    calUi();
  }
  function calibrate() {
    if (!get() || supported !== true) return;
    /* Unter iOS muss die Erlaubnis in dieser Sitzung beim Tippen angefragt werden (sonst kommen keine Messwerte). Das gilt auch in den Einstellungen. */
    if (needsPerm) {
      var denyCal = function () { disable(); setDenied(true); try { window.RSAUTH.motionReady(); } catch (e) {} };
      try { DeviceOrientationEvent.requestPermission().then(function (r) { if (r === 'granted') openCal(); else denyCal(); }, denyCal); } catch (e) { denyCal(); }
    } else openCal();
  }
  function openCal() {
    if (document.getElementById('rs-motion-cal')) return; /* schon offen (Doppeltipp) */
    if (!listening) start();
    calib = {
      phase: 'intro', i: 0, round: 0, peak: 0, peaks: { l: [], r: [], u: [], d: [] }, res: {},
      feed: function (db, dg) {
        var c = calib; if (!c || c.phase !== 'step') return;
        var k = CSTEPS[c.i].k, v = k === 'l' ? -dg : k === 'r' ? dg : k === 'u' ? -db : db;
        if (c.re) { if (v < 4) c.re = false; else return; } /* nach einer Runde erst wieder zählen, wenn das Handy ganz zurück ist */
        if (v > c.peak) c.peak = v;
        var a = document.getElementById('rsmc-live'), b = document.getElementById('rsmc-peak'), r = document.getElementById('rsmc-bar');
        if (a) a.textContent = Math.max(0, Math.round(v)); if (b) b.textContent = Math.round(c.peak); if (r) r.style.width = Math.max(0, Math.min(100, v / 40 * 100)) + '%';
        /* Eine Runde zählt, wenn die Neigung mindestens 10 Grad erreichte und danach wieder weitgehend zurück ist. */
        if (c.peak >= 10 && v < Math.max(4, c.peak * 0.35)) {
          c.peaks[k].push(Math.min(c.peak, 60)); c.round++; c.peak = 0; c.re = true;
          if (c.round >= 2) calNext(); else calUi();
        }
      }
    };
    calUi();
  }

  function debugOn() { try { if (/[?&]motiondebug=1/.test(location.search)) localStorage.setItem('rs_motion_debug', '1'); if (/[?&]motiondebug=0/.test(location.search)) localStorage.removeItem('rs_motion_debug'); return localStorage.getItem('rs_motion_debug') === '1'; } catch (e) { return false; } }
  function show(txt) {
    if (!dbg) { if (!debugOn()) { dbg = false; return; } dbg = document.createElement('div'); dbg.style.cssText = 'position:fixed;left:4px;top:130px;z-index:99999;background:rgba(0,0,0,.75);color:#0f0;font:11px/1.3 monospace;padding:4px 6px;border-radius:6px;pointer-events:none;white-space:pre'; document.body.appendChild(dbg); }
    if (dbg) dbg.textContent = txt;
  }

  function onOri(e) {
    var b = e.beta, g = e.gamma; if (b == null || g == null) return;
    var a = e.alpha == null ? 0 : e.alpha;
    var now = Date.now(), dt = lastT ? Math.min(Math.max(now - lastT, 1), 100) : 16; lastT = now;
    if (angle() !== 0) { base = null; since = 0; sm = null; return; } /* nur im Hochformat */
    var q = qeuler(a, b, g);
    sm = sm ? qlerp(sm, q, 1 - Math.exp(-dt / 40)) : q; /* glätten gegen Zittern (unabhängig von der Messrate) */
    if (!base) { base = sm; return; }
    var d = rel(base, sm), db = d.x, dg = d.y;
    if (calib) { calib.feed(db, dg); return; } /* Kalibrierung läuft: keine Wechsel, Ruhelage bleibt fest */
    base = qlerp(base, sm, 1 - Math.exp(-dt / TAU));
    /* Abstände in Schwellen-Einheiten: 1 = Auslösung. */
    var nb = db >= 0 ? db / cal.d : -db / cal.u, ng = dg >= 0 ? dg / cal.r : -dg / cal.l, mx = Math.max(nb, ng);
    if (dbg !== false) show('hoch/runter ' + db.toFixed(0) + '  links/rechts ' + dg.toFixed(0) + '\nnb ' + nb.toFixed(2) + ' ng ' + ng.toFixed(2));
    if (mx < 1) { since = 0; lastDir = ''; return; }
    /* Richtung muss eindeutig sein (sonst kein Wechsel). */
    if (mx < Math.min(nb, ng) * 1.5) { since = 0; lastDir = ''; return; }
    var dir = ng >= nb ? (dg > 0 ? 'right' : 'left') : (db > 0 ? 'down' : 'up');
    /* Das Zurückkippen nach einem Wechsel darf nicht die Gegenrichtung auslösen. */
    var opp = { left: 'right', right: 'left', up: 'down', down: 'up' };
    if (lastTrig && opp[dir] === lastTrig && now - lastMove < 1500) { since = 0; lastDir = ''; return; }
    if (!since || dir !== lastDir) { since = now; lastDir = dir; return; }
    if (now - since < DWELL) return;
    var rep = dir === 'up' || dir === 'down' ? REPEAT_V : REPEAT;
    var first = dir !== lastTrig || now - lastMove > 1200;
    if (first || (reps < 3 && now - lastMove >= rep)) {
      if (first) reps = 0;
      reps++; lastMove = now; lastTrig = dir; step(dir);
    }
  }

  function start() { if (listening) return; listening = true; base = null; sm = null; reps = 0; oldBase = null; lastT = 0; lastTrig = ''; armed = true; since = 0; window.addEventListener('deviceorientation', onOri); }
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
    hasCal: hasCal,
    resetCal: function () { resetCal(); try { window.RSAUTH.motionReady(); } catch (e) {} },
    calibrate: calibrate,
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
