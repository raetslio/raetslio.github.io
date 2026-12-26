/* Sichere Einstellungskarten im KI-Support. Die KI nennt nur den Namen der Karte; gezeigt werden die echten
   Felder der Einstellungen (mit Captcha, Bestätigung usw.). Eingaben gehen nie an die KI oder in den Chatverlauf. */
(function () {
  var ACC = { profil: 'Profil', m_methods: 'Anmeldemethoden', m_pw: 'Passwort & E-Mail', m_extra: 'Zusätzliche Sicherheit', m_dev: 'Geräte', m_del: 'Konto löschen',
    d_look: 'Design & Farbe', d_use: 'Bedienung', d_pers: 'Personalisierung', ab: 'Arbeitsblätter', erinnerung: 'Erinnerungen', einl: 'Einladen', version: 'Version', abmelden: 'Abmelden' };
  var PUZ = { r_raetslio: ['settings-raetslio', 'Rätslio'], r_sudoku: ['settings-sudoku', 'Sudoku'], r_binoxxo: ['settings-binoxxo', 'Binoxxo'], r_mauer: ['settings-mauer', 'Zahlenmauer'],
    r_labyrinth: ['settings-labyrinth', 'Labyrinth'], r_magic: ['settings-magic', 'Magisches Quadrat'], r_hitori: ['settings-hitori', 'Hitori'], r_suchsel: ['settings-wortsuche', 'Suchsel'], r_escape: ['settings-escape', 'Escape'] };
  /* Alle Karten bleiben offen. Damit sich gleiche Feld-IDs nicht stören, trägt nur die gerade benutzte Konto-Karte ihre IDs. */
  var cards = [], active = null;
  /* Gemerkt werden nur die Kartennamen: Die Karten bleiben auch nach Seitenwechsel und Neuladen offen. */
  var WKEY = 'rs_karte';
  function want() { try { return (sessionStorage.getItem(WKEY) || '').split(',').filter(Boolean); } catch (e) { return []; } }
  function save(l) { try { sessionStorage.setItem(WKEY, l.join(',')); } catch (e) {} }
  function ids(c, on) {
    Array.prototype.forEach.call(c.body.querySelectorAll(on ? '[data-rs-id]' : '[id]'), function (el) {
      if (on) { el.id = el.getAttribute('data-rs-id'); el.removeAttribute('data-rs-id'); } else { el.setAttribute('data-rs-id', el.id); el.removeAttribute('id'); }
    });
  }
  function activate(c) {
    if (c.el || c === active) return;
    if (active) ids(active, false);
    active = c; ids(c, true);
    RSAUTH.cardFocus(c.key, c.body);
  }
  function restore() {
    var keys = want(), log = document.getElementById('sc-log');
    if (!keys.length || cards.length || !log || log.offsetParent === null || !(window.RSAUTH && RSAUTH.isLoggedIn && RSAUTH.isLoggedIn())) return;
    keys.forEach(function (k) { open(k, true); });
  }
  function close() {
    var had = cards.length;
    cards.forEach(function (c) {
      if (c.el) { c.el.open = c.wasOpen; c.home.parentNode.insertBefore(c.el, c.home); c.home.remove(); }
      c.hint.remove(); c.box.remove();
    });
    cards = []; active = null;
    if (had && window.RSAUTH && RSAUTH.cardEnd) RSAUTH.cardEnd();
  }
  /* Gibt false zurück, wenn es die Karte nicht gibt. */
  function open(key, quiet) {
    var puz = PUZ[key], log = document.getElementById('sc-log');
    if (!log || (!ACC[key] && !puz)) return false;
    var c = cards.filter(function (x) { return x.key === key; })[0];
    if (!c) {
      var el = puz && document.getElementById(puz[0]);
      if (puz && !el) return false;
      var box = document.createElement('section'); box.className = 'rs-karte';
      box.innerHTML = '<div class="rs-karte-kopf"><b></b></div><p class="muted-note">Sicher: Pünktchen sieht deine Eingaben nicht.</p><div class="rs-karte-body acct-pane"></div>';
      box.querySelector('b').textContent = puz ? 'Einstellungen: ' + puz[1] : ACC[key];
      /* Die Ankündigung gehört zur Karte: Sie erscheint nur, wenn die Karte wirklich da ist. */
      var hint = document.createElement('div'); hint.className = 'sc-m sc-bot'; hint.textContent = 'Oder direkt hier:';
      c = { key: key, box: box, hint: hint, body: box.querySelector('.rs-karte-body') };
      if (puz) {
        c.home = document.createComment('rs-karte'); el.parentNode.insertBefore(c.home, el);
        c.el = el; c.wasOpen = el.open; el.open = true; c.body.appendChild(el);
      } else {
        var use = function () { activate(c); };
        box.addEventListener('pointerdown', use, true); box.addEventListener('focusin', use, true);
      }
      cards.push(c);
    }
    /* Erneut gefragt: dieselbe Karte rückt nach unten */
    log.appendChild(c.hint); log.appendChild(c.box);
    var l = want().filter(function (k) { return k !== key; }); l.push(key); if (!quiet) save(l);
    if (!c.el) {
      if (active && active !== c) ids(active, false);
      if (active !== c) ids(c, true);
      active = c; RSAUTH.cardRender(key, c.body);
    }
    if (!quiet) try { c.box.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    return true;
  }
  /* Vor einem Seitenwechsel zurücklegen, damit die Rätsel-Einstellungen wieder an ihrem Platz sind. */
  var sw = window.switchMode;
  if (sw) window.switchMode = function (m) { if (m !== 'support') close(); var r = sw.apply(this, arguments); if (m === 'support') setTimeout(restore, 0); return r; };
  /* Nach dem Neuladen: warten, bis Anmeldung und Hilfe-Seite bereit sind */
  [800, 2000, 4000].forEach(function (t) { setTimeout(restore, t); });
  window.RSKARTEN = { open: open, close: close, restore: restore, forget: function () { save([]); close(); } };
})();
