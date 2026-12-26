/* KI-Support "Pünktchen" im Hilfe-Bereich. Fragt die Funktion support-chat (über RSAUTH.chatPost). Weiterleitung an den Support = dieselbe Funktion wie das Support-Formular (RSAUTH.supportPost). */
(function () {
  function $(i) { return document.getElementById(i); }
  var KEY = 'rs_chat_v1', msgs = [], busy = false, pending = null, sent = false;
  var HELLO = 'Hallo, ich bin Pünktchen, der KI-Support von Rätslio. Wobei kann ich dir helfen?';
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-30))); } catch (e) {} }
  function add(role, text, kind) {
    var log = $('sc-log'); if (!log) return;
    var d = document.createElement('div'); d.className = 'sc-m sc-' + role + (kind ? ' sc-' + kind : ''); d.textContent = text;
    log.appendChild(d); log.scrollTop = log.scrollHeight; try { d.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    return d;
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
    if (!r || !r.ok) { var fehler = (r && r.error) || 'Das hat nicht geklappt.'; msgs.push({ role: 'assistant', content: fehler }); add('bot', fehler, 'warn'); save(); pending = { zus: 'Die KI hat nicht geantwortet.' }; askConsent(); return; }
    msgs.push({ role: 'assistant', content: r.antwort }); add('bot', r.antwort); save();
    if (r.karte) card(r.karte);
    if (r.weiterleiten) { pending = { zus: r.zusammenfassung || '' }; askConsent(); }
  }
  /* Die KI nennt nur den Kartennamen. Ohne Anmeldung gibt es keine Karte. */
  function card(key) {
    if (!(window.RSAUTH && RSAUTH.isLoggedIn && RSAUTH.isLoggedIn())) {
      var d = add('bot', 'Zum Ändern von Einstellungen melde dich bitte zuerst an. ', 'info');
      if (d) { var a = document.createElement('a'); a.href = '/beta/login/?next=%2Fsupport%2F'; a.textContent = 'Zur Anmeldung'; d.appendChild(a); }
      return;
    }
    if (window.RSKARTEN) RSKARTEN.open(key);
  }
  /* Vor jeder Weiterleitung kommt eine Anklick-Frage: Erlauben oder Ablehnen. */
  function askConsent() {
    var log = $('sc-log'); if (!log) return;
    var d = add('bot', 'Soll ich deine Nachricht an den Support weiterleiten?', 'info');
    var row = document.createElement('div'); row.className = 'sc-consent';
    function mk(label, cls, fn) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-sm ' + cls; b.textContent = label;
      b.onclick = function () { row.remove(); fn(); }; row.appendChild(b);
    }
    mk('Erlauben', 'sc-yes', function () {
      add('user', 'Erlauben');
      var authed = !!(window.RSAUTH && RSAUTH.isLoggedIn && RSAUTH.isLoggedIn());
      if (authed) forward('');
      else { $('sc-mail').classList.remove('hidden'); add('bot', 'Damit der Support dir antworten kann, gib bitte deine E-Mail-Adresse an.', 'info'); }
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
    add('bot', HELLO); msgs.forEach(function (m) { add(m.role === 'user' ? 'user' : 'bot', m.content); });
    s.onclick = function () { ask($('sc-text').value); };
    $('sc-text').addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(this.value); } });
    $('sc-text').addEventListener('input', grow);
    $('sc-mail-send').onclick = function () {
      var em = $('sc-email').value.trim();
      if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(em)) { add('bot', 'Bitte gib eine gültige E-Mail-Adresse an.', 'warn'); return; }
      this.disabled = true; var b = this; forward(em).then(function () { b.disabled = false; });
    };
    $('sc-clear').onclick = function () {
      if (busy) return; if (window.RSKARTEN) RSKARTEN.forget(); msgs = []; pending = null; sent = false; save();
      try { sessionStorage.removeItem(KEY); } catch (e) {}
      $('sc-log').textContent = ''; $('sc-mail').classList.add('hidden'); $('sc-email').value = ''; add('bot', HELLO);
    };
    $('sc-to-sup').onclick = function () { if (window.rsHilfeTab) window.rsHilfeTab('sup'); window.scrollTo(0, 0); };
  }
  document.addEventListener('DOMContentLoaded', init); setTimeout(init, 0); setTimeout(init, 800);
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#hilfe-t-chat,#tab-support,#rs-am-support')) setTimeout(init, 0); });
})();
