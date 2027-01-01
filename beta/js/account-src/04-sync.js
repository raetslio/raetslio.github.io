  /* ---------- Sync-Kern ---------- */
  function localHefts() {
    var out = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && k.indexOf(BK_PRE) === 0) { try { out['heft:' + k.slice(BK_PRE.length)] = JSON.parse(localStorage.getItem(k)); } catch (e) {} }
    }
    return out;
  }
  async function localApp() { try { var a = window.notebookAppApi; return a && a.getAppState ? await a.getAppState() : null; } catch (e) { return null; } }
  function setStatus(text) { lastMsg = text; var el = $('acct-sync'); if (el) el.textContent = text; }

  function rebuildIdx() {
    var list = [], keep = null;
    var hs = localHefts();
    Object.keys(hs).forEach(function (k) { list.push({ id: k.slice(5), name: hs[k].name || 'Heft' }); });
    try { keep = JSON.parse(localStorage.getItem(BK_IDX) || 'null'); } catch (e) {}
    var cur = keep && keep.current && list.some(function (x) { return x.id === keep.current; }) ? keep.current : (list[0] ? list[0].id : null);
    localStorage.setItem(BK_IDX, JSON.stringify({ current: cur, list: list }));
  }

  /* ---------- Daten nur hinzufügen (Geräte-Übernahme) ---------- */
  function addData(data) {
    var added = { hefte: 0, verlauf: 0, spiele: 0 };
    hefteOf(data).forEach(function (x) {
      var key = BK_PRE + x.id, ex = localStorage.getItem(key);
      if (ex !== null) {
        var e = parseJ(ex); if (e && hash(e) === hash(x.d)) return;
        key = BK_PRE + x.id + '-i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
        x.d.name = (x.d.name || 'Heft') + ' (importiert)';
      }
      try { localStorage.setItem(key, JSON.stringify(x.d)); added.hefte++; } catch (e2) {}
    });
    Object.keys(SP).forEach(function (sk) {
      var inc = histOf(data, sk), mod = window[SP[sk].mod]; if (!inc || !inc.items.length || !mod) return;
      var cur = histOf(Object.keys(localStorage).reduce(function (o, k) { if (k === SP[sk].ls) o[k] = localStorage.getItem(k); return o; }, {}), sk) || { items: [], del: {} };
      var have = {}; cur.items.forEach(function (it) { have[it.id] = 1; });
      var merged = mod.merge(cur, { items: inc.items, del: {} });
      try { localStorage.setItem(SP[sk].ls, JSON.stringify(merged)); } catch (e3) { return; }
      merged.items.forEach(function (it) { if (!have[it.id]) added[sk]++; });
    });
    if (added.hefte) rebuildIdx();
    return added;
  }
  function addedText(a) {
    var parts = [];
    if (a.hefte) parts.push(a.hefte + (a.hefte === 1 ? ' Heft' : ' Hefte'));
    if (a.verlauf) parts.push(a.verlauf + ' Druckverlauf-' + (a.verlauf === 1 ? 'Eintrag' : 'Einträge'));
    if (a.spiele) parts.push(a.spiele + ' Spielverlauf-' + (a.spiele === 1 ? 'Eintrag' : 'Einträge'));
    return parts.length ? parts.join(', ') + ' hinzugefügt.' : 'Es gab nichts Neues zu ergänzen.';
  }
  var pendingImport = null;
  function guestSnap() { return parseJ(localStorage.getItem(NS_PRE + 'guest')); }
  function guestSummary() { var g = guestSnap(); if (!g) return null; var sm = summarize(g); return (sm.nH || sm.nV || sm.nS) ? { snap: g, sm: sm } : null; }
  function checkImport() { /* Konto ist Pflicht: keine Nachfrage mehr zur Übernahme von Gerätedaten */ }
  /* Nach dem Erstellen eines Kontos: Name und Profilbild abfragen (optional) */
  function profNewMail() { try { return localStorage.getItem('rs_prof_new') || ''; } catch (e) { return ''; } }
  function checkProf() {
    if (!user || switching) return;
    var md = user.user_metadata || {};
    if (md.prof_done) { try { localStorage.removeItem('rs_prof_new'); } catch (e) {} return; } /* auf einem anderen Gerät schon erledigt */
    if (!profNewMail()) { /* Erste Anmeldung über Google/GitHub: Konto ist gerade erst entstanden */
      var ap = (user.app_metadata || {}).provider, c = Date.parse(user.created_at), l = Date.parse(user.last_sign_in_at);
      if (ap && ap !== 'email' && isFinite(c) && isFinite(l) && Math.abs(l - c) < 15 * 60 * 1000) { try { localStorage.setItem('rs_prof_new', String(user.email || '').toLowerCase()); } catch (e) {} }
    }
    if (!profNewMail()) return;
    if (profNewMail() !== String(user.email || '').toLowerCase()) return;
    if (view === 'recovery' || view === 'import' || needWelcome()) return;
    view = 'profsetup'; RSAUTH.open();
  }
  function themeBlock() {
    var cur = (window.appState && appState.theme) || 'system';
    var ic = function (p, x) { return '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>'; };
    var opts = [['light', 'Hell', ic('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>')], ['dark', 'Dunkel', ic('<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>')], ['system', 'Gerät', ic('<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>')]];
    var apple = /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (apple) {
      /* Apple-Geräte: das echte Auswahlmenü von iOS/macOS (ohne Symbole) statt unseres Wählers */
      return '<div class="panel-subblock"><span class="label">Darstellung</span><div class="rs-native-row"><span class="rs-native-ic" id="acct-theme-ic" aria-hidden="true">' + opts.map(function (o) {
        return '<span data-ic="' + o[0] + '"' + (cur === o[0] ? '' : ' hidden') + '>' + o[2] + '</span>';
      }).join('') + '</span><select id="acct-theme" data-theme-select class="select-control rs-native-select" aria-label="Darstellung" onchange="RSAUTH.setTheme(this.value)">' + opts.map(function (o) {
        return '<option value="' + o[0] + '"' + (cur === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></div><p class="muted-note">„Gerät“ folgt der Einstellung deines Geräts.</p></div>';
    }
    return '<div class="panel-subblock"><span class="label">Darstellung</span><div id="acct-theme" class="segmented rs-lq rs-icons">' + opts.map(function (o) {
      return '<button type="button" class="seg-btn" aria-label="' + o[1] + '" title="' + o[1] + '" data-theme-opt="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '" onclick="RSAUTH.setTheme(\'' + o[0] + '\')">' + o[2] + '</button>';
    }).join('') + '</div><p class="muted-note" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">' + opts[2][2].replace('class="icon-svg"', 'class="icon-svg" style="width:16px;height:16px"') + ' folgt der Einstellung deines Geräts.</p></div>';
  }
  var IC_AB = '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>';
  var IC_DS = '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.7-1.6 1.6-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7" r="1"/></svg>';
  var INVITE_DEF = 'Hallo, probier mal Rätslio?!';
  function inviteCustom() { try { return localStorage.getItem('rs_invite_custom') === '1'; } catch (x) { return false; } }
  function inviteMsgGet() { var m = null; try { m = localStorage.getItem('rs_invite_msg'); } catch (x) {} return m === null ? INVITE_DEF : m; }
  function invitePreviewText() {
    var c = inviteCustom() ? inviteMsgGet().trim() : '';
    return c ? esc(c).replace(/\n/g, '<br>') : '<b>' + esc((user && user.email) || 'deine Adresse') + '</b> hat dich zu Rätslio? eingeladen. Nimm die Einladung an, um dein Konto zu bestätigen.';
  }
  function invitePreview() {
    var F = 'font-family:Arial,Helvetica,sans-serif;';
    return '<div class="panel-subblock"><span class="label">Vorschau der E-Mail</span><p class="muted-note">So sieht die Einladung für die eingeladene Person aus' + (inviteCustom() ? ' (mit deiner Nachricht)' : ' (mit dem Standardtext)') + '.</p>' +
      '<div style="background:#e9eef2;border-radius:12px;padding:18px 10px;color:#44525c">' +
      '<div style="text-align:center;padding:0 0 12px;' + F + 'font-size:26px;font-weight:bold;color:#3c5a6e;letter-spacing:-.5px">Rätslio<img src="/beta/icons/rl-512.png" width="28" height="28" alt="?" style="vertical-align:middle;margin-left:5px;border-radius:7px"></div>' +
      '<div style="background:#fff;border-radius:14px;padding:22px 20px;border-top:5px solid #3c5a6e;max-width:480px;margin:0 auto;' + F + '">' +
      '<div style="font-size:19px;font-weight:bold;color:#2b3a44;padding:0 0 10px">Du wurdest eingeladen</div>' +
      '<div id="acct-invite-prev" style="font-size:14px;line-height:1.6;color:#44525c;padding:0 0 16px;overflow-wrap:anywhere">' + invitePreviewText() + '</div>' +
      '<div style="text-align:center;padding:0 0 16px"><span style="display:inline-block;background:#3c5a6e;color:#fff;font-size:14px;font-weight:bold;padding:11px 24px;border-radius:10px">Einladung annehmen</span></div>' +
      '<div style="font-size:12px;line-height:1.6;color:#7a8892;padding:10px 0 0;border-top:1px solid #e3e9ee">Du kennst die einladende Person nicht? Dann ignoriere diese E-Mail.</div></div>' +
      '<div style="text-align:center;padding:12px 0 0;' + F + 'font-size:11px;color:#8a97a0">Rätslio?</div></div></div>';
  }
  function details(key, icon, title, inner) {
    if (flatMode) return '<div class="acct-flat">' + inner + '</div>';
    return '<details class="acct-sec" id="acct-sec-' + key + '"' + (secOpen[key] ? ' open' : '') + ' ontoggle="RSAUTH.secToggle(\'' + key + '\',this.open)"><summary>' + icon + '<span>' + title + '</span></summary>' + inner + '</details>';
  }
  function accentBlock() {
    var cur = (window.appState && appState.accent) || 'default';
    var cols = { 'default': '#3c5a6e', green: '#3f6e49', orange: '#a8573a', violet: '#6a4f8c', rose: '#a03b52', teal: '#1f7a7a' };
    var isCustom = /^custom:#[0-9a-fA-F]{6}$/.test(cur), cv = isCustom ? cur.slice(7) : '#3c5a6e';
    var customSw = '<label class="acct-swatch acct-swatch-custom" title="Eigene Farbe" aria-label="Eigene Farbe wählen" style="position:relative;display:inline-block;background:' + (isCustom ? cv : 'conic-gradient(#e0554a,#e8b53b,#5fb760,#3bb5c9,#5a6ad6,#b25cc8,#e0554a)') + '"' + (isCustom ? ' aria-pressed="true"' : ' aria-pressed="false"') + '><input type="color" value="' + cv + '" style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;border:0;padding:0" oninput="RSAUTH.setAccentCustom(this.value,false)" onchange="RSAUTH.setAccentCustom(this.value,true)"></label>';
    return '<div class="panel-subblock"><span class="label">Akzentfarbe</span><div id="acct-accent" style="display:flex;flex-wrap:wrap;gap:10px">' + Object.keys(cols).map(function (k) {
      var nm = (window.RS_ACCENTS && RS_ACCENTS[k] && RS_ACCENTS[k].name) || k;
      return '<button type="button" class="acct-swatch" title="' + nm + '" aria-label="' + nm + '" aria-pressed="' + (cur === k) + '" style="background:' + cols[k] + '" onclick="RSAUTH.setAccent(\'' + k + '\')"></button>';
    }).join('') + customSw + '</div><p class="muted-note">Der bunte Kreis öffnet die Farbauswahl für eine eigene Farbe.</p></div>';
  }
  function fontBlock() {
    var P = window.rsViewPrefs; if (!P || !P.getFont) return '';
    var f = P.getFont();
    function o(v, t) { return '<option value="' + v + '"' + (f === v ? ' selected' : '') + '>' + t + '</option>'; }
    return '<div class="panel-subblock"><span class="label">Schrift</span><select class="select-control" aria-label="Schrift" onchange="RSAUTH.setFont(this.value)">' + o('sans', 'Rätslio Sans (Standard)') + o('classic', 'Outfit und Hanken Grotesk') + '</select><p class="muted-note">Nur die gewählte Schrift wird geladen. Gilt nur auf diesem Gerät.</p></div>';
  }
  /* Startbildschirm-Icon: immer dasselbe (kein Auswahl-Menü mehr). Rätslio-Blau mit dezentem Raster, weißem Zeichen und orangem Pünktchen: iOS dunkelt es im Dunkelmodus selbst ab. Gilt für neu hinzugefügte Web-Apps. */
  function hiApply() {
    try {
      Array.prototype.slice.call(document.querySelectorAll('link[rel="apple-touch-icon"],link[rel="apple-touch-icon-precomposed"]')).forEach(function (l) { l.parentNode.removeChild(l); });
      var a = document.createElement('link'); a.rel = 'apple-touch-icon'; a.setAttribute('sizes', '180x180'); a.href = '/beta/startbildschirm/icons/heim-180.png?v=beta1'; document.head.appendChild(a);
      var m = document.querySelector('link[rel="manifest"]');
      if (!m) { m = document.createElement('link'); m.rel = 'manifest'; document.head.appendChild(m); }
      m.href = '/beta/manifest.webmanifest';
    } catch (e) {}
  }
  hiApply();
  function viewBlock() {
    var P = window.rsViewPrefs; if (!P) return '';
    function row(k, label, hint) {
      return '<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" style="margin-top:3px"' + (P.get(k) ? ' checked' : '') + ' onchange="RSAUTH.setView(\'' + k + '\',this.checked)"><span>' + label + '<span class="muted-note" style="display:block">' + hint + '</span></span></label>';
    }
    return '<div class="panel-subblock"><span class="label">Bedienung</span>' +
      row('zoom', 'Zoomen erlauben', 'Mit zwei Fingern oder Doppeltippen vergrößern. Aus: die Seite lässt sich nicht versehentlich vergrößern.') +
      row('vivid', 'Kräftigere Farben', 'Schrift wird richtig schwarz (im dunklen Modus weiß), Farben leuchten stärker. Ohne zusätzliche Rahmen.') +
      calmSelect() +
      '<p class="muted-note">Gilt nur auf diesem Gerät.</p></div>';
  }
  function calmSelect() {
    if (!window.rsCalm) return '';
    var v = rsCalm.get();
    function o(k, x) { return '<option value="' + k + '"' + (v === k ? ' selected' : '') + '>' + x + '</option>'; }
    return '<div style="margin:10px 0 6px">Bewegung reduzieren<select class="select-control" aria-label="Bewegung reduzieren" style="margin-top:6px" onchange="RSAUTH.setCalm(this.value)">' + o('device', 'Wie Gerät (Standard)') + o('on', 'An') + o('off', 'Aus') + '</select><span class="muted-note" style="display:block">An schaltet Animationen und Übergänge weitgehend ab. Hilft bei Schwindel oder wenn es ruhiger sein soll.</span></div>';
  }
  function wakeBlock() { return window.rsAwake ? rsAwake.html() : ''; }
  function numBlock() {
    var v = window.rsNumInput ? rsNumInput() : 'device';
    function o(k, x) { return '<option value="' + k + '"' + (v === k ? ' selected' : '') + '>' + x + '</option>'; }
    return '<div class="panel-subblock"><span class="label">Zahlen eingeben (Handy und Tablet)</span><select class="select-control" aria-label="Zahlen eingeben" onchange="RSAUTH.setNum(this.value)">' + o('device', 'Tastatur meines Geräts (Standard)') + o('site', 'Zahlenfeld der Website') + '</select><p class="sub" style="margin:6px 0 0;font-size:.85rem">Bei Zahlenmauer, Magischem Quadrat und Hitori gilt die Änderung nach dem nächsten Öffnen des Rätsels.</p></div>';
  }
  function motionBlock() {
    if (!window.rsMotion || !rsMotion.supported()) return '';
    return '<div class="panel-subblock"><span class="label">Sudoku mit Bewegung</span><label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" style="margin-top:3px"' + (rsMotion.get() ? ' checked' : '') + ' onchange="RSAUTH.setMotion(this)"><span>Felder durch Neigen wechseln<span class="muted-note" style="display:block">Das Handy neigen und kurz halten: nach rechts oder links für das Feld daneben, mit der Oberkante vom Körper weg für das Feld darüber, zur Brust hin für das Feld darunter. Nur im Hochformat. Gilt nur auf diesem Gerät.</span></span></label>' + (rsMotion.get() ? '<div style="margin:4px 0 8px"><span class="label" style="display:block">Empfindlichkeit</span><input type="range" min="0" max="100" step="1" value="' + rsMotion.sens() + '" aria-label="Empfindlichkeit der Neigung" style="width:100%" oninput="rsMotion.setSens(this.value);document.getElementById(\'rs-sens-txt\').textContent=rsMotion.sensText()"><span style="display:flex;justify-content:space-between;font-size:.8rem;opacity:.75"><span>Leicht</span><span>Standard</span><span>Schwer</span></span><span id="rs-sens-txt" class="muted-note" style="display:block;margin-top:4px">' + rsMotion.sensText() + '</span><span class="muted-note" style="display:block">Links wechselt das Feld schon bei kleiner Drehung und kurzem Halten, rechts braucht es eine größere Drehung und längeres Halten. In der Mitte gelten die Standardwerte (25° und 0,2 Sekunden).</span></div>' : '') + (rsMotion.denied && rsMotion.denied() ? '<span style="display:block;margin:6px 0;padding:10px 12px;border-radius:10px;background:#b3261e;color:#fff;font-size:.9rem;line-height:1.35" role="alert">Der Zugriff auf Bewegung und Ausrichtung wurde abgelehnt. iPhone: Safari bzw. die App ganz beenden (im App-Wechsler nach oben wegwischen), neu öffnen, den Schalter erneut einschalten und „Erlauben“ wählen. Nur Website-Daten löschen reicht oft nicht. Android: in den Website-Einstellungen des Browsers „Bewegungssensoren“ erlauben.</span>' : '') + '</div>';
  }
  function favBlock() {
    var F = window.rsFav; if (!F) return '';
    var c = F.get();
    var o = Object.keys(F.names).map(function (k) { return '<option value="' + k + '"' + (c === k ? ' selected' : '') + '>' + F.names[k] + '</option>'; }).join('');
    return '<div class="panel-subblock"><span class="label">Lieblingsrätsel</span><select class="select-control" aria-label="Lieblingsrätsel" onchange="RSAUTH.setFav(this.value)">' + o + '</select><p class="muted-note">Deine Lieblingsrätselart steht am Handy unten in der Leiste statt „Rätslio“ und ist im Menü und auf der Startseite die erste. Gilt nur auf diesem Gerät.</p></div>';
  }
  function barPickBlock() { try { return window.rsNav && rsNav.pickHtml ? rsNav.pickHtml() : ''; } catch (e) { return ''; } }
  /* Sprache der Anleitungen mit Info-Knopf */
  function langBlock() {
    if (!window.appState || !window.RS_ANL_NAMES) return '';
    var v = rsLang();
    var o = Object.keys(RS_ANL_NAMES).map(function (k) { return '<option value="' + k + '"' + (v === k ? ' selected' : '') + '>' + RS_ANL_NAMES[k] + '</option>'; }).join('');
    return '<div class="panel-subblock"><div style="display:flex;align-items:center;gap:8px"><span class="label">Sprache der Anleitungen</span><button type="button" class="btn btn-sm" aria-label="Info zur Sprache" aria-expanded="false" style="border-radius:50%;width:28px;height:28px;min-height:0;padding:0;font-style:italic" onclick="var c=this.parentNode.parentNode.querySelector(\'[data-langinfo]\');c.hidden=!c.hidden;this.setAttribute(\'aria-expanded\',String(!c.hidden))">i</button></div>' +
      '<div data-langinfo style="margin:6px 0;padding:10px 12px;border:1px solid currentColor;border-radius:12px" hidden>Übersetzt werden nur die Anleitungen und Spielregeln der Rätsel (beim Spielen, auf Arbeitsblättern und im Rätselheft). Alles andere bleibt Deutsch.</div>' +
      '<select class="select-control" aria-label="Sprache der Anleitungen" onchange="RSAUTH.setAb(\'lang\',this.value)">' + o + '</select></div>';
  }
  function designSection() { return details('des', IC_DS, 'Design', langBlock() + themeBlock() + favBlock() + barPickBlock() + accentBlock() + fontBlock() + wakeBlock() + numBlock() + motionBlock() + viewBlock()); }
  function abBlock() {
    var p = (window.appState && appState.print) || {}, nm = p.nameMode === 'account' ? 'account' : 'line', dm = p.dateMode === 'line' ? 'line' : 'today', sl = p.showLink !== false;
    function row(key, label, cur, opts) {
      return '<div class="field-group"><span class="field-label">' + label + '</span><div style="display:flex;flex-wrap:wrap;gap:8px">' + opts.map(function (o) {
        return '<button type="button" class="btn btn-sm' + (cur === o[0] ? ' btn-primary' : '') + '" aria-pressed="' + (cur === o[0]) + '" onclick="RSAUTH.setAb(\'' + key + '\',\'' + o[0] + '\')">' + o[1] + '</button>';
      }).join('') + '</div></div>';
    }
    function txt(key, label, cur, ph) {
      return '<div class="field-group"><label class="field-label">' + label + '</label><input class="input-control" type="text" maxlength="80" value="' + esc(cur || '') + '" placeholder="' + esc(ph) + '" onchange="RSAUTH.setAb(\'' + key + '\',this.value)"></div>';
    }
    var inner = '<div class="panel-subblock">' +
      row('nameMode', 'Name vorausfüllen', nm, [['line', 'Schreiblinie'], ['account', 'Name des Kontos']]) +
      row('dateMode', 'Datum vorausfüllen', dm, [['today', 'Datum des Tages'], ['line', 'Schreiblinie']]) +
      '<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" style="margin-top:3px"' + (sl ? ' checked' : '') + ' onchange="RSAUTH.setLink(this.checked)"><span>Link unten als Fußzeile anzeigen<span class="muted-note" style="display:block">Druckt „raetslio.github.io“ unten auf das Blatt. Ausgeschaltet bleibt die Fußzeile leer.</span></span></label>' +
      '<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" style="margin-top:3px"' + (p.showTitleField ? ' checked' : '') + ' onchange="RSAUTH.setAb(\'showTitleField\',this.checked)"><span>Titel-Feld im Druckfenster anzeigen<span class="muted-note" style="display:block">Damit kannst du das Arbeitsblatt vor dem Drucken umbenennen.</span></span></label>' +
      txt('titleDefault', 'Eigener Standardtitel', p.titleDefault, 'z. B. Rätselspaß (leer = Name des Rätsels)') +
      txt('subtitle', 'Untertitel / Kopfzeile', p.subtitle, 'z. B. Klasse 5b oder Hausaufgabe') +
      '<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" style="margin-top:3px"' + (p.showInstr !== false ? ' checked' : '') + ' onchange="RSAUTH.setAb(\'showInstr\',this.checked)"><span>Anleitung / Spielregeln auf dem Blatt anzeigen</span></label>' +
      '<label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="checkbox" style="margin-top:3px"' + (p.showLoesen !== false ? ' checked' : '') + ' onchange="RSAUTH.setAb(\'showLoesen\',this.checked)"><span>QR-Code und Kurzcode für die Lösungen auf das Blatt drucken<span class="muted-note" style="display:block">Ausgeschaltet wird „Lösen“ auch im Menü, in der unteren Leiste und auf der Startseite ausgeblendet.</span></span></label>' +
      '<p class="muted-note">Gilt für das Druckfenster. Name und Datum kannst du dort weiterhin von Hand ändern.</p></div>';
    return details('ab', IC_AB, 'Arbeitsblätter', inner);
  }
  /* Löschliste für Hefte: gelöschte Hefte werden mit ID und Zeitpunkt vermerkt (Zeile „heftdel“ in user_data) und auf allen Geräten
     entfernt. Wert > 0 = gelöscht, Wert < 0 = wieder angelegt (z. B. Import). Der jüngere Eintrag je ID gilt. So kann ein zweites Gerät
     gelöschte Hefte nie mehr hochladen, auch wenn sich dort der Vergleichswert (Hash) geändert hat. */
  var inSyncRm = false, pendingSync = false;
  function tombKey() { return 'rs_hdel_' + (user ? user.id : ''); }
  function getTomb() { try { var t = JSON.parse(localStorage.getItem(tombKey()) || '{}'); return t && typeof t === 'object' ? t : {}; } catch (e) { return {}; } }
  function setTomb(t) { try { localStorage.setItem(tombKey(), JSON.stringify(t)); } catch (e) {} }
  function mergeTomb(a, b) {
    var o = {}; [a, b].forEach(function (t) { Object.keys(t || {}).forEach(function (id) { var v = +t[id]; if (!v) return; if (!(id in o) || Math.abs(v) > Math.abs(o[id])) o[id] = v; }); });
    var cut = Date.now() - 180 * 864e5; Object.keys(o).forEach(function (id) { if (Math.abs(o[id]) < cut) delete o[id]; });
    return o;
  }
  async function waitSync() { for (var i = 0; i < 24 && syncing; i++) await new Promise(function (r) { setTimeout(r, 250); }); await sync(); }

  async function sync() {
    if (!sb || !user || switching) return;
    if (syncing) { pendingSync = true; return; } /* Änderung während laufender Synchronisierung: danach sofort nachholen */
    syncing = true; setStatus('Synchronisiere …');
    var needReload = false;
    try {
      var res = await sb.from('user_data').select('k,v,updated_at'); if (res.error) throw res.error;
      if ((!aliveChecked || Date.now() - aliveAt > 55000) && !(await checkAlive())) { syncing = false; return; }
      var remote = {}; res.data.forEach(function (r) { remote[r.k] = r.v; });
      if ('profile' in remote) {
        var pa = remote.profile && remote.profile.avatar != null ? remote.profile.avatar : null, pn = remote.profile && remote.profile.name || ''; delete remote.profile;
        if (pa !== avatarCustom || pn !== nameCustom) { avatarCustom = pa; nameCustom = pn; setAvCache(pa); try { if (pn) localStorage.setItem(nmKey(), pn); else localStorage.removeItem(nmKey()); } catch (e) {} renderBtn(); var ab = $('acct-body'); if (ab && user && view !== 'import' && !ab.contains(document.activeElement)) render(); }
      }
      var local = localHefts(), app = await localApp();
      if (!app && typeof window.saveStateToHost === 'function') { try { await window.saveStateToHost(); app = await localApp(); } catch (e) {} }
      if (app) { if (app.nav) { app = Object.assign({}, app); delete app.nav; } local.appstate = app; }
      try { var nv = window.rsNav && rsNav.get ? rsNav.get() : null; if (nv) local.nav = nv; } catch (e) {}
      Object.keys(SP).forEach(function (sk) {
        var lv = null; try { lv = JSON.parse(localStorage.getItem(SP[sk].ls) || 'null'); } catch (e) {}
        if (lv && Array.isArray(lv.items)) local[sk] = lv;
      });
      var H = getH(), toPush = {}, toDel = [];
      var remoteTomb = (remote.heftdel && remote.heftdel.ids) || {}; delete remote.heftdel;
      var tomb = mergeTomb(remoteTomb, getTomb());
      Object.keys(tomb).forEach(function (id) {
        if (tomb[id] < 0) return; var hk = 'heft:' + id;
        if (hk in local) { inSyncRm = true; try { localStorage.removeItem(BK_PRE + id); } catch (e) {} inSyncRm = false; delete local[hk]; needReload = true; }
        if (hk in remote) { toDel.push(hk); delete remote[hk]; }
        delete H[hk];
      });
      setTomb(tomb);
      if (Object.keys(tomb).length && hash({ ids: tomb }) !== hash({ ids: remoteTomb })) toPush.heftdel = { ids: tomb };
      var remoteHeft = Object.keys(remote).some(function (k) { return k.indexOf('heft:') === 0; });
      var keys = {}; Object.keys(local).concat(Object.keys(remote)).forEach(function (k) { keys[k] = 1; });
      Object.keys(keys).forEach(function (k) {
        var inL = k in local, inR = k in remote, h = H[k];
        var hl = inL ? hash(local[k]) : null, hr = inR ? hash(remote[k]) : null;
        function applyRemote() {
          if (k === 'appstate') { if (window.notebookAppApi && window.notebookAppApi.setAppState) { var ra = Object.assign({}, remote[k]); delete ra.nav; window.notebookAppApi.setAppState(ra); needReload = true; } }
          else if (k === 'nav') { try { localStorage.setItem('rs_nav', JSON.stringify(remote[k])); } catch (e) {} needReload = true; }
          else if (SP[k]) { localStorage.setItem(SP[k].ls, JSON.stringify(remote[k])); if (window[SP[k].mod]) window[SP[k].mod].render(); }
          else { localStorage.setItem(BK_PRE + k.slice(5), JSON.stringify(remote[k])); needReload = true; }
          H[k] = hr;
        }
        function pushLocal() { if (k.indexOf('heft:') === 0 && isEmptyDefault(local[k])) return; toPush[k] = local[k]; H[k] = hl; }
        if (SP[k] && inL && inR && hl !== hr) {
          var mod = window[SP[k].mod], merged = mod ? mod.merge(local[k], remote[k]) : local[k];
          localStorage.setItem(SP[k].ls, JSON.stringify(merged));
          toPush[k] = merged; H[k] = hash(merged); if (mod) mod.render();
          return;
        }
        if (inL && inR) {
          if (hl === hr) { H[k] = hl; return; }
          var lc = hl !== h, rc = hr !== h;
          if (rc && !lc) applyRemote(); else if (lc && !rc) pushLocal(); else if (h === undefined) applyRemote(); else pushLocal();
        } else if (inL) {
          if (k === 'nav') {
            if (h !== undefined && hl === h) { try { localStorage.removeItem('rs_nav'); } catch (e) {} delete H[k]; needReload = true; } else pushLocal();
          } else if (h !== undefined && k !== 'appstate' && !SP[k]) {
            if (hl === h) { inSyncRm = true; localStorage.removeItem(BK_PRE + k.slice(5)); inSyncRm = false; delete H[k]; needReload = true; } else pushLocal();
          } else if (k.indexOf('heft:') === 0 && h === undefined && isEmptyDefault(local[k]) && remoteHeft) {
            inSyncRm = true; localStorage.removeItem(BK_PRE + k.slice(5)); inSyncRm = false; needReload = true;
          } else pushLocal();
        } else if (inR) {
          if (h !== undefined && hr === h && !SP[k]) { toDel.push(k); delete H[k]; } else applyRemote();
        }
      });
      var rows = Object.keys(toPush).map(function (k) { return { user_id: user.id, k: k, v: toPush[k], updated_at: new Date().toISOString() }; });
      if (rows.length) { var u = await sb.from('user_data').upsert(rows); if (u.error) throw u.error; }
      if (toDel.length) { var d = await sb.from('user_data').delete().in('k', toDel); if (d.error) throw d.error; }
      setH(H);
      var wasHeft = needReload; if (wasHeft) rebuildIdx();
      setStatus('Synchronisiert um ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr.');
      if (needReload && /^\/beta\/(beta\/)?loesen(\/|$)/.test(location.pathname)) needReload = false; /* Lösungsseite: nie neu laden (die angezeigte Lösung ginge verloren), die Daten sind schon gespeichert */
      if (needReload) {
        var lastRl = 0; try { lastRl = +sessionStorage.getItem('rs_last_reload') || 0; } catch (e) {}
        if (freshSync || Date.now() - lastRl > 20000) {
          try { sessionStorage.setItem('rs_last_reload', String(Date.now())); } catch (e) {}
          syncing = false; location.reload(); return;
        }
      }
    } catch (e) {
      freshSync = false; syncing = false; pendingSync = false; inSyncRm = false;
      if (await checkAlive()) setStatus('Synchronisierung fehlgeschlagen: ' + err(e));
      return;
    }
    freshSync = false; syncing = false;
    if (pendingSync) { pendingSync = false; setTimeout(sync, 400); }
  }
  function schedulePush() {
    if (!user) return;
    if (switching) return;
    clearTimeout(pushTimer); pushTimer = setTimeout(function () { sync(); }, 1800);
  }

  /* Änderungen erkennen */
  (function hook() {
    var sp = window.schedulePersist;
    if (typeof sp === 'function') window.schedulePersist = function () { sp.apply(this, arguments); schedulePush(); };
    var os = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k) { if (switching && this === window.localStorage && isAcctKey(k)) return; os.apply(this, arguments); try { if (this === window.localStorage && typeof k === 'string' && k.indexOf('raetsel_heft') === 0) { if (user && !inSyncRm && k.indexOf(BK_PRE) === 0) { var tid = k.slice(BK_PRE.length), tt = getTomb(); if (tt[tid] > 0) { tt[tid] = -Date.now(); setTomb(tt); } } schedulePush(); } } catch (e) {} };
    var orm = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (k) { if (switching && this === window.localStorage && isAcctKey(k)) return; orm.apply(this, arguments); try { if (this === window.localStorage && typeof k === 'string' && k.indexOf(BK_PRE) === 0) { if (user && !inSyncRm && !switching) { var rid = k.slice(BK_PRE.length), rt2 = getTomb(); rt2[rid] = Date.now(); setTomb(rt2); } schedulePush(); } } catch (e) {} };
    function pull() {
      if (!user || document.visibilityState !== 'visible') return;
      var pm = $('print-modal'); if (pm && pm.getAttribute('data-open') === 'true') return;
      sync();
    }
    document.addEventListener('visibilitychange', function () {
      if (!user) return;
      if (document.visibilityState === 'hidden') { clearTimeout(pushTimer); sync(); } else pull();
    });
    window.addEventListener('focus', pull);
    setInterval(pull, 60000);
  })();

  /* Hinweis „E-Mail-Adresse geändert“: bleibt nach Neuladen sichtbar, bis er bestätigt wurde */
  var mailPopupOpen = false;
  function mailDonePopup() {
    if (!user || mailPopupOpen || typeof rsConfirm !== 'function') return;
    try {
      var pend = localStorage.getItem('rs_mail_pending');
      if (pend && user.email && pend === user.email.toLowerCase()) { localStorage.setItem('rs_mail_notice', '1'); localStorage.removeItem('rs_mail_pending'); }
      if (localStorage.getItem('rs_mail_notice') !== '1') return;
    } catch (e) { return; }
    mailPopupOpen = true;
    rsConfirm('Deine E-Mail-Adresse wurde auf ' + (user.email || '') + ' geändert. Ab jetzt meldest du dich damit an.', { title: 'E-Mail-Adresse geändert', ok: 'OK', cancel: 'Schließen' }).then(function () {
      mailPopupOpen = false;
      try { localStorage.removeItem('rs_mail_notice'); } catch (e) {}
      render();
    });
  }
  function loggedIn(session) {
    dbg('loggedIn Sitzung=' + !!session + ' mfaDone=' + mfaDone + ' view=' + view);
    if (!session) mfaDone = false;
    if (session && !mfaDone && sb && sb.auth && sb.auth.mfa) { mfaCheck(session).catch(function (e) { dbg('FEHLER mfaCheck ' + (e && e.message || e)); try { view = 'login'; render(); msg('Die Zwei-Faktor-Prüfung ist abgebrochen: ' + err(e) + ' Bitte versuche es noch einmal.', 'error'); } catch (x) {} }); return; } /* Zweitfaktor zuerst (05c-mfa.js) */
    if (!session) { atoCode = ''; atoAct = ''; atoInfo = null; } /* Notfall-Code nie nach dem Abmelden im Speicher lassen */
    user = session ? session.user : null;
    if (window.rsKonten) { if (!user) rsKonten.signedOut(); else if (rsKonten.signedIn(user, avatarUrl())) return; } /* mehrere Konten */
    if (ensureNamespace()) return;
    consumeFresh(); loadAvatarCache();
    /* Lokaler Spielstand bleibt auch ohne Anmeldung erhalten */
    try { if (user) localStorage.setItem('rs_cloud_on', '1'); else localStorage.removeItem('rs_cloud_on'); } catch (e) {}
    renderBtn(); render();
    if (!user) { if (claudeErrText) { var ce = claudeErrText; claudeErrText = ''; setTimeout(function () { msg(ce, 'error'); }, 150); } toLogin(); return; }
    anonSupport(false); try { document.documentElement.classList.remove('rs-anon-loesen'); } catch (e) {} try { sessionStorage.removeItem('rs_no_autopk'); } catch (e) {}
    reveal();
    if (ON_LOGIN) { dbg('Anmeldeseite: view=' + view + ' needWelcome=' + needWelcome() + ' inviteShown=' + inviteShown + ' -> ' + ((view !== 'recovery' && !(needWelcome() && !inviteShown)) ? 'weiter zur App' : 'bleibt hier')); if (view !== 'recovery' && !(needWelcome() && !inviteShown)) toApp(); return; }
    oauthNote();
    setTimeout(checkProf, 300); setTimeout(checkImport, 1200); setTimeout(mailDonePopup, 500);
  }
  function checkNews() { /* bestehende Konten einmalig nach den Neuigkeiten-Mails fragen; bis zur Antwort bleiben sie aktiv */
    if (!user || switching || ON_LOGIN || view !== 'login') return;
    var m = $('acct-modal'); if (m && m.getAttribute('data-open') === 'true') return;
    if ((user.user_metadata || {}).news_asked) return;
    view = 'newsask'; RSAUTH.open();
  }

