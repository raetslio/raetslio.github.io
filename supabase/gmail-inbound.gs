/**
 * Google Apps Script für das Gmail-Konto Mail.raetslio@gmail.com
 * Gibt neue Mails an die Edge Function "inbound-mail" weiter. Dort wird ein Ticket für die Answer-Seite angelegt
 * und eine Mail an Mail.raetslio@icloud.com geschickt.
 *
 * Einrichten (einmalig, angemeldet als Mail.raetslio@gmail.com):
 *   1) https://script.google.com öffnen -> Neues Projekt -> diesen Code einfügen -> speichern.
 *   2) Links bei „Projekteinstellungen“ (Zahnrad) -> „Skripteigenschaften“ -> zwei Einträge anlegen:
 *        INBOUND_URL    = https://<PROJEKT-REF>.supabase.co/functions/v1/inbound-mail
 *        INBOUND_SECRET = derselbe Text wie im Supabase-Geheimnis INBOUND_SECRET
 *   3) Oben die Funktion  einrichten  auswählen und „Ausführen“ klicken, Berechtigungen erlauben.
 *      Das legt den Minuten-Trigger an. Nur Mails, die ab jetzt ankommen, werden weitergegeben (alte bleiben unberührt).
 *   4) Prüfen: Mail an Mail.raetslio@gmail.com schicken, nach ca. 1-2 Minuten steht sie auf /answer/ und eine Mail geht an iCloud.
 */

var PROP_LAST = 'LAST_TS';
var SKIP_FROM = /(mailer-daemon|postmaster|no-?reply|do-?not-?reply|bounce|notifications?@)/i;

function einrichten() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('INBOUND_URL') || !props.getProperty('INBOUND_SECRET')) {
    throw new Error('Bitte zuerst die Skripteigenschaften INBOUND_URL und INBOUND_SECRET anlegen.');
  }
  props.setProperty(PROP_LAST, String(Date.now()));
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'weiterleiten') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('weiterleiten').timeBased().everyMinutes(1).create();
}

function weiterleiten() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    var props = PropertiesService.getScriptProperties();
    var url = props.getProperty('INBOUND_URL'), secret = props.getProperty('INBOUND_SECRET');
    if (!url || !secret) return;
    var last = Number(props.getProperty(PROP_LAST) || Date.now());
    var me = Session.getEffectiveUser().getEmail().toLowerCase();
    var newest = last, todo = [];

    GmailApp.search('in:inbox newer_than:2d', 0, 50).forEach(function (th) {
      th.getMessages().forEach(function (m) {
        var ts = m.getDate().getTime();
        if (ts > last) todo.push({ ts: ts, m: m });
      });
    });
    todo.sort(function (a, b) { return a.ts - b.ts; });

    for (var i = 0; i < todo.length; i++) {
      var m = todo[i].m;
      if (!automatisch(m, me)) {
        var from = adresse(m.getFrom());
        var res = UrlFetchApp.fetch(url, {
          method: 'post', contentType: 'application/json', muteHttpExceptions: true,
          headers: { 'x-inbound-secret': secret },
          payload: JSON.stringify({
            messageId: m.getId(), from: from.mail, name: from.name,
            subject: m.getSubject() || '', body: ohneZitat(m.getPlainBody() || '')
          })
        });
        if (res.getResponseCode() !== 200) return; // später erneut versuchen, Zeitstempel bleibt stehen
        var j; try { j = JSON.parse(res.getContentText()); } catch (e) { return; }
        if (!j || j.ok !== true) return;
      }
      newest = Math.max(newest, todo[i].ts);
      props.setProperty(PROP_LAST, String(newest));
    }
  } finally { lock.releaseLock(); }
}

/** Keine Mail weitergeben, die von uns selbst, von Robotern oder Rückläufern kommt (verhindert Schleifen). */
function automatisch(m, me) {
  var from = m.getFrom() || '';
  if (from.toLowerCase().indexOf(me) >= 0) return true;
  if (SKIP_FROM.test(from)) return true;
  if (/^\[Raetslio Support\]/i.test(m.getSubject() || '')) return true;
  try {
    var auto = (m.getHeader('Auto-Submitted') || '').toLowerCase();
    if (auto && auto !== 'no') return true;
    if (/^(bulk|list|junk)$/i.test(m.getHeader('Precedence') || '')) return true;
    if (m.getHeader('X-Autoreply') || m.getHeader('X-Autorespond')) return true;
  } catch (e) { /* Header nicht lesbar: Mail trotzdem weitergeben */ }
  return false;
}

function adresse(raw) {
  var mm = /^(.*?)<([^>]+)>\s*$/.exec(raw || '');
  var mail = (mm ? mm[2] : raw || '').trim().toLowerCase();
  var name = mm ? mm[1].replace(/["']/g, '').trim() : '';
  return { mail: mail, name: name };
}

/** Zitierten Text früherer Mails abschneiden, damit nur die neue Antwort im Ticket steht. */
function ohneZitat(text) {
  var lines = String(text).replace(/\r\n/g, '\n').split('\n'), out = [];
  for (var i = 0; i < lines.length; i++) {
    var l = lines[i];
    if (/^\s*>/.test(l)) continue;
    if (/^(Am .+ schrieb|On .+ wrote|-{2,}\s*(Original|Ursprüngliche)|Von:\s.+@|From:\s.+@)/i.test(l.trim())) break;
    out.push(l);
  }
  var cut = out.join('\n').trim();
  return cut.length >= 2 ? cut : String(text).trim();
}
