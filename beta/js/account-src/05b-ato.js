  /* ---------- Notfall-Code gegen Konto-Übernahme (Konto > Sicherheit; Gegenstück: Seite /ato/, Funktion „ato“) ---------- */
  var atoInfo = null, atoErr = '', atoAct = '', atoCode = '', atoCapT = '', atoBusy = false;
  function atoDate(d) { try { return new Date(d).toLocaleDateString('de-DE', { dateStyle: 'long' }); } catch (e) { return String(d || ''); } }
  function atoGroup(c) { return String(c || '').replace(/(.{6})(?=.)/g, '$1-'); }
  function atoCapDraw() {
    atoCapT = ''; if (!capOn() || !$('acct-ato-cap')) return;
    function draw() { var c = $('acct-ato-cap'); if (!c || !window.turnstile) return; try { window.turnstile.render(c, { sitekey: TURNSTILE_SITE_KEY, language: 'de', callback: function (t) { atoCapT = t; }, 'expired-callback': function () { atoCapT = ''; }, 'error-callback': function () { atoCapT = ''; } }); } catch (e) {} }
    var tries = 0;
    (function wait() {
      if (window.turnstile) { draw(); return; }
      if (++tries > 40) return;
      if (!document.querySelector('script[src*="turnstile/v0/api.js"]')) { var sc = document.createElement('script'); sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; sc.async = true; document.head.appendChild(sc); }
      setTimeout(wait, 300);
    })();
  }
  function atoPaint() {
    var box = $('acct-atobox'); if (!box || !user) return;
    var h = '<span class="label">Notfall-Code (Konto-Übernahme)</span>';
    if (!hasEmailLogin()) { box.innerHTML = h + '<p class="muted-note">Der Notfall-Code braucht ein Konto mit E-Mail und Passwort. Er ist für Konten, die nur über Google<span class="rs-gh"> oder GitHub</span> angemeldet werden, nicht verfügbar.</p>'; return; }
    var i = atoInfo && atoInfo.uid === user.id ? atoInfo : null;
    h += '<p class="muted-note">Falls jemand dein Konto übernimmt und du E-Mail und Passwort nicht mehr hast: Mit einem 30-stelligen Code (mehr brauchst du nicht) kannst du dich auf <b>raetslio.github.io/ato/</b> auf allen Geräten abmelden, das Konto löschen oder ein neues Konto mit den gleichen Daten erstellen. Zum Erstellen, Erneuern und Deaktivieren brauchst du dein Passwort.</p>';
    if (atoCode) {
      h += '<div class="feedback-banner warning" role="status" style="display:block"><b>Dein Code wird nur jetzt angezeigt.</b> Speichere ihn getrennt vom Konto (Passwortmanager, Ausdruck).</div>' +
        '<p style="margin:10px 0 4px"><span class="muted-note">Sicherheitscode</span></p><p style="font:600 1.05rem/1.5 ui-monospace,Menlo,Consolas,monospace;overflow-wrap:anywhere;margin:0 0 8px;user-select:all">' + esc(atoGroup(atoCode)) + '</p>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn btn-sm" onclick="RSAUTH.atoCopy()">Kopieren</button><button type="button" class="btn btn-sm" onclick="RSAUTH.atoSave()">Als Textdatei speichern</button><button type="button" class="btn btn-sm btn-primary" onclick="RSAUTH.atoDone()">Ich habe ihn gespeichert</button></div>';
    } else if (atoAct) {
      h += '<p class="muted-note">' + (atoAct === 'create' ? (i && i.active ? 'Ein neuer Code wird erzeugt. Die bisherigen Codes gelten noch <b>30 Tage</b>, danach nur noch der neue.' : 'Ein Code wird erzeugt.') : 'Der Notfall-Code wird deaktiviert. Aus Sicherheitsgründen gilt er noch <b>30 Tage</b>, erst danach ist er aus.') + ' Bitte bestätige mit deinem Passwort.</p>' +
        field('acct-ato-pw', 'Dein Passwort', 'password', 'current-password') + (capOn() ? '<div id="acct-ato-cap" style="display:flex;justify-content:center;min-height:65px;margin:4px 0"></div>' : '') +
        '<div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn btn-primary" onclick="RSAUTH.atoGo()">' + (atoAct === 'create' ? 'Code erzeugen' : 'Deaktivieren') + '</button><button type="button" class="btn btn-sm" onclick="RSAUTH.atoCancel()">Abbrechen</button></div>';
    } else if (!i) {
      h += atoErr ? '<p class="muted-note">' + esc(atoErr) + '</p><button type="button" class="btn btn-sm" onclick="RSAUTH.atoReload()">Erneut versuchen</button>' : '<p class="muted-note">Wird geladen …</p>';
    } else if (!i.active) {
      h += '<p class="muted-note"><b>Nicht aktiv.</b></p><button type="button" class="btn" onclick="RSAUTH.atoStart(\'create\')">Notfall-Code erstellen</button>';
    } else {
      h += '<p class="muted-note"><b>' + (i.disabling ? 'Wird am ' + esc(atoDate(i.until)) + ' deaktiviert.' : 'Aktiv.') + '</b>' + (i.disabling ? ' Bis dahin gilt der Code weiter.' : (i.olderUntil ? ' Ein älterer Code gilt noch bis ' + esc(atoDate(i.olderUntil)) + '.' : '')) + '</p>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn" onclick="RSAUTH.atoStart(\'create\')">Neuen Code erzeugen</button>' + (i.disabling ? '' : '<button type="button" class="btn" onclick="RSAUTH.atoStart(\'disable\')">Deaktivieren</button>') + '</div>';
    }
    box.innerHTML = h;
    if (atoAct && !atoCode) { atoCapDraw(); var pw = $('acct-ato-pw'); if (pw) pw.addEventListener('keydown', function (e) { if (e.key === 'Enter') RSAUTH.atoGo(); }); }
  }
  async function atoCall(body) {
    try {
      var r = await sb.functions.invoke('ato', { body: body });
      if (r.error) { var st = r.error.context && r.error.context.status; return { ok: false, error: st === 404 ? 'Der Notfall-Code ist noch nicht eingerichtet (Funktion „ato“ fehlt).' : 'Keine Verbindung oder Fehler' + (st ? ' (' + st + ')' : '') + '. Bitte versuche es später erneut.' }; }
      return r.data || { ok: false, error: 'Keine Antwort vom Server.' };
    } catch (e) { return { ok: false, error: 'Keine Verbindung zum Server.' }; }
  }
  async function atoLoad(force) {
    if (!user || !$('acct-atobox')) return;
    if (!hasEmailLogin() || (atoInfo && atoInfo.uid === user.id && !force)) { atoPaint(); return; }
    atoErr = ''; atoPaint();
    var r = await atoCall({ action: 'status' });
    if (r.ok) atoInfo = r; else { atoInfo = null; atoErr = r.error || 'Der Status konnte nicht geladen werden.'; }
    atoPaint();
  }
  Object.assign(window.RSAUTH, {
    atoReload: function () { atoLoad(true); },
    atoStart: function (a) { atoAct = a; msg(''); atoPaint(); },
    atoCancel: function () { atoAct = ''; msg(''); atoPaint(); },
    atoGo: async function () {
      if (atoBusy || !user) return;
      var pw = val('acct-ato-pw'); if (!pw) { msg('Bitte gib dein Passwort ein.', 'warning'); return; }
      if (capOn() && !atoCapT) { msg('Bitte bestätige zuerst das Captcha.', 'warning'); return; }
      atoBusy = true; msg('Wird geprüft …', 'info');
      var r = await atoCall({ action: atoAct, password: pw, captchaToken: atoCapT || undefined });
      atoBusy = false;
      if (!r.ok) { msg(r.error || 'Das hat nicht geklappt.', 'error'); try { if (window.turnstile && capOn()) { atoCapT = ''; window.turnstile.reset(); } } catch (e) {} return; }
      atoInfo = r; var was = atoAct; atoAct = ''; atoCode = r.code || ''; msg(was === 'create' ? 'Code erstellt.' : 'Deaktivierung vorgemerkt: der Code gilt noch 30 Tage.', 'success'); atoPaint();
    },
    atoText: function () { return 'Rätslio? Notfall-Code (Konto-Übernahme)\nSeite: https://raetslio.github.io/ato/\nSicherheitscode: ' + atoGroup(atoCode) + '\n'; },
    atoCopy: function () { try { navigator.clipboard.writeText(atoCode).then(function () { msg('Kopiert.', 'success'); }, function () { msg('Kopieren nicht möglich. Bitte markiere den Code und kopiere ihn von Hand.', 'warning'); }); } catch (e) { msg('Kopieren nicht möglich. Bitte markiere den Code und kopiere ihn von Hand.', 'warning'); } },
    atoSave: function () {
      try { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([RSAUTH.atoText()], { type: 'text/plain' })); a.download = 'raetslio-notfall-code.txt'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000); } catch (e) { msg('Speichern nicht möglich.', 'warning'); }
    },
    atoDone: function () { atoCode = ''; msg(''); atoPaint(); }
  });
