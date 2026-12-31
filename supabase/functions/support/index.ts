// Supabase Edge Function: support
// Nutzer schreiben dem Support direkt aus der Website – angemeldet oder ohne Anmeldung (dann mit E-Mail-Adresse im Formular). Versand über Gmail (App-Passwort).
// Angemeldet: Die E-Mail-Adresse kommt aus der geprüften Anmeldung. Ohne Anmeldung: aus dem Formular, in der Mail als „nicht bestätigt“ gekennzeichnet.
// Gegen Missbrauch ohne Anmeldung: verstecktes Feld (Honeypot), höchstens 3 Nachrichten je E-Mail-Adresse und Tag, höchstens 30 anonyme Nachrichten insgesamt pro Tag.
// Jede Nachricht bekommt eine zufällige Answer-ID und wird in der Tabelle support_tickets gespeichert (supabase/support_tickets.sql).
// Die Mail an dich enthält den Link https://raetslio.github.io/answer/<ID>/ – dort antwortest du (Edge Function support-admin).
// Der Nutzer erfährt die ID nie.
//
// Einrichten:
//   1) Google-Konto: Bestätigung in zwei Schritten aktivieren, unter https://myaccount.google.com/apppasswords ein App-Passwort erzeugen.
//   2) supabase secrets set GMAIL_USER=deine.adresse@gmail.com GMAIL_APP_PASSWORD="abcd efgh ijkl mnop" SUPPORT_TO=deine.adresse@gmail.com
//      (SUPPORT_TO ist optional, Standard ist GMAIL_USER)
//   3) supabase functions deploy support
// Die Schlüssel SUPABASE_URL, SUPABASE_ANON_KEY und SUPABASE_SERVICE_ROLE_KEY stellt Supabase automatisch bereit.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

// Push-Nachricht an die Admin-App (Funktion "push"); Fehler und Wartezeit dürfen nie stören.
async function pushAdmin(title: string, body: string, url: string, tag?: string) {
  try { await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/push`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-advent-secret': Deno.env.get('ADVENT_SECRET') ?? '', Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''}` }, body: JSON.stringify({ action: 'notify', title, body, url, tag }), signal: AbortSignal.timeout(6000) }); } catch (_e) { /* egal */ }
}


const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const SITE = 'https://raetslio.github.io';
const MAX_PER_DAY = 5;        // Nachrichten pro Nutzer und Tag
const MAX_ANON_PER_EMAIL = 3; // ohne Anmeldung: pro E-Mail-Adresse und Tag
const MAX_ANON_TOTAL = 30;    // ohne Anmeldung: alle zusammen pro Tag
const MAX_LEN = 4000;         // Zeichen pro Nachricht
const INBOUND_TOPIC = 'E-Mail-Antwort'; // Tickets aus der Funktion inbound-mail zählen nicht gegen die Limits ohne Anmeldung
const TOPICS: Record<string, string> = { question: 'Frage', bug: 'Fehler melden', idea: 'Idee / Wunsch', other: 'Sonstiges' };

const FAIL = 'Die Nachricht konnte nicht gesendet werden. Bitte versuche es später erneut.';
const reply = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { ...CORS, 'Content-Type': 'application/json' } });
const newId = () => {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return 'ID-' + Array.from(b, (x) => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
};
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const subj = (s: string) => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss').replace(/[–—]/g, '-').replace(/[^\x20-\x7E]/g, '').replace(/[?=]/g, '').replace(/\s+/g, ' ').trim();
const oneLine = (s: unknown, n: number) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, n);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: u, error: ue } = await asUser.auth.getUser();
    const authed = !ue && !!u?.user?.email;

    const body = await req.json().catch(() => ({}));
    const anonEmail = oneLine(body.email, 200).toLowerCase();
    if (!authed) {
      if (String(body.hp ?? '').trim()) return reply({ ok: true }); // Honeypot: Bots füllen das versteckte Feld aus
      if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(anonEmail)) return reply({ ok: false, error: 'Bitte gib eine gültige E-Mail-Adresse an, damit wir dir antworten können.' });
    }
    const message = String(body.message ?? '').trim();
    if (message.length < 5) return reply({ ok: false, error: 'Bitte schreibe eine Nachricht (mindestens 5 Zeichen).' });
    const maxLen = message.startsWith('Schlechte KI-Antwort') ? 30000 : MAX_LEN; // Daumen runter im KI-Support: ganzer Chatverlauf
    if (message.length > maxLen) return reply({ ok: false, error: `Die Nachricht ist zu lang (höchstens ${maxLen} Zeichen).` });
    const topic = TOPICS[String(body.topic)] ?? TOPICS.question;

    // Tageslimit gegen Missbrauch
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const today = new Date().toISOString().slice(0, 10);
    const meta = (authed ? (u.user!.app_metadata ?? {}) : {}) as Record<string, any>;
    const count = meta.support_day === today ? Number(meta.support_count ?? 0) : 0;
    if (authed && count >= MAX_PER_DAY) return reply({ ok: false, error: `Du kannst pro Tag höchstens ${MAX_PER_DAY} Nachrichten senden.` });
    if (!authed) {
      const since = `${today}T00:00:00Z`;
      const { count: c1 } = await admin.from('support_tickets').select('id', { count: 'exact', head: true }).is('user_id', null).neq('topic', INBOUND_TOPIC).gte('created_at', since);
      if ((c1 ?? 0) >= MAX_ANON_TOTAL) return reply({ ok: false, error: 'Der Support ist heute stark ausgelastet. Bitte versuche es morgen erneut oder melde dich an.' });
      const { count: c2 } = await admin.from('support_tickets').select('id', { count: 'exact', head: true }).is('user_id', null).neq('topic', INBOUND_TOPIC).eq('email', anonEmail).gte('created_at', since);
      if ((c2 ?? 0) >= MAX_ANON_PER_EMAIL) return reply({ ok: false, error: `Mit dieser E-Mail-Adresse kannst du pro Tag höchstens ${MAX_ANON_PER_EMAIL} Nachrichten senden.` });
    }

    const gmail = Deno.env.get('GMAIL_USER') ?? '', pass = Deno.env.get('GMAIL_APP_PASSWORD') ?? '';
    if (!gmail || !pass) { console.error('support: Geheimnisse GMAIL_USER / GMAIL_APP_PASSWORD fehlen'); return reply({ ok: false, code: 'secrets', error: FAIL }); }
    const to = Deno.env.get('SUPPORT_TO') || gmail;
    const email = authed ? u.user!.email! : anonEmail;
    const name = authed ? oneLine((u.user!.user_metadata as any)?.name ?? '', 60) : '';
    const who = authed ? email : `${email} (ohne Anmeldung, E-Mail nicht bestätigt)`;

    const id = newId();
    const page = oneLine(body.page, 200), ua = oneLine(body.ua, 300), ver = oneLine(body.ver, 20) || 'unbekannt';
    const row: any = { id, user_id: authed ? u.user!.id : null, email, name: name || null, topic, message };
    let { error: ie } = await admin.from('support_tickets').insert({ ...row, app_version: ver });
    // Spalte app_version fehlt noch (supabase/support_version.sql nicht ausgeführt): ohne Version speichern
    if (ie && /app_version/i.test(ie.message)) ({ error: ie } = await admin.from('support_tickets').insert(row));
    if (ie) { console.error('support: Datenbank (Tabelle support_tickets angelegt?):', ie.message); return reply({ ok: false, code: 'db', error: FAIL }); }
    const link = `${SITE}/answer/${id}/`;

    const text = [
      `Neue Support-Nachricht`,
      ``,
      `Von: ${who}${name ? ` (${name})` : ''}`,
      `Thema: ${topic}`,
      `Seite: ${page}`,
      `Version: ${ver}`,
      `Browser: ${ua}`,
      ``,
      message,
      ``,
      `Antworten: ${link}`,
    ].join('\n');
    const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#23272a;max-width:560px">
<p style="margin:0 0 12px"><b>Neue Support-Nachricht</b></p>
<p style="margin:0 0 12px;color:#555">Von <b>${esc(who)}</b>${name ? ` (${esc(name)})` : ''}<br>Thema: ${esc(topic)}<br>Seite: ${esc(page)}<br>Version: ${esc(ver)}</p>
<div style="border-left:4px solid #d9946e;background:#f6f2ee;padding:12px 14px;border-radius:6px;white-space:pre-wrap">${esc(message)}</div>
<p style="margin:18px 0"><a href="${link}" style="background:#3c5a6e;color:#fff;text-decoration:none;padding:11px 18px;border-radius:8px;display:inline-block">Jetzt antworten</a></p>
<p style="margin:0;color:#888;font-size:12px">Browser: ${esc(ua)}</p></div>`;

    const client = new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: gmail, password: pass.replace(/\s+/g, '') } } });
    try {
      await client.send({ from: gmail, to, replyTo: email, subject: subj(`[Raetslio Support] ${topic} - ${email} - v${ver}${authed ? '' : ' (ohne Anmeldung)'}`), content: text, html });
    } catch (e) {
      console.error('support: E-Mail-Versand (Gmail) fehlgeschlagen:', (e as Error).message);
      await admin.from('support_tickets').delete().eq('id', id);
      return reply({ ok: false, code: 'smtp', error: FAIL });
    } finally {
      try { await client.close(); } catch (_e) { /* egal */ }
    }
    // Protokoll (/hist/): Eingang der Nachricht mit Absender, Betreff und vollem Text (Zeit setzt die Datenbank). Ein Fehler hier stört nichts.
    try { await admin.from('admin_log').insert({ action: 'E-Mail an den Support empfangen', target_id: authed ? u.user!.id : null, target_email: email, details: `Betreff: ${topic} · ${id}`, content: message }); } catch (_e) { /* Tabelle admin_log fehlt */ }
    if (authed) await admin.auth.admin.updateUserById(u.user!.id, { app_metadata: { ...meta, support_day: today, support_count: count + 1 } });
    await pushAdmin('Neue Support-Nachricht', `${topic} · ${email}`, `/answer/${id}/`, 'support');
    return reply({ ok: true });
  } catch (e) {
    console.error('support: unerwarteter Fehler:', (e as Error).message);
    return reply({ ok: false, code: 'crash', error: FAIL });
  }
});
