/* Sichere Einstellungskarten im KI-Support. Die KI nennt nur den Namen der Karte; gezeigt werden die echten
   Felder der Einstellungen (mit Captcha, Bestätigung usw.). Eingaben gehen nie an die KI oder in den Chatverlauf. */
(function () {
  var ACC = { profil: 'Profil', m_methods: 'Anmeldemethoden', m_pw: 'Passwort & E-Mail', m_extra: 'Zusätzliche Sicherheit', m_dev: 'Geräte', m_del: 'Konto löschen',
    d_look: 'Design & Farbe', d_use: 'Bedienung', d_pers: 'Personalisierung', ab: 'Arbeitsblätter', erinnerung: 'Erinnerungen', einl: 'Einladen', version: 'Version', abmelden: 'Abmelden' };
  var PUZ = { r_raetslio: ['settings-raetslio', 'Rätslio'], r_sudoku: ['settings-sudoku', 'Sudoku'], r_binoxxo: ['settings-binoxxo', 'Binoxxo'], r_mauer: ['settings-mauer', 'Zahlenmauer'],
    r_labyrinth: ['settings-labyrinth', 'Labyrinth'], r_magic: ['settings-magic', 'Magisches Quadrat'], r_hitori: ['settings-hitori', 'Hitori'], r_suchsel: ['settings-wortsuche', 'Suchsel'], r_escape: ['settings-escape', 'Escape'] };
  var card = null, moved = null, home = null, wasOpen = false;
  /* Gemerkt wird nur der Kartenname: Die Karte bleibt offen, auch nach Seitenwechsel und Neuladen. */
  var WKEY = 'rs_karte';
  function want(v) { try { if (v === undefined) return sessionStorage.getItem(WKEY) || ''; if (v) sessionStorage.setItem(WKEY, v); else sessionStorage.removeItem(WKEY); } catch (e) {} return ''; }
  function restore() {
    var key = want(), log = document.getElementById('sc-log');
    if (!key || card || !log || log.offsetParent === null || !(window.RSAUTH && RSAUTH.isLoggedIn && RSAUTH.isLoggedIn())) return;
    open(key, true);
  }
  function close() {
    if (moved) { moved.open = wasOpen; home.parentNode.insertBefore(moved, home); home.remove(); moved = home = null; }
    if (card) { card.remove(); card = null; if (window.RSAUTH && RSAUTH.cardEnd) RSAUTH.cardEnd(); }
  }
  function merken(alt, key) {
    var name = PUZ[key] ? 'Einstellungen: ' + PUZ[key][1] : ACC[key];
    if (!name) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-sm rs-karte-wieder';
    b.textContent = name + ' wieder öffnen'; b.onclick = function () { if (open(key)) b.remove(); };
    alt.parentNode.insertBefore(b, alt);
  }
  /* Gibt false zurück, wenn es die Karte nicht gibt. */
  function open(key, quiet) {
    var puz = PUZ[key], log = document.getElementById('sc-log');
    if (!log || (!ACC[key] && !puz)) return false;
    /* Nur eine Karte kann aktiv sein (Feld-IDs). Die alte hinterlässt an ihrer Stelle einen Knopf. */
    if (card && card.isConnected) merken(card, want());
    close();
    card = document.createElement('section'); card.className = 'rs-karte';
    card.innerHTML = '<div class="rs-karte-kopf"><b></b></div><p class="muted-note">Sicher: Pünktchen sieht deine Eingaben nicht.</p><div class="rs-karte-body acct-pane"></div>';
    card.querySelector('b').textContent = puz ? 'Einstellungen: ' + puz[1] : ACC[key];
    want(key);
    log.appendChild(card);
    var body = card.querySelector('.rs-karte-body');
    if (puz) {
      var el = document.getElementById(puz[0]);
      if (!el) { close(); return false; }
      home = document.createComment('rs-karte'); el.parentNode.insertBefore(home, el);
      moved = el; wasOpen = el.open; el.open = true; body.appendChild(el);
    } else RSAUTH.cardRender(key, body);
    if (!quiet) try { card.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    return true;
  }
  /* Vor einem Seitenwechsel zurücklegen, damit die Rätsel-Einstellungen wieder an ihrem Platz sind. */
  var sw = window.switchMode;
  if (sw) window.switchMode = function (m) { if (m !== 'support') close(); var r = sw.apply(this, arguments); if (m === 'support') setTimeout(restore, 0); return r; };
  /* Nach dem Neuladen: warten, bis Anmeldung und Hilfe-Seite bereit sind */
  [800, 2000, 4000].forEach(function (t) { setTimeout(restore, t); });
  window.RSKARTEN = { open: open, close: close, restore: restore, forget: function () { want(''); close(); } };
})();
