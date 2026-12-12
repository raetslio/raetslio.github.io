/* Notfall-Code (Konto-Uebernahme): Seite /ato/, Funktion und Kontoblock sind vorhanden und nicht indexierbar. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('/beta/ato/ ist nicht indexierbar, gesperrt in robots.txt und nicht in der Sitemap', () => {
  assert.ok(read('ato/index.html').includes('<meta name="robots" content="noindex, nofollow">'));
  assert.match(read('robots.txt'), /Disallow: \/ato\//);
  assert.ok(!read('sitemap.xml').includes('/beta/ato/'));
});

test('Konto-Skript enthaelt den Notfall-Code-Block und ruft die Funktion ato auf', () => {
  const a = read('js/account.js');
  assert.ok(a.includes('acct-atobox') && a.includes("invoke('ato'"));
});

test('Funktion und SQL speichern nur Hashes und lassen Nutzer nicht an die Tabelle', () => {
  const ts = read('supabase/functions/ato/index.ts'), sql = read('supabase/ato.sql');
  assert.match(ts, /SHA-256/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on table public\.ato_codes from anon, authenticated/);
});

test('Support-Nachricht aus /ato/: Prüfvermerk kommt vom Server in eigener Spalte, nicht aus dem Freitext', () => {
  const ts = read('supabase/functions/ato/index.ts'), adm = read('supabase/functions/support-admin/index.ts'), ans = read('answer/index.html');
  assert.match(ts, /action === 'support'/);
  assert.match(ts, /SYSTEM-PRUEFUNG/);
  assert.match(ts, /insert\(\{[^}]*ato\b/);
  assert.ok(adm.includes('ato: t.ato') && ans.includes('System-Prüfung'));
  assert.ok(read('supabase/ato.sql').includes('ato_logout_session'));
});

test('Admin-Nutzerverwaltung: nur Admin, Admins geschuetzt, Nachricht ohne Support-Hinweis', () => {
  const ts = read('supabase/functions/support-admin/index.ts'), ans = read('answer/index.html');
  for (const a of ['users', 'block', 'unblock', 'delete_user', 'message']) assert.ok(ts.includes(`'${a}'`), a);
  assert.ok(ts.indexOf('!admins.includes') < ts.indexOf("b.action === 'users'"), 'Admin-Pruefung vor den Nutzeraktionen');
  assert.match(ts, /isAdmin\) return reply/);
  const note = ts.slice(ts.indexOf('function noteHtml'), ts.indexOf('/** Neutrale Mail senden'));
  assert.ok(!/support|antwort/i.test(note), 'Mail-Vorlage darf nicht auf Support hinweisen');
  assert.ok(ts.includes('from: `Raetslio <'));
  assert.ok(ans.includes('#nutzer') && ans.includes("action: 'message'") && ans.includes("'delete_user'"));
});

test('Sperren und Loeschen schicken eine Mail mit Grund oder neutralem Standardtext', () => {
  const ts = read('supabase/functions/support-admin/index.ts'), ans = read('answer/index.html');
  assert.match(ts, /Wir haben dein Konto gesperrt\. Bei Fragen melde dich beim Support\./);
  assert.match(ts, /Wir haben dein Konto gelöscht\./);
  assert.ok(ts.includes("noticeText(std, reason)") && ts.includes("STD_BLOCK") && ts.includes("noticeText(STD_DELETE, reason)"));
  assert.ok(ans.includes("reason: val('br')") && ans.includes("reason: val('dr')"));
});

test('Entsperren schickt ebenfalls eine Mail', () => {
  const ts = read('supabase/functions/support-admin/index.ts');
  assert.ok(ts.includes('STD_UNBLOCK') && ts.includes("'Dein Konto wurde entsperrt'"));
});

test('E-Mail-Eingang: Funktion prueft Geheimnis, nutzt Tabelle support_tickets und zaehlt nicht gegen Support-Limits', () => {
  const inb = read('supabase/functions/inbound-mail/index.ts'), sup = read('supabase/functions/support/index.ts'), gs = read('supabase/gmail-inbound.gs');
  assert.match(inb, /x-inbound-secret/);
  assert.match(inb, /Mail\.raetslio@icloud\.com/);
  assert.match(inb, /from\('support_tickets'\)\.insert/);
  assert.match(sup, /neq\('topic', INBOUND_TOPIC\)/);
  assert.match(gs, /inbound-mail/);
  assert.match(gs, /Raetslio Support/);
});

test('Konto-Sicherung: Loesch-Mails mit Recovery-Link, Seite, Weiterleitung und Admin-Bereich', () => {
  const ts = read('supabase/functions/support-admin/index.ts'), rc = read('supabase/functions/recovery/index.ts');
  assert.ok(ts.includes("makeBackup(admin, u.user, 'user')") && ts.includes("makeBackup(admin, target, 'admin')"));
  assert.ok(ts.includes('/beta/recovery/${id}') && ts.includes('recoveryBtn(bid)'));
  assert.ok(ts.includes("'backup_restore'") && ts.includes("'backup_reject'"));
  assert.ok(rc.includes("action === 'delete'") && rc.includes("action === 'request'") && rc.includes('AES-GCM'));
  assert.ok(read('404.html').includes('/beta/recovery/?id='));
  assert.ok(read('answer/index.html').includes('#sicherungen') && read('recovery/index.html').includes("'/functions/v1/recovery'"));
  assert.ok(read('supabase/recovery.sql').includes('100 days'));
});
