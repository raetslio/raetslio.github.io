
  /* ---------- Automatisch abmelden + minütliche Sitzungsprüfung ---------- */
  var AL_KEY = 'rs_al_last', alBusy = false;
  var AL_OPT = [[0, 'Aus'], [60, '1 Stunde'], [1440, '1 Tag'], [4320, '3 Tage'], [10080, '7 Tage'], [20160, '2 Wochen'], [43200, '1 Monat'], [129600, '3 Monate'], [525600, '1 Jahr']];
  var AL_UNITS = [['Monate', 43200, 12], ['Wochen', 10080, 3], ['Tage', 1440, 6], ['Stunden', 60, 23], ['Minuten', 1, 59]];
  function alMin(u) { return Number(u && u.user_metadata && u.user_metadata.auto_logout) || 0; }
  function alSid(s) { try { return JSON.parse(atob(s.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).session_id || s.user.id; } catch (e) { return s.user.id; } }
  function alRead() { try { return JSON.parse(localStorage.getItem(AL_KEY)) || {}; } catch (e) { return {}; } }
  function alStamp(sid) { try { localStorage.setItem(AL_KEY, JSON.stringify({ s: sid, t: Date.now() })); } catch (e) {} }
  async function alOut(text, uid, save) {
    clearTimeout(pushTimer);
    if (save) { try { if (user) await sync(); localStorage.removeItem(HK + '_' + uid); } catch (e) {} }
    noAutoPk(); try { await sb.auth.signOut({ scope: 'local' }); } catch (e) {}
    if ((await sb.auth.getSession()).data.session) return; /* z. B. offline: nächste Prüfung versucht es wieder */
    loggedIn(null); view = 'login'; render(); msg(text, 'info');
  }
  /* active = Eingabe des Nutzers, server = beim Server nachfragen, ob die Sitzung noch gilt */
  async function alCheck(active, server) {
    if (!sb || alBusy) return; alBusy = true;
    try {
      var s = (await sb.auth.getSession()).data.session; if (!s) return;
      var sid = alSid(s), last = alRead(), who = s.user;
      if (server && navigator.onLine !== false) {
        var r = await sb.auth.getUser();
        if (r.error) {
          var st = r.error.status;
          if (st === 401 || st === 403 || r.error.name === 'AuthSessionMissingError') { await alOut('Du wurdest abgemeldet, weil diese Sitzung beendet wurde.', who.id, false); return; }
        } else if (r.data.user) { who = r.data.user; if (user && user.id === who.id) user = who; }
      }
      var min = alMin(who);
      if (last.s !== sid) alStamp(sid);
      else if (min && Date.now() - last.t >= min * 6e4) await alOut('Du wurdest automatisch abgemeldet, weil du länger nicht aktiv warst.', who.id, true);
      else if (active) alStamp(sid);
    } catch (e) {} finally { alBusy = false; }
  }
  var alTap = 0;
  ['pointerdown', 'keydown', 'input'].forEach(function (ev) {
    document.addEventListener(ev, function () { if (Date.now() - alTap > 5000) { alTap = Date.now(); alCheck(true); } }, true);
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) alCheck(false, true); });
  setInterval(function () { alCheck(false, true); }, 60000);
  setTimeout(function () { alCheck(false, true); }, 1500);

  function alBlock() {
    var min = alMin(user), custom = !AL_OPT.some(function (o) { return o[0] === min; });
    var rest = custom ? min : 0;
    var own = AL_UNITS.map(function (u, i) {
      var n = Math.min(u[2], Math.floor(rest / u[1])); rest -= n * u[1];
      var knob = function (d, sign, what) { return '<button type="button" class="btn btn-sm" style="width:44px;min-height:44px;flex:none;font-size:1.3rem" aria-label="' + u[0] + ' ' + what + '" onclick="RSAUTH.alStep(' + i + ',' + d + ')">' + sign + '</button>'; };
      return '<div style="display:flex;align-items:center;gap:10px;margin:6px 0"><span style="flex:1">' + u[0] + '</span>' + knob(-1, '−', 'weniger') +
        '<b id="acct-al-' + i + '" aria-live="polite" style="min-width:2.4em;text-align:center">' + n + '</b>' + knob(1, '+', 'mehr') + '</div>';
    }).join('');
    return '<div class="panel-subblock"><span class="label">Automatisch abmelden</span><p class="muted-note">Meldet ein Gerät ab, wenn du dort so lange nichts antippst oder schreibst. Gilt für alle deine Geräte.</p>' +
      '<select class="input-control" aria-label="Automatisch abmelden nach" onchange="RSAUTH.autoLogout(this.value)">' +
      AL_OPT.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === min ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
      '<option value="custom"' + (custom ? ' selected' : '') + '>Eigene Zeit</option></select>' +
      '<div id="acct-al-own"' + (custom ? '' : ' hidden') + '><div style="margin:8px 0">' + own + '</div>' +
      '<button type="button" class="btn btn-sm" onclick="RSAUTH.autoLogoutOwn()">Zeit speichern</button></div></div>';
  }
  async function alSave(min) {
    var r = await sb.auth.updateUser({ data: { auto_logout: min } });
    if (r.error) { msg(err(r.error), 'error'); return; }
    user = r.data.user; render(); msg(min ? 'Gespeichert.' : 'Automatisches Abmelden ist aus.', 'success');
  }
  Object.assign(window.RSAUTH, {
    autoLogout: function (v) { if (v === 'custom') { $('acct-al-own').hidden = false; return; } alSave(Number(v)); },
    alStep: function (i, d) { var el = $('acct-al-' + i), len = AL_UNITS[i][2] + 1; el.textContent = (Number(el.textContent) + d + len) % len; }, /* läuft rund */
    autoLogoutOwn: function () {
      var min = AL_UNITS.reduce(function (sum, u, i) { return sum + Number($('acct-al-' + i).textContent) * u[1]; }, 0);
      if (!min) { msg('Bitte gib eine Zeit von mindestens 1 Minute an.', 'warning'); return; }
      alSave(min);
    }
  });
