/* Sichere Einstellungskarten im KI-Support. Die KI nennt nur den Namen der Karte; gezeigt werden die echten
   Felder der Einstellungen (mit Captcha, Bestätigung usw.). Eingaben gehen nie an die KI oder in den Chatverlauf. */
(function () {
  var ACC = { profil: 'Profil', m_methods: 'Anmeldemethoden', m_pw: 'Passwort & E-Mail', m_extra: 'Zusätzliche Sicherheit', m_dev: 'Geräte', m_del: 'Konto löschen',
    d_look: 'Design & Farbe', d_use: 'Bedienung', d_pers: 'Personalisierung', ab: 'Arbeitsblätter', erinnerung: 'Erinnerungen', einl: 'Einladen', version: 'Version', abmelden: 'Abmelden' };
  var PUZ = { r_raetslio: ['settings-raetslio', 'Rätslio'], r_sudoku: ['settings-sudoku', 'Sudoku'], r_binoxxo: ['settings-binoxxo', 'Binoxxo'], r_mauer: ['settings-mauer', 'Zahlenmauer'],
    r_labyrinth: ['settings-labyrinth', 'Labyrinth'], r_magic: ['settings-magic', 'Magisches Quadrat'], r_hitori: ['settings-hitori', 'Hitori'], r_suchsel: ['settings-wortsuche', 'Suchsel'], r_escape: ['settings-escape', 'Escape'] };
  var card = null, moved = null, home = null, wasOpen = false;
  function close() {
    if (moved) { moved.open = wasOpen; home.parentNode.insertBefore(moved, home); home.remove(); moved = home = null; }
    if (card) { card.remove(); card = null; if (window.RSAUTH && RSAUTH.cardEnd) RSAUTH.cardEnd(); }
  }
  /* Gibt false zurück, wenn es die Karte nicht gibt. */
  function open(key) {
    var puz = PUZ[key], log = document.getElementById('sc-log');
    if (!log || (!ACC[key] && !puz)) return false;
    close();
    card = document.createElement('section'); card.className = 'rs-karte';
    card.innerHTML = '<div class="rs-karte-kopf"><b></b><button type="button" class="btn btn-sm">Schließen</button></div><p class="muted-note">Sicher: Pünktchen sieht deine Eingaben nicht.</p><div class="rs-karte-body acct-pane"></div>';
    card.querySelector('b').textContent = puz ? 'Einstellungen: ' + puz[1] : ACC[key];
    card.querySelector('button').onclick = close;
    log.parentNode.insertBefore(card, log.nextSibling);
    var body = card.querySelector('.rs-karte-body');
    if (puz) {
      var el = document.getElementById(puz[0]);
      if (!el) { close(); return false; }
      home = document.createComment('rs-karte'); el.parentNode.insertBefore(home, el);
      moved = el; wasOpen = el.open; el.open = true; body.appendChild(el);
    } else RSAUTH.cardRender(key, body);
    try { card.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    return true;
  }
  /* Vor einem Seitenwechsel zurücklegen, damit die Rätsel-Einstellungen wieder an ihrem Platz sind. */
  var sw = window.switchMode;
  if (sw) window.switchMode = function (m) { if (m !== 'support') close(); return sw.apply(this, arguments); };
  window.RSKARTEN = { open: open, close: close };
})();
