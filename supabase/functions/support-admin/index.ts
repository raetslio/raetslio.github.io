// Supabase Edge Function: support-admin
// Nur für dich (Admin): listet alle Support-Nachrichten (action "list"), lädt eine Nachricht anhand der Answer-ID ("get") und schickt die Antwort als schöne HTML-Mail an den Nutzer ("send").
// Nutzerverwaltung (ebenfalls nur Admin): "users" (alle Konten), "block" / "unblock" (Konto sperren / entsperren), "delete_user" (Konto samt Daten löschen)
// "disable_otp" (E-Mail-Code bei der Anmeldung abschalten, getrennt von der Authenticator-2FA), "reset_pw" (Link zum Zurücksetzen des Passworts mailen), "disable_2fa", "rename" (Nutzername ändern), "logout_all" (von allen Geräten abmelden), "delete_ticket" (Support-Nachricht löschen)
// und "message" (Nachricht an einen Nutzer, ohne dass er zuerst geschrieben hat; die Mail sagt nirgends, dass sie vom Support kommt).
// Sperren, Entsperren und Löschen schicken dem Nutzer automatisch eine Mail; optional mit "reason" (Grund des Admins), sonst mit neutralem Standardtext.
// Sperre auf Zeit: "block" mit "days" (1-3650) und optional "unlock_text" (Text der Entsperr-Mail). Tabelle account_unlocks + pg_cron (supabase/account_unlocks.sql)
// rufen alle paar Minuten diese Funktion mit dem Header x-cron-secret (Geheimnis CRON_SECRET) auf; sie entsperrt fällige Konten und mailt dem Nutzer.
// Jeder Admin hat eine AID (Tabelle admins); Mails, die ein Admin auslöst, tragen unten winzig „gesendet von Admin AID …“. Aktionen "whoami", "admins_list", "admin_add", "admin_remove" (nur Oberadmin).
// Protokoll: jede Admin-Aktion landet in der Tabelle admin_log (supabase/admin_log.sql); Aktionen "log_list", "log_note" (Notiz ändern), "log_delete", "log_add" für die Seite /hist/.
// Konto-Sicherung (supabase/recovery.sql): Beim Löschen (durch den Nutzer oder den Admin) wird alles in account_backups gesichert, 100 Tage lang. Die Lösch-Mail enthält den Link /recovery/ID-… (Funktion recovery).
//   Aktionen "backups" (Liste), "backup_restore" (neues Konto aus der Sicherung, mit den Wünschen des Nutzers oder eigenen Angaben), "backup_reject" (Wunsch ablehnen), "backup_delete".
// Deploy mit:  supabase functions deploy support-admin --no-verify-jwt   (Admin-Prüfung läuft weiterhin in der Funktion)
// Aufgerufen von https://raetslio.github.io/answer/ (Liste) und https://raetslio.github.io/answer/<ID>/ (einzelne Nachricht)
//
// Geheimnisse (zusätzlich zu GMAIL_USER, GMAIL_APP_PASSWORD, SUPPORT_TO der Funktion "support"):
//   supabase secrets set ADMIN_REQUIRE_2FA=off                         (nur im Notfall: schaltet die 2FA-Pflicht für den Admin-Bereich ab; sonst nicht setzen)
//   supabase secrets set SUPER_ADMIN_EMAILS=deine.adresse@mail.de      (Oberadmin; sieht auf /answer/ den Bereich „Admins“ und kann weitere Admins hinzufügen; Standard: erste Adresse aus ADMIN_EMAILS)
//   supabase secrets set ADMIN_EMAILS=deine.rätslio-konto@mail.de      (Komma-getrennt; Standard: SUPPORT_TO bzw. GMAIL_USER)
// Deploy:  supabase functions deploy support-admin
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const SITE = 'https://raetslio.github.io';
const MAX_LEN = 5000;
const DENIED = { ok: false, denied: true, error: 'Kein Zugriff.' };
const UNKNOWN = { ok: false, error: 'Unbekannte Answer-ID.' };

const reply = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { ...CORS, 'Content-Type': 'application/json' } });
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const subj = (s: string) => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss').replace(/[–—]/g, '-').replace(/[^\x20-\x7E]/g, '').replace(/[?=]/g, '').replace(/\s+/g, ' ').trim();
const para = (t: string) => esc(t).split(/\n{2,}/).map((p) =>
  `<p style="margin:0 0 14px;font-size:17px;line-height:1.65;color:#3f4a53">${p.replace(/\n/g, '<br>')}</p>`).join('');

/** Antwort-Mail im Look der Rätslio?-Bestätigungsmails: Logo oben, weiße Karte mit dunklem Balken, Knopf, Fußnote. */
function mailHtml(name: string, answer: string, topic: string, original: string, aid = '') {
  const hello = name ? `Hallo ${esc(name)},` : 'Hallo,';
  return `<!doctype html><html lang="de"><body style="margin:0;padding:0;background:#e9edf2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9edf2"><tr><td align="center" style="padding:36px 14px 28px;font-family:-apple-system,'Segoe UI',Arial,sans-serif">
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 26px"><tr>
    <td style="font-size:44px;line-height:1;font-weight:800;color:#3c5a6e;padding-right:10px;letter-spacing:-1px">Rätslio</td>
    <td><img src="${SITE}/icons/rl-180.png" width="50" height="50" alt="?" style="display:block;border-radius:12px"></td>
  </tr></table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-top:10px solid #44596b;border-radius:26px"><tr><td style="padding:34px 34px 30px">
    <h1 style="margin:0 0 20px;font-size:28px;line-height:1.25;color:#3a4b5a">Antwort vom Rätslio?-Support</h1>
    <p style="margin:0 0 14px;font-size:17px;line-height:1.65;color:#3f4a53">${hello}</p>
    ${para(answer)}
    <p style="margin:20px 0 0;font-size:17px;line-height:1.65;color:#3f4a53">Viele Grüße<br><b>Der Rätslio?-Support</b></p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0 0"><tr><td align="center">
      <a href="${SITE}/" style="display:block;background:#44596b;color:#ffffff;text-decoration:none;font-size:19px;font-weight:700;padding:18px 24px;border-radius:18px;text-align:center">Zu Rätslio?</a>
    </td></tr></table>
    <div style="border-top:2px solid #e3e8ee;margin:30px 0 20px"></div>
    <div style="border-left:4px solid #d9946e;background:#f6f2ee;border-radius:6px;padding:12px 16px;margin:0 0 18px">
      <div style="font-size:12px;color:#7a7268;margin-bottom:6px;text-transform:uppercase;letter-spacing:.6px">Deine Nachricht an uns · ${esc(topic)}</div>
      <div style="font-size:15px;line-height:1.55;color:#4a4a48;white-space:pre-wrap">${esc(original)}</div>
    </div>
    <p style="margin:0;font-size:15px;line-height:1.6;color:#7b8590">Noch eine Frage? Schreib uns einfach nochmal über die <a href="${SITE}/support/" style="color:#3c5a6e;font-weight:600">Supportseite</a> bei Rätslio?, oder antworte auf diese E-Mail.</p>
  </td></tr></table>
  <p style="margin:26px 0 0;font-size:15px;color:#8a929a">Rätslio?</p>${aidHtml(aid)}
</td></tr></table></body></html>`;
}

function mailText(name: string, answer: string, topic: string, original: string, aid = '') {
  return `${name ? `Hallo ${name},` : 'Hallo,'}\n\n${answer}\n\nViele Grüße\nDein Rätslio?-Team\n\n---\nDeine Nachricht an uns (${topic}):\n${original}\n\nNoch eine Frage? Schreib uns einfach nochmal über die Kontoseite bei Rätslio? (${SITE}/konto/). Antworten auf diese E-Mail werden nicht gelesen.\n${aidText(aid)}`;
}

/** Winzige Kennzeichnung „gesendet von Admin AID …“ unten in Mails, die ein Mensch (Admin) ausgelöst hat. */
const aidHtml = (aid: string) => aid ? `<p style="margin:8px 0 0;font-size:10px;line-height:1.3;color:#a3acb3">gesendet von Admin AID ${esc(aid)}</p>` : '';
const aidText = (aid: string) => aid ? `\n\ngesendet von Admin AID ${aid}` : '';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BAN = '876000h'; // ca. 100 Jahre = dauerhaft gesperrt (Supabase kennt keine unbefristete Sperre)

/** Neutrale Mail von Rätslio?: gleicher Look, aber ohne "Support", ohne zitierte Nutzernachricht und ohne Hinweis auf eine Antwort. */
function noteHtml(name: string, title: string, text: string, btn?: { label: string; url: string }, aid = '') {
  const hello = name ? `Hallo ${esc(name)},` : 'Hallo,';
  return `<!doctype html><html lang="de"><body style="margin:0;padding:0;background:#e9edf2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9edf2"><tr><td align="center" style="padding:36px 14px 28px;font-family:-apple-system,'Segoe UI',Arial,sans-serif">
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 26px"><tr>
    <td style="font-size:44px;line-height:1;font-weight:800;color:#3c5a6e;padding-right:10px;letter-spacing:-1px">Rätslio</td>
    <td><img src="${SITE}/icons/rl-180.png" width="50" height="50" alt="?" style="display:block;border-radius:12px"></td>
  </tr></table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-top:10px solid #44596b;border-radius:26px"><tr><td style="padding:34px 34px 30px">
    <h1 style="margin:0 0 20px;font-size:28px;line-height:1.25;color:#3a4b5a">${esc(title)}</h1>
    <p style="margin:0 0 14px;font-size:17px;line-height:1.65;color:#3f4a53">${hello}</p>
    ${para(text)}
    <p style="margin:20px 0 0;font-size:17px;line-height:1.65;color:#3f4a53">Viele Grüße<br><b>Rätslio?</b></p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0 0"><tr><td align="center">
      <a href="${btn ? esc(btn.url) : SITE + '/'}" style="display:block;background:#44596b;color:#ffffff;text-decoration:none;font-size:19px;font-weight:700;padding:18px 24px;border-radius:18px;text-align:center">${btn ? esc(btn.label) : 'Zu Rätslio?'}</a>
    </td></tr></table>
  </td></tr></table>
  <p style="margin:26px 0 0;font-size:15px;color:#8a929a">Rätslio?</p>${aidHtml(aid)}
</td></tr></table></body></html>`;
}

function noteText(name: string, text: string, aid = '') {
  return `${name ? `Hallo ${name},` : 'Hallo,'}\n\n${text}\n\nViele Grüße\nRätslio?\n${SITE}/\n${aidText(aid)}`;
}

/** Neutrale Mail senden (Nachricht, Sperre, Löschung). Gibt true zurück, wenn der Versand geklappt hat. */
async function sendNote(gmail: string, to: string, name: string, title: string, text: string, btn?: { label: string; url: string }, aid = '') {
  const client = new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: gmail, password: (Deno.env.get('GMAIL_APP_PASSWORD') ?? '').replace(/\s+/g, '') } } });
  try {
    await client.send({ from: `Raetslio <${gmail}>`, to, subject: subj(title) || 'Nachricht von Raetslio', content: noteText(name, btn ? `${text}\n\n${btn.label}: ${btn.url}` : text, aid), html: noteHtml(name, title, text, btn, aid) });
    return true;
  } catch (_e) { return false; }
  finally { try { await client.close(); } catch (_e) { /* egal */ } }
}
async function mailMfaOffByAdmin(to: string, aid = '') {
  const gmail = Deno.env.get('GMAIL_USER') ?? '', pass = Deno.env.get('GMAIL_APP_PASSWORD') ?? '';
  if (!gmail || !pass || !to) return;
  const html = `<!DOCTYPE html>
<html lang="de"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><meta name="color-scheme" content="light"><title>Zwei-Faktor-Authentifizierung deaktiviert</title></head>
<body style="margin:0;padding:0;background:#e9eef2">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">Die Zwei-Faktor-Authentifizierung wurde deaktiviert.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9eef2"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td align="center" style="padding:0 0 18px"><a href="https://raetslio.github.io/" target="_blank" style="text-decoration:none"><span style="font-family:Arial,Helvetica,sans-serif;font-size:38px;font-weight:bold;color:#3c5a6e;vertical-align:middle;letter-spacing:-0.5px">Rätslio</span><img src="https://raetslio.github.io/icons/rl-512.png" width="40" height="40" alt="?" style="display:inline-block;border:0;border-radius:10px;vertical-align:middle;margin-left:5px"></a></td></tr>
<tr><td style="background:#ffffff;border-radius:18px;padding:34px 32px;border-top:5px solid #3c5a6e">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:22px;font-weight:bold;color:#2b3a44;padding:0 0 14px">Zwei-Faktor-Authentifizierung deaktiviert</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#44525c;padding:0 0 22px">Hallo, für dein Konto <b>${esc(to)}</b> wurde die Zwei-Faktor-Authentifizierung von uns deaktiviert. Du kannst sie in deinem Konto jederzeit neu einrichten.</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#7a8892;padding:12px 0 0;border-top:1px solid #e3e9ee"><b>Das warst nicht du?</b> Ändere bitte sofort dein Passwort.</td></tr>
</table></td></tr>
<tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#8a97a0;padding:18px 10px 0"><a href="https://raetslio.github.io/" style="color:#8a97a0;text-decoration:none">Rätslio?</a>${aidHtml(aid)}</td></tr>
</table></td></tr></table></body></html>`;
  const text = `Zwei-Faktor-Authentifizierung deaktiviert\n\nFür dein Konto ${to} wurde die Zwei-Faktor-Authentifizierung von uns deaktiviert. Du kannst sie in deinem Konto jederzeit neu einrichten.\n\nDas warst nicht du? Ändere bitte sofort dein Passwort.\nhttps://raetslio.github.io/${aidText(aid)}`;
  const client = new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: gmail, password: pass } } });
  try { await client.send({ from: `Raetslio <${gmail}>`, to, subject: 'Zwei-Faktor-Authentifizierung deaktiviert', content: text, html }); } catch (_e) { /* egal */ } finally { try { await client.close(); } catch (_e) { /* egal */ } }
}
/** „Passwort zurücksetzen“-Mail: Gestaltung und Text 1:1 wie das Supabase-Template (Authentication > Emails > Reset Password), nur mit selbst erzeugtem Link. */
async function mailPwReset(to: string, link: string, aid = '') {
  const gmail = Deno.env.get('GMAIL_USER') ?? '', pass = (Deno.env.get('GMAIL_APP_PASSWORD') ?? '').replace(/\s+/g, '');
  if (!gmail || !pass || !to) return false;
  const F = 'font-family:Arial,Helvetica,sans-serif';
  const html = `<!DOCTYPE html>
<html lang="de"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta name="color-scheme" content="light"><title>Passwort zurücksetzen</title></head>
<body style="margin:0;padding:0;background:#e9eef2">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">Lege ein neues Passwort für dein Konto fest.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9eef2"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td align="center" style="padding:0 0 18px"><a href="${SITE}/" target="_blank" style="text-decoration:none"><span style="${F};font-size:38px;font-weight:bold;color:#3c5a6e;vertical-align:middle;letter-spacing:-0.5px">Rätslio</span><img src="${SITE}/icons/rl-512.png" width="40" height="40" alt="?" style="display:inline-block;border:0;border-radius:10px;vertical-align:middle;margin-left:5px"></a></td></tr>
<tr><td style="background:#ffffff;border-radius:18px;padding:34px 32px;border-top:5px solid #3c5a6e">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="${F};font-size:22px;font-weight:bold;color:#2b3a44;padding:0 0 14px">Passwort zurücksetzen</td></tr>
<tr><td style="${F};font-size:15px;line-height:1.6;color:#44525c;padding:0 0 22px">Hallo, wir haben eine Anfrage erhalten, das Passwort für dein Konto <b>${esc(to)}</b> zurückzusetzen. Klicke auf den Button und wähle ein neues Passwort:</td></tr>
<tr><td align="center" style="padding:8px 0 24px"><a href="${esc(link)}" target="_blank" style="display:inline-block;background:#3c5a6e;color:#ffffff;${F};font-size:16px;font-weight:bold;text-decoration:none;padding:14px 30px;border-radius:12px">Neues Passwort festlegen</a></td></tr>
<tr><td style="${F};font-size:15px;line-height:1.6;color:#44525c;padding:0 0 16px">Der Link ist nur kurz gültig. Ist er abgelaufen, fordere auf der Anmeldeseite über „Passwort vergessen?“ einen neuen an.</td></tr>
<tr><td style="${F};font-size:13px;line-height:1.6;color:#7a8892;padding:12px 0 0;border-top:1px solid #e3e9ee">Du hast das nicht angefordert? Dann kannst du diese E-Mail ignorieren – dein Passwort bleibt unverändert.</td></tr>
</table></td></tr>
<tr><td align="center" style="${F};font-size:12px;line-height:1.6;color:#8a97a0;padding:18px 10px 0"><a href="${SITE}/" style="color:#8a97a0;text-decoration:none">Rätslio?</a>${aidHtml(aid)}</td></tr>
</table></td></tr></table></body></html>`;
  const text = `Passwort zurücksetzen\n\nHallo, wir haben eine Anfrage erhalten, das Passwort für dein Konto ${to} zurückzusetzen. Öffne diesen Link und wähle ein neues Passwort:\n${link}\n\nDer Link ist nur kurz gültig. Ist er abgelaufen, fordere auf der Anmeldeseite über „Passwort vergessen?“ einen neuen an.\n\nDu hast das nicht angefordert? Dann kannst du diese E-Mail ignorieren – dein Passwort bleibt unverändert.\n${SITE}/${aidText(aid)}`;
  const client = new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: gmail, password: pass } } });
  try { await client.send({ from: `Raetslio <${gmail}>`, to, subject: 'Passwort zuruecksetzen', content: text, html }); return true; }
  catch (_e) { return false; } finally { try { await client.close(); } catch (_e) { /* egal */ } }
}
const userName = (t: any) => String((t.user_metadata ?? {}).name ?? (t.user_metadata ?? {}).full_name ?? (t.user_metadata ?? {}).display_name ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80);
const STD_BLOCK = 'Wir haben dein Konto gesperrt. Bei Fragen melde dich beim Support.';
const STD_UNBLOCK = 'Wir haben dein Konto wieder entsperrt. Du kannst dich wieder anmelden. Bei Fragen melde dich beim Support.';
const STD_DELETE = 'Wir haben dein Konto gelöscht. Bei Fragen melde dich beim Support.';
// ---- Konto-Sicherung (Tabelle account_backups, siehe supabase/recovery.sql) ----
const RECOVERY_TXT = 'Das warst nicht du, oder du möchtest die gesicherte Kopie entfernen? Wir bewahren eine Sicherung deines Kontos 100 Tage lang auf. Über den Knopf kannst du sie löschen oder uns mitteilen, dass du dein Konto nicht gelöscht hast, und ein neues Konto mit deinen alten Daten anfordern. Danach wird die Sicherung automatisch gelöscht.';
const RECOVERY_BTN = 'Das war ich nicht / Sicherung löschen';
const recoveryBtn = (id: string | null) => id ? { label: RECOVERY_BTN, url: `${SITE}/recovery/${id}` } : undefined;
const newBackupId = () => 'ID-' + Array.from(crypto.getRandomValues(new Uint8Array(20)), (x) => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
/** Sichert Konto (Adresse, Name, Einstellungen) und alle Daten; gibt die ID zurück oder null, wenn es nicht geklappt hat. */
async function makeBackup(admin: any, t: any, by: 'user' | 'admin'): Promise<string | null> {
  try {
    const { data: rows, error: se } = await admin.rpc('recovery_snapshot', { p_user: t.id });
    if (se) { console.error('backup snapshot', se.message); return null; }
    const id = newBackupId();
    const { error } = await admin.from('account_backups').insert({ id, user_id: t.id, email: t.email ?? null, name: userName(t) || null, user_metadata: t.user_metadata ?? {}, data: rows ?? [], by_who: by });
    if (error) { console.error('backup insert', error.message); return null; }
    return id;
  } catch (e) { console.error('backup', (e as Error).message); return null; }
}
async function aesKey() {
  const raw = new TextEncoder().encode(`${Deno.env.get('RECOVERY_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''}:recovery`);
  return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', raw), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function decryptPw(enc: string) {
  const [iv, ct] = String(enc).split('.').map((x) => Uint8Array.from(atob(x), (c) => c.charCodeAt(0)));
  // beide möglichen Schlüssel probieren (RECOVERY_KEY und Service-Key), falls er nur in einer der beiden Funktionen gesetzt ist
  let last: unknown;
  for (const k of [Deno.env.get('RECOVERY_KEY'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')]) {
    if (!k) continue;
    try {
      const key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${k}:recovery`)), 'AES-GCM', false, ['decrypt']);
      return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct));
    } catch (e) { last = e; }
  }
  throw last ?? new Error('kein Schlüssel');
}

/** Mailtext bei Sperre/Löschung: Satz + optionaler Grund des Admins; ohne Grund nur der neutrale Standardtext. */
const noticeText = (std: string, reason: string) => reason ? `${std.replace(' Bei Fragen melde dich beim Support.', '')}\n\nGrund:\n${reason}\n\nBei Fragen melde dich beim Support.` : std;

const STD_UNLOCK_BASE = 'Wir haben dein Konto wieder entsperrt. Du kannst dich wieder anmelden.';
const stdTimedReason = (days: number) => `Grund: die ${days} ${days === 1 ? 'Tag' : 'Tage'}, in denen das Konto gesperrt war, sind vorbei.`;

/** Fällige Sperren auf Zeit beenden: Konto sicher entsperren, Mail senden, Eintrag entfernen. */
async function processUnlocks(admin: any, gmail: string) {
  const { data: rows } = await admin.from('account_unlocks').select('*').lte('unlock_at', new Date().toISOString()).limit(50);
  let done = 0;
  for (const r of rows ?? []) {
    const { data: tu } = await admin.auth.admin.getUserById(r.user_id);
    const t = tu?.user;
    if (!t) { await admin.from('account_unlocks').delete().eq('user_id', r.user_id); continue; }
    await admin.auth.admin.updateUserById(r.user_id, { ban_duration: 'none' });
    const why = String(r.unlock_text ?? '').trim() || stdTimedReason(Number(r.days) || 0);
    const mailed = t.email ? await sendNote(gmail, t.email, userName(t), 'Dein Konto wurde entsperrt', `${STD_UNLOCK_BASE}\n\n${why}`) : true;
    if (mailed || (r.attempts ?? 0) >= 4) { await admin.from('account_unlocks').delete().eq('user_id', r.user_id); done++; }
    else await admin.from('account_unlocks').update({ attempts: (r.attempts ?? 0) + 1 }).eq('user_id', r.user_id);
  }
  return done;
}

/** Alle Konten laden (Supabase liefert sie seitenweise). */
// ---- Mails an Nutzer (nur Oberadmin): sofort oder geplant, Text mit Standard-Layout oder eigene HTML-Datei (Tabelle mail_jobs, supabase/mail_jobs.sql) ----
const MAIL_HTML_MAX = 300_000;
const plain = (h: string) => h.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, '').replace(/<a [^>]*href="(https?:[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
  .replace(/<br\s*\/?>|<\/(p|div|tr|h\d|li)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim() || 'Nachricht von Raetslio';

async function everyRecipient(admin: any) {
  const out: any[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const us = data?.users ?? [];
    for (const x of us) if (x.email && !(x.banned_until && new Date(x.banned_until).getTime() > Date.now())) out.push({ id: x.id, email: x.email, name: userName(x) });
    if (us.length < 200) break;
  }
  return out;
}

/** Verschickt fällige Aufträge. Jeder Empfänger wird nach seiner Mail sofort aus der Liste gestrichen (keine Doppelten). Reicht die Zeit nicht, macht der nächste Minuten-Aufruf weiter. */
async function processMails(admin: any, gmail: string) {
  const end = Date.now() + 50_000;
  let done = 0;
  const now = () => new Date().toISOString();
  // hängengebliebene Aufträge (Abbruch mitten im Versand) wieder freigeben
  await admin.from('mail_jobs').update({ status: 'pending' }).eq('status', 'sending').lt('locked_at', new Date(Date.now() - 300_000).toISOString());
  const { data: due } = await admin.from('mail_jobs').select('id').eq('status', 'pending').lte('send_at', now()).order('send_at').limit(10);
  for (const d of due ?? []) {
    if (Date.now() > end) break;
    const { data: got } = await admin.from('mail_jobs').update({ status: 'sending', locked_at: now() }).eq('id', d.id).eq('status', 'pending').select('*'); // nur ein Aufruf bekommt den Auftrag
    const j = got?.[0];
    if (!j) continue;
    let client: any = null;
    try {
      let todo: any[] = j.pending ?? (await everyRecipient(admin));
      const total = j.pending ? j.total : todo.length;
      let sent = j.sent ?? 0;
      const failed: string[] = j.failed ?? [];
      await admin.from('mail_jobs').update({ pending: todo, total }).eq('id', j.id);
      while (todo.length && Date.now() < end) {
        const r = todo[0];
        try {
          client ??= new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: gmail, password: (Deno.env.get('GMAIL_APP_PASSWORD') ?? '').replace(/\s+/g, '') } } });
          await client.send({ from: `Raetslio <${gmail}>`, to: r.email, subject: subj(j.subject) || 'Nachricht von Raetslio',
            content: j.html ? plain(j.html) : noteText(r.name, j.body, j.aid ?? ''), html: j.html ? j.html : noteHtml(r.name, j.subject || 'Nachricht von Rätslio?', j.body, undefined, j.aid ?? '') });
          sent++; done++;
        } catch (e) {
          console.error('mail_job', (e as Error)?.message);
          failed.push(r.email);
          try { await client?.close(); } catch (_e) { /* egal */ }
          client = null;
        }
        todo = todo.slice(1);
        await admin.from('mail_jobs').update({ pending: todo, sent, failed, locked_at: now() }).eq('id', j.id);
      }
      await admin.from('mail_jobs').update({ status: todo.length ? 'pending' : 'done' }).eq('id', j.id);
    } catch (e) {
      console.error('mail_job', (e as Error)?.message);
      await admin.from('mail_jobs').update({ status: 'pending' }).eq('id', j.id);
    } finally { try { await client?.close(); } catch (_e) { /* egal */ } }
  }
  return done;
}

async function allUsers(admin: any, admins: string[]) {
  const out: any[] = [];
  const unl: Record<string, string> = {};
  try { const { data: ur } = await admin.from('account_unlocks').select('user_id,unlock_at'); for (const r of ur ?? []) unl[r.user_id] = r.unlock_at; } catch (_e) { /* Tabelle fehlt noch */ }
  const rec = new Set<string>();
  try { const { data: rr } = await admin.from('mfa_recovery').select('user_id'); for (const r of rr ?? []) rec.add(r.user_id); } catch (_e) { /* Tabelle fehlt */ }
  const tfOn = new Set<string>(), tfMail = new Set<string>(); // Zweitfaktor "E-Mail-Code" (Funktion twofa)
  try { const { data: tr } = await admin.from('rs_2fa').select('user_id,email_on'); for (const r of tr ?? []) { if (r.email_on) { tfOn.add(r.user_id); tfMail.add(r.user_id); } } } catch (_e) { /* Tabelle fehlt */ }
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const us = data?.users ?? [];
    for (const x of us) {
      const md = x.user_metadata ?? {};
      out.push({
        id: x.id, email: x.email ?? '', name: String(md.name ?? md.full_name ?? md.display_name ?? ''),
        created_at: x.created_at, last_sign_in_at: x.last_sign_in_at ?? null,
        blocked: !!x.banned_until && new Date(x.banned_until).getTime() > Date.now(),
        admin: admins.includes((x.email ?? '').toLowerCase()),
        mfa: ((x as any).factors ?? []).some((f: any) => f.status === 'verified') || rec.has(x.id) || tfOn.has(x.id),
        otp: md.otp_required === true || tfMail.has(x.id),
        unlock_at: unl[x.id] ?? null,
      });
    }
    if (us.length < 200) break;
  }
  return out.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

const AID_CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newAid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => AID_CH[x % 32]).join('');
/** AID (Admin-ID) des Admins holen; gibt es noch keine, wird sie angelegt. Leer bei Fehler (z. B. Tabelle admins fehlt). */
async function ensureAid(admin: any, email: string, by: string | null, role = 'admin'): Promise<string> {
  try {
    const e = email.toLowerCase();
    const { data: ex } = await admin.from('admins').select('aid').eq('email', e).maybeSingle();
    if (ex?.aid) return ex.aid;
    for (let i = 0; i < 4; i++) {
      const aid = newAid();
      const { error } = await admin.from('admins').insert({ email: e, aid, added_by: by, role });
      if (!error) return aid;
      const { data: again } = await admin.from('admins').select('aid').eq('email', e).maybeSingle();
      if (again?.aid) return again.aid;
    }
  } catch (_e) { /* egal */ }
  return '';
}


/** Standardtext der Mail an neue Beta-Tester (im Admin-Bereich vor dem Senden bearbeitbar). */
const TESTER_SUBJECT = 'Du bist jetzt Beta-Tester bei Rätslio?';
const TESTER_TEXT = `du bist jetzt Beta-Tester bei Rätslio?. Damit kannst du neue Versionen ansehen und ausprobieren, bevor sie für alle erscheinen.

So geht's:
1. Öffne die Beta-Seite: ${SITE}/beta/
2. Melde dich mit genau dieser E-Mail-Adresse bei Rätslio? an. Hast du noch kein Konto, lege zuerst eines an.
3. Oben siehst du eine orange Leiste mit „BETA“. Sie zeigt dir, dass du in der Testversion bist.
4. Probiere die neuen Funktionen in Ruhe aus. Fällt dir ein Fehler auf, schreib uns bitte über die Hilfe-Seite.

Gut zu wissen: Du kannst in der Beta nichts veröffentlichen oder löschen, das macht nur das Rätslio?-Team. Die Beta nutzt dieselben Konten und Daten wie die normale Seite. Zur normalen Seite kommst du jederzeit über ${SITE}/.`;

const ATO_TOPIC = 'Konto-Notfall (Code geprueft)'; // gleiches Thema wie in der Funktion ato

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const cron = Deno.env.get('CRON_SECRET') ?? '';
    if (cron && req.headers.get('x-cron-secret') === cron) {
      const adm = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
      const unlocked = await processUnlocks(adm, Deno.env.get('GMAIL_USER')!);
      return reply({ ok: true, unlocked, mails: await processMails(adm, Deno.env.get('GMAIL_USER')!) });
    }
    const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: u, error: ue } = await asUser.auth.getUser();
    if (ue || !u.user || !u.user.email) return reply(DENIED);

    const gmail = Deno.env.get('GMAIL_USER')!;
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    // Admins: Geheimnis ADMIN_EMAILS (fest) + Tabelle admins (vom Oberadmin auf /answer/ hinzugefügt).
    // Oberadmin: Geheimnis SUPER_ADMIN_EMAILS (Komma-getrennt); fehlt es, gilt die erste Adresse aus ADMIN_EMAILS.
    const split = (v: string) => v.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    const envAdmins = split(Deno.env.get('ADMIN_EMAILS') || Deno.env.get('SUPPORT_TO') || gmail);
    const supers = split(Deno.env.get('SUPER_ADMIN_EMAILS') ?? '').length ? split(Deno.env.get('SUPER_ADMIN_EMAILS')!) : envAdmins.slice(0, 1);
    let tableAdmins: string[] = [];
    let supportRoles: string[] = []; // Admins mit eingeschränkter Rolle „Support“ (nur Support-Nachrichten lesen und beantworten)
    try {
      const { data: ta, error: tae } = await admin.from('admins').select('email,role');
      if (tae) { const { data: ta2 } = await admin.from('admins').select('email'); tableAdmins = (ta2 ?? []).map((x: any) => String(x.email).toLowerCase()); } // Spalte role fehlt noch (supabase/admin_rollen.sql)
      else { tableAdmins = (ta ?? []).map((x: any) => String(x.email).toLowerCase()); supportRoles = (ta ?? []).filter((x: any) => x.role === 'support').map((x: any) => String(x.email).toLowerCase()); }
    } catch (_e) { /* Tabelle fehlt noch */ }
    const admins = [...new Set([...envAdmins, ...supers, ...tableAdmins])];
    const myEmail = u.user.email.toLowerCase();
    // Nutzer löscht sein Konto selbst: Bestätigungsmail an die eigene Adresse (vor dem Löschen, danach ist die Sitzung ungültig). Kein Admin nötig.
    const pre = await req.clone().json().catch(() => ({}));
    if (pre.action === 'self_delete_mail') {
      const md = u.user.user_metadata ?? {};
      const nm = String(md.name ?? md.full_name ?? md.display_name ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80);
      const bid = await makeBackup(admin, u.user, 'user');
      const txt = 'Du hast dein Rätslio?-Konto gelöscht. Dein Konto und alle in der Cloud gespeicherten Daten werden entfernt.' + (bid ? `\n\n${RECOVERY_TXT}` : '\n\nDas warst nicht du? Dann melde dich bitte sofort beim Support.') + '\n\nDu kannst jederzeit ein neues Konto anlegen.';
      const mailed = await sendNote(gmail, u.user.email, nm, 'Dein Konto wurde gelöscht', txt, recoveryBtn(bid));
      return reply({ ok: true, mailed, backup: !!bid });
    }
    if (!admins.includes(myEmail)) return reply(DENIED);
    const isSuper = supers.includes(myEmail);
    // Feste Admins (Supabase-Geheimnis) und Oberadmins sind nie eingeschränkt
    const isSupport = !isSuper && !envAdmins.includes(myEmail) && supportRoles.includes(myEmail);
    // 2FA-Pflicht: Der Admin-Bereich verlangt eine Sitzung mit bestätigtem Zweitfaktor (aal2, Authenticator-App).
    // Notausgang, falls du dich aussperrst: Geheimnis ADMIN_REQUIRE_2FA=off setzen.
    // Ausnahme: Admins mit der eingeschränkten Rolle „Support“ brauchen keinen Zweitfaktor (z. B. für KI-Zugänge ohne Authenticator-App).
    if (!isSupport && (Deno.env.get('ADMIN_REQUIRE_2FA') ?? 'on').trim().toLowerCase() !== 'off') {
      let aal = '';
      try { aal = JSON.parse(atob((req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).aal ?? ''; } catch (_e) { /* unlesbar = nicht bestätigt */ }
      if (aal !== 'aal2') {
        let has = false;
        try { const { data: lf } = await (admin.auth.admin as any).mfa.listFactors({ userId: u.user.id }); has = (lf?.factors ?? []).some((f: any) => f.status === 'verified'); } catch (_e) { /* weiter */ }
        return reply({ ok: false, mfa: has ? 'verify' : 'enroll', error: has
          ? 'Für den Admin-Bereich ist die Zwei-Faktor-Anmeldung Pflicht. Bitte melde dich neu an und gib den Code deiner Authenticator-App ein.'
          : 'Für den Admin-Bereich ist die Zwei-Faktor-Anmeldung Pflicht. Richte zuerst in deinem Konto unter Sicherheit eine Authenticator-App ein und melde dich danach neu an.' });
      }
    }
    const myAid = await ensureAid(admin, myEmail, null);

    const b = await req.json().catch(() => ({}));
    // Rolle „Support“: nur Support-Nachrichten auflisten, lesen und beantworten. Alles andere (Löschen, Nutzer, Sicherungen, Statistik, Push, Protokoll, Admins, Konto-Notfall) ist gesperrt.
    if (isSupport && !['whoami', 'list', 'get', 'send'].includes(String(b.action))) return reply(DENIED);
    /** Protokolleintrag schreiben; ein Fehler hier darf die eigentliche Aktion nie stören. */
    const log = async (action: string, tid: string | null, temail: string | null, details = '', content = '') => {
      try { await admin.from('admin_log').insert({ admin_email: u.user!.email, admin_aid: myAid || null, action, target_id: tid, target_email: temail, details: details.slice(0, 1000) || null, content: content.slice(0, 20000) || null }); } catch (_e) { /* egal */ }
    };

    // Statistik (Tab „Statistik“ auf /answer/): an die Funktion "stats" weiterreichen (Admin ist hier bereits geprüft)
    if (String(b.action).startsWith('stats_')) {
      const tr = await fetch(`${url}/functions/v1/stats`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-advent-secret': Deno.env.get('ADVENT_SECRET') ?? '', Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''}` }, body: JSON.stringify({ action: 'stats_rows', days: b.days }) });
      return reply(await tr.json().catch(() => ({ ok: false, error: 'Statistikdienst nicht erreichbar (Funktion stats deployt?).' })));
    }
    // Push-Benachrichtigungen der Admin-App: an die Funktion "push" weiterreichen (Admin ist hier bereits geprüft)
    if (['push_key', 'push_subscribe', 'push_unsubscribe', 'push_test'].includes(String(b.action))) {
      const pr = await fetch(`${url}/functions/v1/push`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-advent-secret': Deno.env.get('ADVENT_SECRET') ?? '', Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''}` }, body: JSON.stringify({ endpoint: b.endpoint, p256dh: b.p256dh, auth: b.auth, ua: String(req.headers.get('user-agent') ?? ''), action: String(b.action).slice(5), by: myEmail }) });
      return reply(await pr.json().catch(() => ({ ok: false, error: 'Push-Dienst nicht erreichbar (Funktion push deployt?).' })));
    }
    if (b.action === 'list') {
      let q = admin.from('support_tickets').select('*').order('created_at', { ascending: false }).limit(200);
      if (isSupport) q = q.is('ato', null).neq('topic', ATO_TOPIC); // Sicherheitsnachrichten (Konto-Notfall) sind für Support-Admins unsichtbar
      const { data: rows, error: le } = await q;
      if (le) return reply({ ok: false, error: 'Die Nachrichten konnten nicht geladen werden.' });
      return reply({ ok: true, tickets: (rows ?? []).map((r: any) => ({ id: r.id, email: r.email, name: r.name, topic: r.topic, snippet: String(r.message ?? '').slice(0, 160), version: r.app_version ?? null, created_at: r.created_at, replies: (r.replies ?? []).length, ato: !!r.ato })) });
    }

    // ---- Admins verwalten (nur Oberadmin) ----
    if (b.action === 'whoami') return reply({ ok: true, super: isSuper, role: isSupport ? 'support' : 'admin', aid: myAid });
    if (b.action === 'github_get' || b.action === 'github_set') {  // GitHub-Anmeldung ein-/ausblenden (nur Oberadmin)
      if (!isSuper) return reply(DENIED);
      if (b.action === 'github_set') {
        const { error } = await admin.from('login_flags').upsert({ name: 'github', aktiv: b.on === true });
        if (error) return reply({ ok: false, error: 'Speichern fehlgeschlagen (supabase/anmelde_schalter.sql ausgeführt?).' });
      }
      const { data, error } = await admin.from('login_flags').select('aktiv').eq('name', 'github').maybeSingle();
      if (error) return reply({ ok: false, error: 'Bitte zuerst supabase/anmelde_schalter.sql ausführen.' });
      return reply({ ok: true, on: !!data?.aktiv });
    }
    if (['admins_list', 'admin_add', 'admin_remove'].includes(b.action)) {
      if (!isSuper) return reply(DENIED);
      if (b.action === 'admin_add') {
        const em = String(b.email ?? '').trim().toLowerCase();
        if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(em)) return reply({ ok: false, error: 'Bitte eine gültige E-Mail-Adresse eingeben.' });
        const role = b.role === 'support' ? 'support' : 'admin';
        if (envAdmins.includes(em) || supers.includes(em)) return reply({ ok: false, error: 'Diese Adresse ist in Supabase als Admin festgelegt.' });
        const aid = await ensureAid(admin, em, myEmail, role);
        if (!aid) return reply({ ok: false, error: 'Der Admin konnte nicht gespeichert werden. Wurde supabase/admin_log.sql ausgeführt?' });
        const ru = await admin.from('admins').update({ role }).eq('email', em); // auch für bereits vorhandene Admins die Rolle setzen
        if (ru.error && role === 'support') return reply({ ok: false, error: 'Die Rolle konnte nicht gespeichert werden. Wurde supabase/admin_rollen.sql ausgeführt?' });
        await log(role === 'support' ? 'Support-Admin hinzugefügt' : 'Admin hinzugefügt', null, em, `AID ${aid}`);
        return reply({ ok: true });
      }
      if (b.action === 'admin_remove') {
        const em = String(b.email ?? '').trim().toLowerCase();
        if (envAdmins.includes(em) || supers.includes(em)) return reply({ ok: false, error: 'Dieser Admin ist in Supabase festgelegt und kann nur dort entfernt werden.' });
        const { error: re } = await admin.from('admins').delete().eq('email', em);
        if (re) return reply({ ok: false, error: 'Der Admin konnte nicht entfernt werden.' });
        await log('Admin entfernt', null, em);
        return reply({ ok: true });
      }
      for (const em of admins) await ensureAid(admin, em, null);
      const { data: ar, error: ae } = await admin.from('admins').select('*').order('created_at', { ascending: true });
      if (ae) return reply({ ok: false, error: 'Die Admins konnten nicht geladen werden. Wurde supabase/admin_log.sql ausgeführt?' });
      return reply({ ok: true, admins: (ar ?? []).map((x: any) => ({ email: x.email, aid: x.aid, added_by: x.added_by, created_at: x.created_at, role: x.role === 'support' ? 'support' : 'admin', super: supers.includes(x.email), fixed: envAdmins.includes(x.email) || supers.includes(x.email) })) });
    }

    // ---- Beta-Tester verwalten (nur Oberadmin): sehen die Beta, sind aber keine Admins ----
    if (['testers_list', 'tester_defaults', 'tester_add', 'tester_remove'].includes(b.action)) {
      if (!isSuper) return reply(DENIED);
      if (b.action === 'tester_defaults') return reply({ ok: true, subject: TESTER_SUBJECT, text: TESTER_TEXT });
      if (b.action === 'tester_add') {
        const em = String(b.email ?? '').trim().toLowerCase();
        if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(em)) return reply({ ok: false, error: 'Bitte eine gültige E-Mail-Adresse eingeben.' });
        if (admins.includes(em)) return reply({ ok: false, error: 'Diese Adresse gehört einem Admin. Admins sehen die Beta ohnehin nur als Oberadmin; für Tester bitte eine andere Adresse verwenden.' });
        const { data: ex, error: xe } = await admin.from('beta_tester').select('email').eq('email', em).maybeSingle();
        if (xe) return reply({ ok: false, error: 'Der Tester konnte nicht gespeichert werden. Wurde supabase/beta_tester.sql ausgeführt?' });
        if (!ex) {
          const { error: ie } = await admin.from('beta_tester').insert({ email: em, added_by: myEmail });
          if (ie) return reply({ ok: false, error: 'Der Tester konnte nicht gespeichert werden. Wurde supabase/beta_tester.sql ausgeführt?' });
        }
        await log('Beta-Tester hinzugefügt', null, em);
        let mailed: boolean | null = null; // null = keine Mail gewünscht
        if (b.send_mail !== false) {
          const sub = String(b.subject ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 150) || TESTER_SUBJECT;
          const txt = String(b.text ?? '').trim().slice(0, 5000);
          if (!txt) return reply({ ok: true, mailed: false, note: 'Der Tester wurde gespeichert, aber der Mailtext war leer. Es wurde keine Mail gesendet.' });
          mailed = await sendNote(gmail, em, '', sub, txt, { label: 'Beta öffnen', url: SITE + '/beta/' }, myAid);
          await log(mailed ? 'Beta-Tester-Mail gesendet' : 'Beta-Tester-Mail fehlgeschlagen', null, em, sub);
        }
        return reply({ ok: true, mailed });
      }
      if (b.action === 'tester_remove') {
        const em = String(b.email ?? '').trim().toLowerCase();
        const { error: re } = await admin.from('beta_tester').delete().eq('email', em);
        if (re) return reply({ ok: false, error: 'Der Tester konnte nicht entfernt werden.' });
        await log('Beta-Tester entfernt', null, em);
        return reply({ ok: true });
      }
      const { data: tr, error: te } = await admin.from('beta_tester').select('email,added_by,created_at').order('created_at', { ascending: true });
      if (te) return reply({ ok: false, error: 'Die Tester konnten nicht geladen werden. Wurde supabase/beta_tester.sql ausgeführt?' });
      return reply({ ok: true, testers: tr ?? [] });
    }

    // ---- Protokoll (Seite /hist/) ----
    if (String(b.action).startsWith('log_') && !isSuper) return reply(DENIED); // Protokoll sehen und bearbeiten: nur Oberadmin
    if (b.action === 'log_list') {
      const { data: rows, error: le } = await admin.from('admin_log').select('*').order('at', { ascending: false }).limit(1000);
      if (le) return reply({ ok: false, error: 'Das Protokoll konnte nicht geladen werden. Wurde supabase/admin_log.sql ausgeführt?' });
      return reply({ ok: true, rows: rows ?? [] });
    }
    if (b.action === 'log_note') {
      const { error: ne } = await admin.from('admin_log').update({ note: String(b.note ?? '').trim().slice(0, 2000) || null }).eq('id', Number(b.log_id));
      return reply(ne ? { ok: false, error: 'Die Notiz konnte nicht gespeichert werden.' } : { ok: true });
    }
    if (b.action === 'log_delete') {
      const { error: de } = await admin.from('admin_log').delete().eq('id', Number(b.log_id));
      return reply(de ? { ok: false, error: 'Der Eintrag konnte nicht gelöscht werden.' } : { ok: true });
    }
    if (b.action === 'log_add') {
      const text = String(b.note ?? '').trim().slice(0, 2000);
      if (text.length < 2) return reply({ ok: false, error: 'Bitte einen Text eingeben.' });
      const { error: ae } = await admin.from('admin_log').insert({ admin_email: u.user.email, action: String(b.title ?? '').trim().slice(0, 80) || 'Eigener Eintrag', target_email: String(b.target_email ?? '').trim().slice(0, 200) || null, note: text, manual: true });
      return reply(ae ? { ok: false, error: 'Der Eintrag konnte nicht gespeichert werden.' } : { ok: true });
    }

    // ---- Sicherungen gelöschter Konten ----
    if (['backups', 'backup_restore', 'backup_reject', 'backup_delete'].includes(b.action)) {
      try { await admin.from('account_backups').delete().lt('expires_at', new Date().toISOString()); } catch (_e) { /* egal */ }
      if (b.action === 'backups') {
        const { data: rows, error: le } = await admin.from('account_backups').select('id,user_id,email,name,by_who,created_at,expires_at,request').order('created_at', { ascending: false }).limit(300);
        if (le) return reply({ ok: false, error: 'Die Sicherungen konnten nicht geladen werden (supabase/recovery.sql ausgeführt?).' });
        return reply({ ok: true, backups: (rows ?? []).map((r: any) => ({ id: r.id, user_id: r.user_id, email: r.email, name: r.name, by: r.by_who, created_at: r.created_at, expires_at: r.expires_at, request: r.request ? { email: r.request.email, message: r.request.message ?? '', at: r.request.at } : null })) });
      }
      const bid = String(b.backup_id ?? '').trim();
      const { data: bk } = await admin.from('account_backups').select('*').eq('id', bid).maybeSingle();
      if (!bk) return reply({ ok: false, error: 'Diese Sicherung gibt es nicht mehr.' });
      if (b.action === 'backup_delete') {
        await admin.from('account_backups').delete().eq('id', bid);
        await log('Sicherung gelöscht', bk.user_id ?? null, bk.email ?? null, bid);
        return reply({ ok: true });
      }
      if (b.action === 'backup_reject') {
        const reason = String(b.reason ?? '').trim().slice(0, MAX_LEN);
        await admin.from('account_backups').update({ request: null }).eq('id', bid);
        const to = [...new Set([bk.email, bk.request?.email].filter(Boolean).map((x: string) => x.toLowerCase()))];
        let mailed = true;
        for (const a of to) if (!(await sendNote(gmail, a, bk.name ?? '', 'Wiederherstellung nicht möglich', 'Wir können dein Konto leider nicht aus der Sicherung wiederherstellen.' + (reason ? `\n\n${reason}` : '') + '\n\nDie Sicherung bleibt bis zum Ablauf der 100 Tage erhalten und kann bis dahin über den Link aus der Lösch-Mail gelöscht werden.', undefined, myAid))) mailed = false;
        await log('Wiederherstellung abgelehnt', bk.user_id ?? null, bk.email ?? null, bid, reason);
        return reply({ ok: true, mailed });
      }
      // backup_restore: Angaben des Nutzers (Wunsch) oder eigene Angaben des Admins
      const email = String(b.email || bk.request?.email || '').trim().toLowerCase();
      let password = String(b.password ?? '');
      if (!password && bk.request?.pw_enc && !b.email) { try { password = await decryptPw(bk.request.pw_enc); } catch (_e) { return reply({ ok: false, decrypt: true, error: 'Das Passwort aus der Anfrage konnte nicht entschlüsselt werden. Bitte lege das Konto hier selbst an (Adresse ist vorausgefüllt).' }); } }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return reply({ ok: false, error: 'Bitte gib eine gültige E-Mail-Adresse an.' });
      if (password.length < 8) return reply({ ok: false, error: 'Das Passwort muss mindestens 8 Zeichen haben.' });
      const md = { ...(bk.user_metadata ?? {}), pw_set: true, prof_done: true };
      const { data: nu, error: ce } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: md });
      if (ce || !nu?.user) {
        console.error('backup_restore createUser', ce);
        if (ce && /already|registered|exists/i.test(ce.message)) return reply({ ok: false, error: 'Mit dieser E-Mail-Adresse gibt es schon ein Konto.' });
        return reply({ ok: false, error: ce && /password/i.test(ce.message) ? 'Das Passwort ist nicht sicher genug.' : 'Das neue Konto konnte nicht erstellt werden.' });
      }
      const { data: copied, error: cpe } = await admin.rpc('recovery_restore', { p_to: nu.user.id, p_rows: bk.data ?? [] });
      if (cpe) { console.error('backup_restore copy', cpe.message); await admin.auth.admin.deleteUser(nu.user.id); return reply({ ok: false, error: 'Die Daten konnten nicht übertragen werden. Es wurde nichts angelegt.' }); }
      await admin.from('account_backups').delete().eq('id', bid);
      const to = [...new Set([email, (bk.email ?? '').toLowerCase()].filter(Boolean))];
      let mailed = true;
      for (const a of to) if (!(await sendNote(gmail, a, bk.name ?? '', 'Dein Konto wurde wiederhergestellt', `Wir haben ein neues Rätslio?-Konto mit deinen alten Daten erstellt.\n\nAnmelden kannst du dich mit der Adresse ${email} und dem Passwort, das du dafür gewählt hast.`, { label: 'Zur Anmeldung', url: `${SITE}/login/` }, myAid))) mailed = false;
      await log('Konto aus Sicherung erstellt', nu.user.id, email, `${bid} · altes Konto ${bk.email ?? '?'} · ${Number(copied ?? 0)} Einträge · ${bk.request ? 'auf Wunsch des Nutzers' : 'durch Admin'}`);
      return reply({ ok: true, mailed, email, copied: Number(copied ?? 0) });
    }

    // ---- Mails an einen, ausgewählte oder alle Nutzer, sofort oder geplant (nur Oberadmin) ----
    if (['mail_create', 'mail_list', 'mail_cancel'].includes(b.action)) {
      if (!isSuper) return reply(DENIED);
      const missing = { ok: false, error: 'Die Tabelle fehlt noch: bitte supabase/mail_jobs.sql im SQL-Editor ausführen.' };
      if (b.action === 'mail_list') {
        const { data, error } = await admin.from('mail_jobs').select('id,send_at,subject,status,total,sent,failed,mode,html,pending').order('send_at', { ascending: false }).limit(30);
        if (error) return reply(missing);
        return reply({ ok: true, jobs: (data ?? []).map((j: any) => ({ id: j.id, send_at: j.send_at, subject: j.subject, status: j.status, total: j.total, sent: j.sent, failed: (j.failed ?? []).length, mode: j.mode, file: !!j.html, open: j.pending ? j.pending.length : null })) });
      }
      if (b.action === 'mail_cancel') {
        const { data, error } = await admin.from('mail_jobs').update({ status: 'cancelled' }).eq('id', String(b.job ?? '')).eq('status', 'pending').select('id,subject');
        if (error || !data?.length) return reply({ ok: false, error: 'Der Auftrag kann nicht mehr abgebrochen werden (wird gerade gesendet oder ist fertig).' });
        await log('Mail-Auftrag abgebrochen', null, null, data[0].subject);
        return reply({ ok: true });
      }
      const html = String(b.html ?? '');
      const text = String(b.text ?? '').trim();
      let subject = String(b.subject ?? '').replace(/[\r\n\t]+/g, ' ').trim();
      if (html) {
        if (html.length > MAIL_HTML_MAX) return reply({ ok: false, error: 'Die Datei ist zu groß (höchstens 300 KB).' });
        if (/(src|background)\s*=\s*["']?data:|url\(\s*["']?data:/i.test(html)) return reply({ ok: false, error: 'Eingebettete Bilder (data:) zeigt Gmail nicht an. Bitte Bilder als https-Links einbinden.' });
        if (!subject) subject = (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '').replace(/\s+/g, ' ').trim();
        if (!subject) return reply({ ok: false, error: 'Bitte gib einen Betreff ein (oder setze <title> in der Datei).' });
      } else if (text.length < 2 || text.length > MAX_LEN) return reply({ ok: false, error: `Bitte schreibe eine Nachricht (höchstens ${MAX_LEN} Zeichen).` });
      subject = subject.slice(0, 150);
      const at = b.at ? new Date(String(b.at)) : new Date();
      if (isNaN(at.getTime()) || (b.at && at.getTime() < Date.now() - 60_000) || at.getTime() > Date.now() + 366 * 864e5) return reply({ ok: false, error: 'Der Zeitpunkt muss in der Zukunft liegen (höchstens ein Jahr).' });
      const mode = b.mode === 'all' ? 'all' : 'ids';
      let pending: any[] | null = null;
      if (mode === 'ids') {
        const ids = new Set((Array.isArray(b.ids) ? b.ids : []).map(String));
        pending = (await everyRecipient(admin)).filter((x) => ids.has(x.id));
        if (!pending.length) return reply({ ok: false, error: 'Keine Empfänger ausgewählt (gesperrte Konten sind ausgenommen).' });
      }
      const { error } = await admin.from('mail_jobs').insert({ send_at: at.toISOString(), subject, body: html ? '' : text, html: html || null, mode, pending, total: pending?.length ?? 0, aid: myAid || null });
      if (error) return reply(missing);
      await log(b.at ? 'Mail geplant' : 'Mail an Nutzer gestartet', null, pending?.length === 1 ? pending[0].email : null, `${mode === 'all' ? 'alle Nutzer' : pending!.length + ' Empfänger'} · ${subject || 'ohne Betreff'} · ${at.toISOString()}`, html ? 'HTML-Datei' : text);
      if (!b.at) await processMails(admin, gmail);
      return reply({ ok: true });
    }

    // ---- Nutzerverwaltung ----
    if (b.action === 'users') {
      try { try { await processUnlocks(admin, gmail); } catch (_e) { /* egal */ }
        return reply({ ok: true, users: await allUsers(admin, admins), me: u.user.id }); }
      catch (_e) { return reply({ ok: false, error: 'Die Nutzer konnten nicht geladen werden.' }); }
    }
    if (['block', 'unblock', 'delete_user', 'message', 'reset_pw', 'disable_2fa', 'disable_otp', 'rename', 'logout_all'].includes(b.action)) {
      const uid = String(b.user_id ?? '').trim();
      if (!UUID.test(uid)) return reply({ ok: false, error: 'Unbekannter Nutzer.' });
      const { data: tu, error: te } = await admin.auth.admin.getUserById(uid);
      const target = tu?.user;
      if (te || !target) return reply({ ok: false, error: 'Unbekannter Nutzer.' });
      const isAdmin = admins.includes((target.email ?? '').toLowerCase()) || target.id === u.user.id;

      const reason = String(b.reason ?? '').trim().slice(0, MAX_LEN);
      if (b.action === 'block' || b.action === 'delete_user') {
        if (isAdmin) return reply({ ok: false, error: 'Admin-Konten können hier nicht gesperrt oder gelöscht werden.' });
      }
      if (b.action === 'block') {
        const days = b.days == null || b.days === '' ? 0 : Math.floor(Number(b.days));
        if (b.days != null && b.days !== '' && (!Number.isFinite(days) || days < 1 || days > 3650)) return reply({ ok: false, error: 'Die Anzahl Tage muss zwischen 1 und 3650 liegen.' });
        const { error } = await admin.auth.admin.updateUserById(uid, { ban_duration: days ? `${days * 24}h` : BAN });
        if (error) return reply({ ok: false, error: 'Das Konto konnte nicht gesperrt werden.' });
        let unlockAt: string | null = null;
        if (days) {
          unlockAt = new Date(Date.now() + days * 86400000).toISOString();
          const { error: ie } = await admin.from('account_unlocks').upsert({ user_id: uid, unlock_at: unlockAt, days, unlock_text: String(b.unlock_text ?? '').trim().slice(0, MAX_LEN) || null, attempts: 0 });
          if (ie) { await admin.auth.admin.updateUserById(uid, { ban_duration: 'none' }); return reply({ ok: false, error: 'Die Sperre auf Zeit konnte nicht gespeichert werden (Tabelle account_unlocks angelegt?). Das Konto wurde nicht gesperrt.' }); }
        } else { await admin.from('account_unlocks').delete().eq('user_id', uid); }
        const std = days ? `Wir haben dein Konto für ${days} ${days === 1 ? 'Tag' : 'Tage'} gesperrt. Danach wird es automatisch wieder entsperrt. Bei Fragen melde dich beim Support.` : STD_BLOCK;
        const mailed = target.email ? await sendNote(gmail, target.email, userName(target), 'Dein Konto wurde gesperrt', noticeText(std, reason), undefined, myAid) : false;
        await log(days ? 'Sperre auf Zeit' : 'Sperre', uid, target.email ?? null, [days ? `${days} Tage` : 'dauerhaft', reason && `Grund: ${reason}`].filter(Boolean).join(' · '), noticeText(std, reason));
        return reply({ ok: true, mailed, unlock_at: unlockAt });
      }
      if (b.action === 'unblock') {
        const { error } = await admin.auth.admin.updateUserById(uid, { ban_duration: 'none' });
        if (error) return reply({ ok: false, error: 'Das Konto konnte nicht entsperrt werden.' });
        await admin.from('account_unlocks').delete().eq('user_id', uid);
        const note = reason ? `Wir haben dein Konto wieder entsperrt. Du kannst dich wieder anmelden.\n\n${reason}` : STD_UNBLOCK;
        const mailed = target.email ? await sendNote(gmail, target.email, userName(target), 'Dein Konto wurde entsperrt', note, undefined, myAid) : false;
        await log('Entsperrt', uid, target.email ?? null, reason && `Text: ${reason}`, note);
        return reply({ ok: true, mailed });
      }
      if (b.action === 'delete_user') {
        // Spielstände zuerst entfernen (falls die Tabelle nicht per ON DELETE CASCADE hängt), dann das Konto.
        // Adresse und Name vorher merken, die Mail geht erst nach erfolgreichem Löschen raus.
        const mailTo = target.email ?? '', mailName = userName(target);
        const bid = await makeBackup(admin, target, 'admin');
        if (!bid) return reply({ ok: false, error: 'Die Sicherung des Kontos konnte nicht erstellt werden (supabase/recovery.sql ausgeführt?). Es wurde nichts gelöscht.' });
        try { await admin.from('user_data').delete().eq('user_id', uid); } catch (_e) { /* egal */ }
        try { await admin.from('account_unlocks').delete().eq('user_id', uid); } catch (_e) { /* egal */ }
        const { error } = await admin.auth.admin.deleteUser(uid);
        if (error) { await admin.from('account_backups').delete().eq('id', bid); return reply({ ok: false, error: 'Das Konto konnte nicht gelöscht werden.' }); }
        const delTxt = `${noticeText(STD_DELETE, reason)}\n\n${RECOVERY_TXT}`;
        const mailed = mailTo ? await sendNote(gmail, mailTo, mailName, 'Dein Konto wurde gelöscht', delTxt, recoveryBtn(bid), myAid) : false;
        await log('Konto gelöscht', uid, mailTo || null, [reason && `Grund: ${reason}`, `Sicherung ${bid}`].filter(Boolean).join(' · '), delTxt);
        return reply({ ok: true, mailed });
      }
      if (b.action === 'reset_pw') {
        if (!target.email) return reply({ ok: false, error: 'Dieser Nutzer hat keine E-Mail-Adresse.' });
        // Supabase verlangt für „Passwort vergessen“ ein Captcha, daher: Link selbst erzeugen und im Look des Supabase-Templates per Gmail senden.
        const { data: gl, error: ge } = await admin.auth.admin.generateLink({ type: 'recovery', email: target.email, options: { redirectTo: `${SITE}/login/` } });
        const link = (gl as any)?.properties?.action_link;
        if (ge || !link) return reply({ ok: false, error: 'Der Link konnte nicht erstellt werden.' });
        if (!(await mailPwReset(target.email, link, myAid))) return reply({ ok: false, error: 'Die Mail konnte nicht gesendet werden.' });
        await log('Passwort-Link gesendet', uid, target.email ?? null);
        return reply({ ok: true });
      }
      if (b.action === 'disable_2fa') {
        if (isAdmin) return reply({ ok: false, error: 'Bei Admin-Konten bitte direkt in Supabase deaktivieren.' });
        const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
        const H = { apikey: key, Authorization: `Bearer ${key}` };
        // Faktoren auf mehreren Wegen sammeln (die einzelnen Abfragen liefern je nach Supabase-Version unterschiedlich viel)
        const ids = new Set<string>();
        try { const { data: lf } = await (admin.auth.admin as any).mfa.listFactors({ userId: uid }); for (const f of (lf?.factors ?? [])) ids.add(f.id); } catch (_e) { /* weiter */ }
        try { const ur = await (await fetch(`${url}/auth/v1/admin/users/${uid}`, { headers: H })).json(); for (const f of (ur.factors ?? [])) ids.add(f.id); } catch (_e) { /* weiter */ }
        for (const f of ((target as any).factors ?? [])) ids.add(f.id);
        let n = 0;
        for (const fid of ids) {
          let msg = '';
          try {
            const { error: de } = await (admin.auth.admin as any).mfa.deleteFactor({ id: fid, userId: uid });
            if (de) msg = de.message ?? 'Fehler';
          } catch (e) { msg = (e as Error).message; }
          if (msg) { // Ersatzweg: direkt über die Auth-API
            const rr = await fetch(`${url}/auth/v1/admin/users/${uid}/factors/${fid}`, { method: 'DELETE', headers: H });
            if (!rr.ok) return reply({ ok: false, error: `Die 2FA konnte nicht vollständig deaktiviert werden: ${msg} (${rr.status})` });
          }
          n++;
        }
        try { await admin.from('mfa_recovery').delete().eq('user_id', uid); } catch (_e) { /* egal */ }
        try { await admin.from('rs_2fa').delete().eq('user_id', uid); } catch (_e) { /* egal */ } // auch der E-Mail-Code aus
        const mailed = n && target.email ? (await mailMfaOffByAdmin(target.email, myAid), true) : true; // Mail im selben Look wie bei der Deaktivierung per Wiederherstellungscode
        await log('2FA deaktiviert', uid, target.email ?? null, `${n} Faktor(en) entfernt`);
        return reply({ ok: true, removed: n, mailed });
      }
      if (b.action === 'disable_otp') {
        // E-Mail-Code-Anmeldung (otp_required) ist etwas anderes als die Authenticator-2FA und wird getrennt abgeschaltet.
        let tfRow: any = null; try { tfRow = (await admin.from('rs_2fa').select('*').eq('user_id', uid).maybeSingle()).data; } catch (_e) { /* Tabelle fehlt */ }
        if (!(target.user_metadata ?? {}).otp_required && !tfRow?.email_on) return reply({ ok: true, removed: 0 });
        if (tfRow?.email_on) {
          // Ohne eigene Authenticator-App fällt der interne Faktor mit weg.
          const own = ((target as any).factors ?? []).some((f: any) => f.status === 'verified' && f.factor_type === 'totp' && f.friendly_name !== 'rs-server-2fa' && f.id !== tfRow.srv_factor);
          if (own) await admin.from('rs_2fa').update({ email_on: false }).eq('user_id', uid);
          else {
            await admin.from('rs_2fa').delete().eq('user_id', uid);
            const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
            for (const f of ((target as any).factors ?? [])) if (f.friendly_name === 'rs-server-2fa' || f.id === tfRow.srv_factor) await fetch(`${url}/auth/v1/admin/users/${uid}/factors/${f.id}`, { method: 'DELETE', headers: { apikey: key, Authorization: `Bearer ${key}` } });
          }
        }
        const { error: oe } = await admin.auth.admin.updateUserById(uid, { user_metadata: { ...(target.user_metadata ?? {}), otp_required: false } });
        if (oe) return reply({ ok: false, error: 'Der E-Mail-Code konnte nicht deaktiviert werden.' });
        if (target.email) await sendNote(gmail, target.email, userName(target), 'E-Mail-Code deaktiviert', 'Wir haben den Code per E-Mail bei der Anmeldung für dein Konto deaktiviert. Du kannst ihn in deinem Konto jederzeit wieder aktivieren.', undefined, myAid);
        await log('E-Mail-Code deaktiviert', uid, target.email ?? null);
        return reply({ ok: true, removed: 1 });
      }
      if (b.action === 'rename') {
        const nm = String(b.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
        if (nm.length < 1) return reply({ ok: false, error: 'Bitte einen Namen eingeben.' });
        const md = { ...(target.user_metadata ?? {}), name: nm, full_name: nm, display_name: nm };
        const { error } = await admin.auth.admin.updateUserById(uid, { user_metadata: md });
        if (error) return reply({ ok: false, error: 'Der Name konnte nicht geändert werden.' });
        try { // Profilname in den Spielständen (das sieht der Nutzer): bestehende Zeile ändern, sonst neue anlegen
          const { data: pr, error: se } = await admin.from('user_data').select('v').eq('user_id', uid).eq('k', 'profile').maybeSingle();
          if (se) return reply({ ok: false, error: `Name im Konto geändert, Profil lesen fehlgeschlagen: ${se.message}` });
          const now = new Date().toISOString();
          const base = pr && pr.v && typeof pr.v === 'object' ? pr.v : { avatar: null };
          const { error: pe } = pr
            ? await admin.from('user_data').update({ v: { ...base, name: nm }, updated_at: now }).eq('user_id', uid).eq('k', 'profile')
            : await admin.from('user_data').insert({ user_id: uid, k: 'profile', v: { ...base, name: nm }, updated_at: now });
          if (pe) return reply({ ok: false, error: `Name im Konto geändert, Profil speichern fehlgeschlagen: ${pe.message}` });
        } catch (e) { return reply({ ok: false, error: `Name im Konto geändert, Profil speichern fehlgeschlagen: ${(e as Error).message}` }); }
        await log('Name geändert', uid, target.email ?? null, `${userName(target) || '(leer)'} → ${nm}`);
        return reply({ ok: true, name: nm });
      }
      if (b.action === 'logout_all') {
        const { error } = await admin.rpc('ato_logout_all', { p_user: uid });
        if (error) return reply({ ok: false, error: 'Abmelden fehlgeschlagen. Wurde supabase/ato.sql ausgeführt?' });
        await log('Überall abgemeldet', uid, target.email ?? null);
        return reply({ ok: true });
      }
      // message
      if (!target.email) return reply({ ok: false, error: 'Dieser Nutzer hat keine E-Mail-Adresse.' });
      const text = String(b.text ?? '').trim();
      if (text.length < 2) return reply({ ok: false, error: 'Bitte schreibe eine Nachricht.' });
      if (text.length > MAX_LEN) return reply({ ok: false, error: `Die Nachricht ist zu lang (höchstens ${MAX_LEN} Zeichen).` });
      const title = String(b.subject ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120) || 'Nachricht von Rätslio?';
      const sent = await sendNote(gmail, target.email, userName(target), title, text, undefined, myAid);
      if (!sent) return reply({ ok: false, error: 'Die Mail konnte nicht gesendet werden.' });
      await log('Nachricht gesendet', uid, target.email ?? null, `Betreff: ${title}`, text);
      return reply({ ok: true });
    }

    const id = String(b.id ?? '').trim();
    if (!/^ID-[A-Za-z0-9]{6,40}$/.test(id)) return reply(UNKNOWN);
    const { data: t } = await admin.from('support_tickets').select('*').eq('id', id).maybeSingle();
    if (!t) return reply(UNKNOWN);
    if (isSupport && (t.ato || t.topic === ATO_TOPIC)) return reply(UNKNOWN);

    if (b.action === 'delete_ticket') {
      const { error: de } = await admin.from('support_tickets').delete().eq('id', id);
      if (de) return reply({ ok: false, error: 'Die Nachricht konnte nicht gelöscht werden.' });
      await log('Support-Nachricht gelöscht', null, t.email ?? null, `${id} · ${t.topic ?? ''}`, `Nachricht von ${t.name ?? ''} <${t.email}> (${t.created_at}):\n${t.message ?? ''}` + ((t.replies ?? []).length ? '\n\nAntworten:\n' + (t.replies ?? []).map((r: any) => `[${r.at}]\n${r.text}`).join('\n\n') : ''));
      return reply({ ok: true });
    }

    if (b.action === 'get') {
      return reply({ ok: true, ticket: { id: t.id, email: t.email, name: t.name, topic: t.topic, message: t.message, version: t.app_version ?? null, created_at: t.created_at, replies: t.replies ?? [], ato: t.ato ?? null } });
    }

    if (b.action === 'beta_allow') {  // getBeta Anfrage erlauben (nur Oberadmin)
      if (!isSuper || t.topic !== 'getBeta Anfrage') return reply(DENIED);
      const em = String(t.email).toLowerCase();
      const { error: ie } = await admin.from('beta_tester').upsert({ email: em, added_by: myEmail });
      if (ie) return reply({ ok: false, error: 'Der Tester konnte nicht gespeichert werden.' });
      const sub = String(b.subject ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 150) || TESTER_SUBJECT;
      const txt = String(b.text ?? '').trim().slice(0, 5000) || TESTER_TEXT;
      const mailed = await sendNote(gmail, em, '', sub, txt, { label: 'Beta öffnen', url: SITE + '/beta/' }, myAid);
      await log('Beta-Tester hinzugefügt', t.id, em, 'getBeta Anfrage');
      return reply({ ok: true, mailed });
    }

    if (b.action === 'send') {
      const answer = String(b.text ?? '').trim();
      if (answer.length < 2) return reply({ ok: false, error: 'Bitte schreibe eine Antwort.' });
      if (answer.length > MAX_LEN) return reply({ ok: false, error: `Die Antwort ist zu lang (höchstens ${MAX_LEN} Zeichen).` });
      const topic = String(t.topic ?? 'Support');
      const client = new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: gmail, password: (Deno.env.get('GMAIL_APP_PASSWORD') ?? '').replace(/\s+/g, '') } } });
      try {
        await client.send({
          from: `Raetslio Support <${gmail}>`, to: t.email,
          subject: subj(`Re: ${topic} - Raetslio Support`),
          content: mailText(t.name ?? '', answer, topic, t.message, myAid), html: mailHtml(t.name ?? '', answer, topic, t.message, myAid),
        });
      } finally { try { await client.close(); } catch (_e) { /* egal */ } }
      const replies = [...(t.replies ?? []), { at: new Date().toISOString(), text: answer }];
      await admin.from('support_tickets').update({ replies }).eq('id', id);
      await log('Support-Antwort gesendet', null, t.email ?? null, `${id} · ${topic}`, `Antwort:\n${answer}\n\nUrsprüngliche Nachricht von ${t.name ?? ''} <${t.email}>:\n${t.message ?? ''}`);
      return reply({ ok: true, replies });
    }
    return reply({ ok: false, error: 'Unbekannte Aktion.' });
  } catch (_e) {
    return reply({ ok: false, error: 'Unerwarteter Fehler. Bitte versuche es später erneut.' });
  }
});
