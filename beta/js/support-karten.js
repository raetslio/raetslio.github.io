/* Sichere Einstellungskarten im KI-Support. Die KI nennt nur den Namen der Karte; gezeigt werden die echten
   Felder der Einstellungen (mit Captcha, Bestätigung usw.). Eingaben gehen nie an die KI oder in den Chatverlauf. */
(function () {
  /* Jede Einstellung hat ihre eigene Karte: Titel, Bereich, Feld darin, umgebendes Element */
  var ACC = {
    profil_bild: ['Profilbild', 'profil', '#acct-avatar-file', 'div'], profil_name: ['Anzeigename', 'profil', '#acct-name', '.field-group'],
    d_theme: ['Darstellung', 'd_theme'], d_accent: ['Akzentfarbe', 'd_accent'], d_font: ['Schrift', 'd_font'],
    d_num: ['Zahleneingabe', 'd_num'], d_motion: ['Neigen', 'd_motion'], d_zoom: ['Zoomen', 'd_view', '[onchange*="\'zoom\'"]', 'label'],
    d_vivid: ['Kräftigere Farben', 'd_view', '[onchange*="\'vivid\'"]', 'label'], d_calm: ['Bewegung reduzieren', 'd_view', '[onchange*="\'calm\'"]', 'label'],
    d_fav: ['Lieblingsrätsel', 'd_fav'], d_bar: ['Untere Leiste', 'd_bar'],
    ab_name: ['Name auf dem Blatt', 'ab', '[onclick*="nameMode"]', '.field-group'], ab_datum: ['Datum auf dem Blatt', 'ab', '[onclick*="dateMode"]', '.field-group'],
    ab_link: ['Fußzeile', 'ab', '[onchange*="setLink"]', 'label'], ab_titelfeld: ['Titel-Feld', 'ab', '[onchange*="showTitleField"]', 'label'],
    ab_titel: ['Standardtitel', 'ab', '[onchange*="titleDefault"]', '.field-group'], ab_untertitel: ['Untertitel', 'ab', '[onchange*="\'subtitle\'"]', '.field-group'],
    ab_anleitung: ['Spielregeln auf dem Blatt', 'ab', '[onchange*="showInstr"]', 'label'], ab_qr: ['QR-Code für Lösungen', 'ab', '[onchange*="showLoesen"]', 'label'],
    m_link: ['Anmeldemethoden', 'p_link'], passkey: ['Passkey', 'p_passkey'], qr: ['QR-Anmeldung', 'p_qr'], email: ['E-Mail-Adresse', 'p_mail'], passwort: ['Passwort', 'p_pw'],
    zweifa: ['Zwei-Faktor (2FA)', 'p_mfa'], notfall: ['Notfall-Schutz', 'p_ato'], m_dev: ['Geräte', 'm_dev'], m_del: ['Konto löschen', 'm_del'],
    erinnerung: ['Erinnerungen', 'erinnerung'], einl_text: ['Einladungsnachricht', 'einl', '[onchange*="inviteCustom"]', '.panel-subblock'],
    einl_senden: ['Einladung senden', 'einl', '#acct-invite', '.panel-subblock'], version: ['Version', 'version'], abmelden: ['Abmelden', 'abmelden']
  };
  /* Rätsel: Karte = ein Feld, erkannt an einer ID darin */
  var PUZ = {};
  [['sudoku', 'Sudoku', { groesse: 'sudoku-size-presets', eigene: 'sudoku-size-input', stufe: 'sudoku-diff-segmented' }],
    ['suchsel', 'Suchsel', { groesse: 'ws-size-input', ki: 'ws-ai-btn', woerter: 'ws-words-input', richtung: 'dir-h', umlaute: 'ws-umlaut-toggle' }],
    ['binoxxo', 'Binoxxo', { groesse: 'bx-sizes', stufe: 'bx-diffs' }], ['raetslio', 'Rätslio', { groesse: 'rl-sizes', stufe: 'rl-diffs', regeln: 'rl-opt-vflip' }],
    ['hitori', 'Hitori', { groesse: 'ht-sizes', stufe: 'ht-diffs' }], ['magic', 'Magisches Quadrat', { groesse: 'mg-sizes', stufe: 'mg-diffs' }],
    ['mauer', 'Zahlenmauer', { art: 'mw-ops', groesse: 'mw-sizes', stufe: 'mw-diffs' }], ['labyrinth', 'Labyrinth', { groesse: 'mz-sizes' }],
    ['escape', 'Escape', { anzahl: 'esc-counts', stufe: 'esc-diffs', oefter: 'esc-adapt' }]].forEach(function (p) {
    var T = { groesse: 'Größe', eigene: 'eigene Größe', stufe: 'Schwierigkeit', ki: 'Wörter per KI', woerter: 'Wortliste', richtung: 'Wortrichtungen', umlaute: 'Umlaute', regeln: 'Zusatzregeln', art: 'Rechenart', anzahl: 'Anzahl', oefter: 'schwierige Arten öfter' };
    Object.keys(p[2]).forEach(function (n) { PUZ['r_' + p[0] + '_' + n] = [p[2][n], p[1] + ': ' + T[n]]; });
  });
  /* Allgemeine Frage: mehrere einzelne Karten */
  var GRUPPEN = { profil: 'profil_bild,profil_name', d_look: 'd_theme,d_accent,d_font', d_use: 'd_num,d_motion,d_zoom,d_vivid,d_calm', d_pers: 'd_fav,d_bar',
    ab: 'ab_name,ab_datum,ab_link,ab_titelfeld,ab_titel,ab_untertitel,ab_anleitung,ab_qr', m_methods: 'm_link,passkey,qr', m_pw: 'email,passwort', m_extra: 'zweifa,notfall', einl: 'einl_text,einl_senden' };
  Object.keys(PUZ).forEach(function (k) { var g = k.replace(/_[a-z]+$/, ''); GRUPPEN[g] = (GRUPPEN[g] ? GRUPPEN[g] + ',' : '') + k; });
  function part(key, panes, advent) {
    var a = ACC[key]; if (!a) return '';
    var html = panes[key === 'erinnerung' && advent ? 'mail' : a[1]] || '';
    if (!a[2]) return html;
    var t = document.createElement('template'); t.innerHTML = html;
    var el = t.content.querySelector(a[2]), box = el && el.closest(a[3]);
    return box ? box.outerHTML : '';
  }
  /* Alle Karten bleiben offen. Damit sich gleiche Feld-IDs nicht stören, trägt nur die gerade benutzte Konto-Karte ihre IDs. */
  var cards = [], active = null;
  /* Gemerkt werden nur die Kartennamen: Die Karten bleiben auch nach Seitenwechsel und Neuladen offen. */
  var WKEY = 'rs_karte';
  function want() { try { return (sessionStorage.getItem(WKEY) || '').split(',').filter(Boolean); } catch (e) { return []; } }
  function save(l) { try { sessionStorage.setItem(WKEY, l.join(',')); } catch (e) {} }
  function ids(c, on) {
    Array.prototype.forEach.call(c.body.querySelectorAll(on ? '[data-rs-id]' : '[id]'), function (el) {
      /* Nachlade-Behälter kommen nur einmal vor und behalten ihre ID, sonst bliebe die Karte leer */
      if (/^acct-(mfabox|atobox|qrm|passkeys|rem)$/.test(el.id)) return;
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
      if (c.el) { c.home.parentNode.insertBefore(c.el, c.home); c.home.remove(); }
      c.hint.remove(); c.box.remove();
    });
    cards = []; active = null;
    if (had && window.RSAUTH && RSAUTH.cardEnd) RSAUTH.cardEnd();
  }
  /* Gibt false zurück, wenn es die Karte nicht gibt. */
  function open(keys, quiet) {
    var list = [];
    String(keys).split(',').forEach(function (k) { list = list.concat(GRUPPEN[k] ? GRUPPEN[k].split(',') : [k]); });
    var n = 0;
    list.forEach(function (k) { if (one(k, quiet, n === 0)) n++; });
    return n > 0;
  }
  function one(key, quiet, first) {
    var puz = PUZ[key], log = document.getElementById('sc-log');
    if (!log || (!ACC[key] && !puz)) return false;
    var c = cards.filter(function (x) { return x.key === key; })[0];
    if (!c) {
      var el = puz && document.getElementById(puz[0]); el = el && el.closest('.panel-stack > *');
      if (puz && !el) return false;
      var box = document.createElement('section'); box.className = 'rs-karte';
      box.innerHTML = '<div class="rs-karte-kopf"><b></b></div><p class="muted-note">Sicher: Pünktchen sieht deine Eingaben nicht.</p><div class="rs-karte-body acct-pane"></div>';
      box.querySelector('b').textContent = puz ? puz[1] : ACC[key][0];
      /* Die Ankündigung gehört zur Karte: Sie erscheint nur, wenn die Karte wirklich da ist. */
      var hint = document.createElement('div'); hint.className = 'sc-m sc-bot'; hint.textContent = 'Oder direkt hier:';
      c = { key: key, box: box, hint: hint, body: box.querySelector('.rs-karte-body') };
      if (puz) {
        c.home = document.createComment('rs-karte'); el.parentNode.insertBefore(c.home, el);
        c.el = el; c.body.appendChild(el);
      } else {
        var use = function () { activate(c); };
        box.addEventListener('pointerdown', use, true); box.addEventListener('focusin', use, true);
      }
      cards.push(c);
    }
    /* Erneut gefragt: dieselbe Karte rückt nach unten */
    if (first) log.appendChild(c.hint); else c.hint.remove();
    log.appendChild(c.box);
    var l = want().filter(function (k) { return k !== key; }); l.push(key); if (!quiet) save(l);
    if (!c.el) {
      if (active && active !== c) ids(active, false);
      if (active !== c) ids(c, true);
      active = c; RSAUTH.cardRender(key, c.body);
    }
    if (!quiet) try { if (first) c.box.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    return true;
  }
  /* Vor einem Seitenwechsel zurücklegen, damit die Rätsel-Einstellungen wieder an ihrem Platz sind. */
  var sw = window.switchMode;
  if (sw) window.switchMode = function (m) { if (m !== 'support') close(); var r = sw.apply(this, arguments); if (m === 'support') setTimeout(restore, 0); return r; };
  /* Nach dem Neuladen: warten, bis Anmeldung und Hilfe-Seite bereit sind */
  [800, 2000, 4000].forEach(function (t) { setTimeout(restore, t); });
  window.RSKARTEN = { part: part, open: open, close: close, restore: restore, forget: function () { save([]); close(); } };
})();
