/* KI-Support "Pünktchen" im Hilfe-Bereich. Fragt die Funktion support-chat (über RSAUTH.chatPost). Weiterleitung an den Support = dieselbe Funktion wie das Support-Formular (RSAUTH.supportPost). */
(function () {
  function $(i) { return document.getElementById(i); }
  var KEY = 'rs_chat_v1', msgs = [], busy = false, pending = null, sent = false;
  var HELLO = 'Hallo, ich bin Pünktchen, der KI-Support von Rätslio. Wobei kann ich dir helfen?';
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-100))); } catch (e) {} }
  function add(role, text, kind) {
    var log = $('sc-log'); if (!log) return;
    var d = document.createElement('div'); d.className = 'sc-m sc-' + role + (kind ? ' sc-' + kind : ''); d.textContent = text;
    log.appendChild(d); log.scrollTop = log.scrollHeight; try { d.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    return d;
  }
  /* Daumen nach unten unter jeder KI-Antwort: Grund erfragen, dann ganzen Verlauf an den Support senden */
  var DAUMEN = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"/></svg>';
  function answer(m) {
    add('bot', m.content, m.err ? 'warn' : '');
    var log = $('sc-log'); if (!log || m.err) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'sc-down'; b.innerHTML = DAUMEN;
    mark(b, m.bad); b.onclick = function () { if (!m.bad && !busy) rate(m, b); };
    log.appendChild(b); log.scrollTop = log.scrollHeight;
  }
  function mark(b, bad) {
    var t = bad ? 'Als schlecht gemeldet' : 'Antwort als schlecht markieren';
    b.classList.toggle('on', !!bad); b.title = t; b.setAttribute('aria-label', t); b.setAttribute('aria-pressed', bad ? 'true' : 'false');
  }
  function report(m, grund, max) {
    var lines = msgs.map(function (x) { var l = (x.role === 'user' ? 'Nutzer: ' : 'KI: ') + x.content; return x === m ? l.toUpperCase() : l; });
    var head = 'Schlechte KI-Antwort (Daumen runter)\n\nGrund: ' + (grund || 'Kein Grund angegeben.') + '\n\nVerlauf (bemängelte Antwort in Großbuchstaben):\n';
    var full = head + lines.join('\n\n');
    if (full.length <= max) return full;
    /* Kürzen: der Verlauf endet bei der bemängelten Antwort, ältestes fällt weg */
    return head + '[gekürzt] ' + lines.slice(0, msgs.indexOf(m) + 1).join('\n\n').slice(-(max - head.length - 10));
  }
  function rate(m, btn) {
    var authed = !!(window.RSAUTH && RSAUTH.isLoggedIn && RSAUTH.isLoggedIn());
    var d = document.createElement('dialog'); d.className = 'sc-dlg'; d.setAttribute('aria-labelledby', 'sc-dlg-h');
    d.innerHTML = '<h3 id="sc-dlg-h">Antwort als schlecht markieren</h3>'
      + '<textarea class="input-control" rows="4" maxlength="1000" placeholder="Was war an der Antwort schlecht? (freiwillig)" aria-label="Grund"></textarea>'
      + (authed ? '' : '<input class="input-control" type="email" autocomplete="email" maxlength="200" placeholder="Deine E-Mail-Adresse" aria-label="Deine E-Mail-Adresse">')
      + '<p class="muted-note">Beim Senden geht der gesamte Chatverlauf zusammen mit deiner Begründung an den Support, um die Antworten zu verbessern.</p>'
      + '<p class="sc-dlg-err" role="alert"></p>'
      + '<div class="sc-dlg-row"><button type="button" class="btn btn-sm sc-dlg-no">Abbrechen</button><button type="button" class="btn btn-sm sc-dlg-yes">Senden</button></div>';
    document.body.appendChild(d);
    function close() { if (d.open) d.close(); d.remove(); }
    d.addEventListener('cancel', function () { setTimeout(close, 0); });
    d.querySelector('.sc-dlg-no').onclick = close;
    var send = d.querySelector('.sc-dlg-yes');
    send.onclick = async function () {
      var err = d.querySelector('.sc-dlg-err'), mail = d.querySelector('input'), grund = d.querySelector('textarea').value.trim();
      if (!window.RSAUTH || !RSAUTH.supportPost) { err.textContent = 'Der Support ist gerade nicht erreichbar.'; return; }
      send.disabled = true; err.textContent = '';
      var extra = { email: mail ? mail.value.trim() : '', hp: '' };
      var r = await RSAUTH.supportPost('other', report(m, grund, 30000), 'KI-Support (Daumen runter)', extra);
      /* Ältere Support-Funktion erlaubt nur 4000 Zeichen */
      if (!r.ok && /zu lang/.test(r.text || '')) r = await RSAUTH.supportPost('other', report(m, grund, 4000), 'KI-Support (Daumen runter)', extra);
      if (!r.ok) { send.disabled = false; err.textContent = r.text || 'Das Senden hat nicht geklappt.'; return; }
      m.bad = 1; save(); mark(btn, 1); close();
      add('bot', '✓ Danke! Deine Rückmeldung wurde an den Support gesendet.', 'ok');
    };
    d.showModal();
  }
  function transcript() {
    var t = msgs.map(function (m) { return (m.role === 'user' ? 'Nutzer: ' : 'KI: ') + m.content; }).join('\n');
    return t.length > 2600 ? t.slice(-2600) : t;
  }
  async function forward(email) {
    if (!window.RSAUTH || !RSAUTH.supportPost) { add('bot', 'Der Support ist gerade nicht erreichbar. Bitte nutze das Support-Formular.', 'warn'); return; }
    var body = 'Weitergeleitet vom KI-Support.\n\nZusammenfassung: ' + ((pending && pending.zus) || 'Die KI konnte nicht weiterhelfen.') + '\n\nVerlauf:\n' + transcript();
    var r = await RSAUTH.supportPost('question', body, 'KI-Support', { email: email || '', hp: '' });
    if (r.ok) { sent = true; pending = null; $('sc-mail').classList.add('hidden'); add('bot', '✓ Ich habe deine Nachricht an den Support weitergeleitet.', 'ok'); }
    else add('bot', r.text || 'Das Senden hat nicht geklappt. Bitte nutze das Support-Formular.', 'warn');
  }
  async function ask(text) {
    if (busy) return; text = String(text || '').trim(); if (!text) return;
    if (!window.RSAUTH || !RSAUTH.chatPost) { add('bot', 'Der KI-Support ist gerade nicht erreichbar. Bitte lade die Seite neu oder nutze das Support-Formular.', 'warn'); return; }
    busy = true; $('sc-send').disabled = true; sent = false;
    msgs.push({ role: 'user', content: text }); add('user', text); $('sc-text').value = ''; grow();
    var wait = add('bot', 'Pünktchen schreibt …', 'wait');
    var r = await RSAUTH.chatPost(msgs.map(function (m) { return { role: m.role, content: m.content }; }));
    if (wait) wait.remove(); busy = false; $('sc-send').disabled = false;
    /* Keine Antwort: Nachricht stehen lassen und gleich die Weiterleitung anbieten */
    if (!r || !r.ok) { var fehler = (r && r.error) || 'Das hat nicht geklappt.'; msgs.push({ role: 'assistant', content: fehler, err: 1 }); add('bot', fehler, 'warn'); save(); pending = { zus: 'Die KI hat nicht geantwortet.' }; askConsent(); return; }
    var m = { role: 'assistant', content: r.antwort }; msgs.push(m); answer(m); save();
    if (r.weiterleiten) { pending = { zus: r.zusammenfassung || '' }; askConsent(); }
  }
  /* Vor jeder Weiterleitung kommt eine Anklick-Frage: Erlauben oder Ablehnen. */
  function askConsent() {
    var log = $('sc-log'); if (!log) return;
    var d = add('bot', 'Soll ich deine Nachricht an den Support weiterleiten?', 'note');
    var row = document.createElement('div'); row.className = 'sc-consent';
    function mk(label, cls, fn) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-sm ' + cls; b.textContent = label;
      b.onclick = function () { row.remove(); fn(); }; row.appendChild(b);
    }
    mk('Erlauben', 'sc-yes', function () {
      add('user', 'Erlauben');
      var authed = !!(window.RSAUTH && RSAUTH.isLoggedIn && RSAUTH.isLoggedIn());
      if (authed) forward('');
      else { $('sc-mail').classList.remove('hidden'); add('bot', 'Damit der Support dir antworten kann, gib bitte deine E-Mail-Adresse an.', 'note'); }
    });
    mk('Ablehnen', 'sc-no', function () {
      add('user', 'Ablehnen'); pending = null; $('sc-mail').classList.add('hidden');
      add('bot', 'Ich habe deine Nachricht nicht an den Support weitergeleitet. Brauchst du sonst noch Hilfe?');
    });
    d.appendChild(row); log.scrollTop = log.scrollHeight;
  }
  function grow() { var t = $('sc-text'); if (!t) return; t.style.height = 'auto'; t.style.height = Math.min(120, t.scrollHeight) + 'px'; }
  function init() {
    var s = $('sc-send'); if (!s || s._i) return; s._i = 1;
    try { msgs = JSON.parse(sessionStorage.getItem(KEY) || '[]') || []; } catch (e) { msgs = []; }
    add('bot', HELLO); msgs.forEach(function (m) { if (m.role === 'user') add('user', m.content); else answer(m); });
    s.onclick = function () { ask($('sc-text').value); };
    $('sc-text').addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(this.value); } });
    $('sc-text').addEventListener('input', grow);
    $('sc-mail-send').onclick = function () {
      var em = $('sc-email').value.trim();
      if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(em)) { add('bot', 'Bitte gib eine gültige E-Mail-Adresse an.', 'warn'); return; }
      this.disabled = true; var b = this; forward(em).then(function () { b.disabled = false; });
    };
    $('sc-clear').onclick = async function () {
      if (busy || !(await rsConfirm('Möchtest du den Chat wirklich löschen?', { title: 'Chat löschen?', ok: 'Löschen', danger: true })) || busy) return;
      msgs = []; pending = null; sent = false; save();
      try { sessionStorage.removeItem(KEY); } catch (e) {}
      $('sc-log').textContent = ''; $('sc-mail').classList.add('hidden'); $('sc-email').value = ''; add('bot', HELLO);
    };
    $('sc-to-sup').onclick = function () { if (window.rsHilfeTab) window.rsHilfeTab('sup'); window.scrollTo(0, 0); };
  }
  document.addEventListener('DOMContentLoaded', init); setTimeout(init, 0); setTimeout(init, 800);
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#hilfe-t-chat,#tab-support,#rs-am-support')) setTimeout(init, 0); });

  /* Hinweise zum KI-Support: Karte wie die Abmelde-Abfrage, mit x oben */
  function info(from) {
    var m = document.createElement('div');
    m.id = 'sc-info-card'; m.className = 'modal-backdrop rs-confirm'; m.setAttribute('data-open', 'true');
    m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'sc-info-t');
    m.innerHTML = '<div class="modal-card"><button type="button" class="sc-info-x" aria-label="Schließen">×</button><h2 id="sc-info-t" class="section-title">Hinweise</h2>'
      + '<p>Der Chat ist nicht für Vertrauliches: Gib hier keine Passwörter, Codes oder persönlichen Daten ein.</p>'
      + '<p>Pünktchen ist eine KI. Ihre Antworten können Fehler enthalten oder unvollständig sein, prüfe deshalb Wichtiges nach. Eine schlechte Antwort kannst du mit dem Daumen nach unten melden.</p></div>';
    var x = m.querySelector('.sc-info-x');
    function end() { document.removeEventListener('keydown', key, true); m.remove(); from.focus(); }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); } else if (e.key === 'Tab') { e.preventDefault(); x.focus(); } }
    x.onclick = end; m.onclick = function (e) { if (e.target === m) end(); };
    document.addEventListener('keydown', key, true);
    document.body.appendChild(m); x.focus();
  }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('#sc-info'); if (b) info(b); });
})();
