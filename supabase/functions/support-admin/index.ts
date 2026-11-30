// Supabase Edge Function: support-admin
// Nur für dich (Admin): listet alle Support-Nachrichten (action "list"), lädt eine Nachricht anhand der Answer-ID ("get") und schickt die Antwort als schöne HTML-Mail an den Nutzer ("send").
// Nutzerverwaltung (ebenfalls nur Admin): "users" (alle Konten), "block" / "unblock" (Konto sperren / entsperren), "delete_user" (Konto samt Daten löschen)
// und "message" (Nachricht an einen Nutzer, ohne dass er zuerst geschrieben hat; die Mail sagt nirgends, dass sie vom Support kommt).
// Sperren, Entsperren und Löschen schicken dem Nutzer automatisch eine Mail; optional mit "reason" (Grund des Admins), sonst mit neutralem Standardtext.
// Sperre auf Zeit: "block" mit "days" (1-3650) und optional "unlock_text" (Text der Entsperr-Mail). Tabelle account_unlocks + pg_cron (supabase/account_unlocks.sql)
// rufen alle paar Minuten diese Funktion mit dem Header x-cron-secret (Geheimnis CRON_SECRET) auf; sie entsperrt fällige Konten und mailt dem Nutzer.
// Deploy mit:  supabase functions deploy support-admin --no-verify-jwt   (Admin-Prüfung läuft weiterhin in der Funktion)
// Aufgerufen von https://raetslio.github.io/answer/ (Liste) und https://raetslio.github.io/answer/<ID>/ (einzelne Nachricht)
//
// Geheimnisse (zusätzlich zu GMAIL_USER, GMAIL_APP_PASSWORD, SUPPORT_TO der Funktion "support"):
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
function mailHtml(name: string, answer: string, topic: string, original: string) {
  const hello = name ? `Hallo ${esc(name)},` : 'Hallo,';
  return `<!doctype html><html lang="de"><body style="margin:0;padding:0;background:#e9edf2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9edf2"><tr><td align="center" style="padding:36px 14px 28px;font-family:-apple-system,'Segoe UI',Arial,sans-serif">
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 26px"><tr>
    <td style="font-size:44px;line-height:1;font-weight:800;color:#3c5a6e;padding-right:10px;letter-spacing:-1px">Rätslio</td>
    <td><img src="${SITE}/icons/rl-180.png" width="50" height="50" alt="?" style="display:block;border-radius:12px"></td>
  </tr></table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-top:10px solid #44596b;border-radius:26px"><tr><td style="padding:34px 34px 30px">
    <h1 style="margin:0 0 20px;font-size:28px;line-height:1.25;color:#3a4b5a">Antwort vom Rätslio?-Support</h1>
    <p style="margin:0 0 14px;font-size:17px;line-height:1.65;color:m3f4a53">${hello}</p>
    ${para(answer)}
    <p style="margin:20px 0 0;font-size:17px;line-height:1.65;color:#3f4a53">Viele Grüße<br><b>Der Rätslio?-Support</b></p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0 0"><tr><td align="center">
      <a href="${SITE}/" style="display:block;background:#44596b;color:#ffffff;text-decoration:none;font-size:19px;font-weight:700;padding:18px 24px;border-radius:18px;text-align:center">Zu Rätslio?</a>
    <div style="border-top:2px solid #e3e8ee;margin:30px 0 20px"></div>
    <div style="border-left:4px solid #d9946e;background:#f6f2ee;border-radius:6px;padding:12px 16px;margin:0 0 18px">
      <div style="font-size:12px;color:#7a7268;margin-bottom:6px;text-transform:uppercase;letter-spacing:.6px">Deine Nachricht an uns · ${esc(topic)}</div>
      <div style="font-size:15px;line-height:1.55;color:#4a4a48;white-space:pre-wrap">${esc(original)}</div>
    </div>
    <p style="margin:0;font-size:15px;line-height:1.6;color:#7b8590">Noch eine Frage? Schreib uns einfach nochmal über die <a href="${SITE}/support/" style="color:#3c5a6e;font-weight:600">Supportseite</a> bei Rätslio?. Antworten auf diese E-Mail werden nicht gelesen.
  </td></tr></table>
  <p style="margin:26px 0 0;font-size:15px;color:#8a929a">Rätslio?</p>
</td></tr></table></body></html>`;
}

function mailText(name: string, answer: string, topic: string, original: string) {
  return `${name ? `Hallo ${name},` : 'Hallo,'}\n\n${answer}\n\nViele Grüße\nDein Rätslio?-Team\n\n---\nDeine Nachricht an uns (${topic}):\n${original}\n\nNoch eine Frage? Schreib uns einfach nochmal über die Kontoseite bei Rätslio? (${SITE}/konto/). Antworten auf diese E-Mail werden nicht gelesen.\n`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BAN = '876000h'; // ca. 100 Jahre = dauerhaft gesperrt (Supabase kennt keine unbefristete Sperre)

/** Neutrale Mail von Rätslio?: gleicher Look, aber ohne "Support", ohne zitierte Nutzernachricht und ohne Hinweis auf eine Antwort. */
function noteHtml(name: string, title: string, text: string) {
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
      <a href="${SITE}/" style="display:block;background:#44596b;color:#ffffff;text-decoration:none;font-size:19px;font-weight:700;padding:18px 24px;border-radius:18px;text-align:center">Zu Rätslio?</a>
    </td></tr></table>
  </td></tr></table>
  <p style="margin:26px 0 0;font-size:15px;color:#8a929a">Rätslio?</p>
</td></tr></table></body></html>`;
}

function noteText(name: string, text: string) {
  return `${name ? `Hallo ${name},` : 'Hallo,'}\n\n${text}\n\nViele Grüße\nRätslio?\n${SITE}/\n`;
}

/** Neutrale Mail senden (Nachricht, Sperre, Löschung). Gibt true zurück, wenn der Versand geklappt hat. */
async function sendNote(gmail: string, to: string, name: string, title: string, text: string) {
  const client = new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: gmail, password: (Deno.env.get('GMAIL_APP_PASSWORD') ?? '').replace(/\s+/g, '') } } });
  try {
    await client.send({ from: `Raetslio <${gmail}>`, to, subject: subj(title) || 'Nachricht von Raetslio', content: noteText(name, text), html: noteHtml(name, title, text) });
    return true;
  } catch (_e) { return false; }
  finally { try { await client.close(); } catch (_e) { /* egal */ } }
}
const userName = (t: any) => String((t.user_metadata ?? {}).name ?? (t.user_metadata ?? {}).full_name ?? (t.user_metadata ?? {}).display_name ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80);
const STD_BLOCK = 'Wir haben dein Konto gesperrt. Bei Fragen melde dich beim Support.';
const STD_UNBLOCK = 'Wir haben dein Konto wieder entsperrt. Du kannst dich wieder anmelden. Bei Fragen melde dich beim Support.';
const STD_DELETE = 'Wir haben dein Konto gelöscht. Bei Fragen melde dich beim Support.';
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
async function allUsers(admin: any, admins: string[]) {
  const out: any[] = [];
  const unl: Record<string, string> = {};
  try { const { data: ur } = await admin.from('account_unlocks').select('user_id,unlock_at'); for (const r of ur ?? []) unl[r.user_id] = r.unlock_at; } catch (_e) { /* Tabelle fehlt noch */ }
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
        unlock_at: unl[x.id] ?? null,
      });
    }
    if (us.length < 200) break;
  }
  return out.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const cron = Deno.env.get('CRON_SECRET') ?? '';
    if (cron && req.headers.get('x-cron-secret') === cron) {
      const adm = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
      return reply({ ok: true, unlocked: await processUnlocks(adm, Deno.env.get('GMAIL_USER')!) });
    }
    const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: u, error: ue } = await asUser.auth.getUser();
    if (ue || !u.user || !u.user.email) return reply(DENIED);

    const gmail = Deno.env.get('GMAIL_USER')!;
    const admins = (Deno.env.get('ADMIN_EMAILS') || Deno.env.get('SUPPORT_TO') || gmail).split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (!admins.includes(u.user.email.toLowerCase())) return reply(DENIED);

    const b = await req.json().catch(() => ({}));
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    if (b.action === 'list') {
      const { data: rows, error: le } = await admin.from('support_tickets').select('id,email,name,topic,message,created_at,replies,ato').order('created_at', { ascending: false }).limit(200);
      if (le) return reply({ ok: false, error: 'Die Nachrichten konnten nicht geladen werden.' });
      return reply({ ok: true, tickets: (rows ?? []).map((r: any) => ({ id: r.id, email: r.email, name: r.name, topic: r.topic, snippet: String(r.message ?? '').slice(0, 160), created_at: r.created_at, replies: (r.replies ?? []).length, ato: !!r.ato })) });
    }

    // ---- Nutzerverwaltung ----
    if (b.action === 'users') {
      try { try { await processUnlocks(admin, gmail); } catch (_e) { /* egal */ }
        return reply({ ok: true, users: await allUsers(admin, admins), me: u.user.id }); }
      catch (_e) { return reply({ ok: false, error: 'Die Nutzer konnten nicht geladen werden.' }); }
    }
    if (['block', 'unblock', 'delete_user', 'message'].includes(b.action)) {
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
        const mailed = target.email ? await sendNote(gmail, target.email, userName(target), 'Dein Konto wurde gesperrt', noticeText(std, reason)) : false;
        return reply({ ok: true, mailed, unlock_at: unlockAt });
      }
      if (b.action === 'unblock') {
        const { error } = await admin.auth.admin.updateUserById(uid, { ban_duration: 'none' });
        if (error) return reply({ ok: false, error: 'Das Konto konnte nicht entsperrt werden.' });
        await admin.from('account_unlocks').delete().eq('user_id', uid);
        const note = reason ? `Wir haben dein Konto wieder entsperrt. Du kannst dich wieder anmelden.\n\n${reason}` : STD_UNBLOCK;
        const mailed = target.email ? await sendNote(gmail, target.email, userName(target), 'Dein Konto wurde entsperrt', note) : false;
        return reply({ ok: true, mailed });
      }
      if (b.action === 'delete_user') {
        // Spielstände zuerst entfernen (falls die Tabelle nicht per ON DELETE CASCADE hängt), dann das Konto.
        // Adresse und Name vorher merken, die Mail geht erst nach erfolgreichem Löschen raus.
        const mailTo = target.email ?? '', mailName = userName(target);
        try { await admin.from('user_data').delete().eq('user_id', uid); } catch (_e) { /* egal */ }
        try { await admin.from('account_unlocks').delete().eq('user_id', uid); } catch (_e) { /* egal */ }
        const { error } = await admin.auth.admin.deleteUser(uid);
        if (error) return reply({ ok: false, error: 'Das Konto konnte nicht gelöscht werden.' });
        const mailed = mailTo ? await sendNote(gmail, mailTo, mailName, 'Dein Konto wurde gelöscht', noticeText(STD_DELETE, reason)) : false;
        return reply({ ok: true, mailed });
      }
      // message
      if (!target.email) return reply({ ok: false, error: 'Dieser Nutzer hat keine E-Mail-Adresse.' });
      const text = String(b.text ?? '').trim();
      if (text.length < 2) return reply({ ok: false, error: 'Bitte schreibe eine Nachricht.' });
      if (text.length > MAX_LEN) return reply({ ok: false, error: `Die Nachricht ist zu lang (höchstens ${MAX_LEN} Zeichen).` });
      const title = String(b.subject ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 120) || 'Nachricht von Rätslio?';
      const sent = await sendNote(gmail, target.email, userName(target), title, text);
      if (!sent) return reply({ ok: false, error: 'Die Mail konnte nicht gesendet werden.' });
      return reply({ ok: true });
    }

    const id = String(b.id ?? '').trim();
    if (!/^ID-[A-Za-z0-9]{6,40}$/.test(id)) return reply(UNKNOWN);
    const { data: t } = await admin.from('support_tickets').select('*').eq('id', id).maybeSingle();
    if (!t) return reply(UNKNOWN);

    if (b.action === 'get') {
      return reply({ ok: true, ticket: { id: t.id, email: t.email, name: t.name, topic: t.topic, message: t.message, created_at: t.created_at, replies: t.replies ?? [], ato: t.ato ?? null } });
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
          content: mailText(t.name ?? '', answer, topic, t.message), html: mailHtml(t.name ?? '', answer, topic, t.message),
        });
      } finally { try { await client.close(); } catch (_e) { /* egal */ } }
      const replies = [...(t.replies ?? []), { at: new Date().toISOString(), text: answer }];
      await admin.from('support_tickets').update({ replies }).eq('id', id);
      return reply({ ok: true, replies });
    }
    return reply({ ok: false, error: 'Unbekannte Aktion.' });
  } catch (_e) {
    return reply({ ok: false, error: 'Unerwarteter Fehler. Bitte versuche es später erneut.' });
  }
});
