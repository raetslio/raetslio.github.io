// Supabase Edge Function: inbound-mail
// Nimmt Mails entgegen, die jemand an Mail.raetslio@gmail.com schickt (z. B. als Antwort auf eine Rätslio?-Mail), legt dafür ein Ticket in support_tickets an
// (erscheint dann auf https://raetslio.github.io/answer/ wie jede andere Nachricht) und schickt dir eine Mail an Mail.raetslio@icloud.com.
// Aufgerufen wird die Funktion vom Google-Apps-Script supabase/gmail-inbound.gs, das im Gmail-Konto läuft. Anmeldung nur über das gemeinsame Geheimnis INBOUND_SECRET (Header x-inbound-secret).
//
// Einrichten:
//   1) supabase secrets set INBOUND_SECRET="<langer zufälliger Text>"
//      (optional: INBOUND_NOTIFY_TO=andere.adresse@icloud.com, Standard: Mail.raetslio@icloud.com)
//   2) supabase functions deploy inbound-mail --no-verify-jwt
//   3) Skript supabase/gmail-inbound.gs im Gmail-Konto einrichten (Anleitung im Kopf der Datei).
// GMAIL_USER und GMAIL_APP_PASSWORD (Versand) sind schon von der Funktion "support" gesetzt.
// Doppelte Mails werden erkannt: Die Answer-ID wird aus der Gmail-Nachrichten-ID berechnet (HMAC), ein zweiter Versand derselben Mail legt kein zweites Ticket an.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

// Push-Nachricht an die Admin-App (Funktion "push"); Fehler und Wartezeit dürfen nie stören.
async function pushAdmin(title: string, body: string, url: string, tag?: string) {
  try { await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/push`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-advent-secret': Deno.env.get('ADVENT_SECRET') ?? '', Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''}` }, body: JSON.stringify({ action: 'notify', title, body, url, tag }), signal: AbortSignal.timeout(6000) }); } catch (_e) { /* egal */ }
}


const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-inbound-secret',
};
const SITE = 'https://raetslio.github.io';
const TOPIC = 'E-Mail-Antwort';  // gleiches Wort steht in der Funktion "support" (zählt nicht gegen deren Tageslimit)
const MAX_LEN = 4000;
const MAX_PER_SENDER = 10;       // Mails je Absender und Tag
const MAX_TOTAL = 100;           // alle eingehenden Mails zusammen pro Tag

const reply = (body: unknown) =>
  new Response(JSON.stringify(body), { headers: { ...CORS, 'Content-Type': 'application/json' } });
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const subj = (s: string) => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss').replace(/[–—]/g, '-').replace(/[^\x20-\x7E]/g, '').replace(/[?=]/g, '').replace(/\s+/g, ' ').trim();
const oneLine = (s: unknown, n: number) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, n);

function sameSecret(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

async function ticketId(secret: string, messageId: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(messageId)));
  return 'ID-' + Array.from(sig.slice(0, 8), (x) => x.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const secret = Deno.env.get('INBOUND_SECRET') ?? '';
    if (!secret) { console.error('inbound-mail: Geheimnis INBOUND_SECRET fehlt'); return reply({ ok: false, error: 'not configured' }); }
    if (!sameSecret(req.headers.get('x-inbound-secret') ?? '', secret)) return new Response(JSON.stringify({ ok: false, error: 'denied' }), { status: 401, headers: { ...CORS, 'Content-Type': 'application/json' } });

    const b = await req.json().catch(() => ({}));
    const messageId = oneLine(b.messageId, 200);
    const email = oneLine(b.from, 200).toLowerCase();
    const mailSubject = oneLine(b.subject, 200);
    const message = String(b.body ?? '').replace(/\r\n/g, '\n').trim().slice(0, MAX_LEN);
    if (!messageId) return reply({ ok: false, error: 'messageId fehlt' });
    if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(email)) return reply({ ok: true, skipped: 'ungueltige Absenderadresse' });
    const gmail = Deno.env.get('GMAIL_USER') ?? '', pass = Deno.env.get('GMAIL_APP_PASSWORD') ?? '';
    if (gmail && email === gmail.toLowerCase()) return reply({ ok: true, skipped: 'eigene Adresse' });
    if (!gmail || !pass) { console.error('inbound-mail: GMAIL_USER / GMAIL_APP_PASSWORD fehlen'); return reply({ ok: false, error: 'secrets' }); }

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const id = await ticketId(secret, messageId);

    // Tageslimit gegen Mail-Fluten (bereits gespeicherte Mails zählen mit, ein erneuter Versand derselben Mail wird unten als Doppelte erkannt)
    const since = `${new Date().toISOString().slice(0, 10)}T00:00:00Z`;
    const { count: total } = await admin.from('support_tickets').select('id', { count: 'exact', head: true }).eq('topic', TOPIC).gte('created_at', since);
    const { count: mine } = await admin.from('support_tickets').select('id', { count: 'exact', head: true }).eq('topic', TOPIC).eq('email', email).gte('created_at', since);
    if ((total ?? 0) >= MAX_TOTAL || (mine ?? 0) >= MAX_PER_SENDER) {
      const { data: known } = await admin.from('support_tickets').select('id').eq('id', id).maybeSingle();
      if (!known) return reply({ ok: true, skipped: 'Tageslimit' });
    }

    const text = message.length >= 1 ? message : '(Die Mail hatte keinen Text.)';
    const full = mailSubject ? `Betreff: ${mailSubject}\n\n${text}` : text;
    const { error: ie } = await admin.from('support_tickets').insert({ id, user_id: null, email, name: oneLine(b.name, 60) || null, topic: TOPIC, message: full });
    if (ie) {
      if ((ie as any).code === '23505') return reply({ ok: true, duplicate: true }); // diese Mail ist schon eingetragen
      console.error('inbound-mail: Datenbank:', ie.message);
      return reply({ ok: false, error: 'db' });
    }

    // Protokoll (/hist/): Eingang der Mail mit Absender, Betreff und vollem Text (Zeit setzt die Datenbank). Ein Fehler hier stört nichts.
    try { await admin.from('admin_log').insert({ action: 'E-Mail an den Support empfangen', target_email: email, details: `Betreff: ${mailSubject || '(ohne)'} · ${id}`, content: text }); } catch (_e) { /* Tabelle admin_log fehlt */ }

    await pushAdmin('Neue E-Mail an den Support', `${email}: ${mailSubject || '(ohne Betreff)'}`, `/answer/${id}/`, 'support');
    const link = `${SITE}/answer/${id}/`;
    const to = Deno.env.get('INBOUND_NOTIFY_TO') || 'Mail.raetslio@icloud.com';
    const plain = [`Neue E-Mail an Mail.raetslio@gmail.com`, ``, `Von: ${email}`, `Betreff: ${mailSubject || '(ohne)'}`, ``, text, ``, `Antworten: ${link}`].join('\n');
    const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#23272a;max-width:560px">
<p style="margin:0 0 12px"><b>Neue E-Mail an Mail.raetslio@gmail.com</b></p>
<p style="margin:0 0 12px;color:#555">Von <b>${esc(email)}</b> (E-Mail nicht bestätigt)<br>Betreff: ${esc(mailSubject || '(ohne)')}</p>
<div style="border-left:4px solid #d9946e;background:#f6f2ee;padding:12px 14px;border-radius:6px;white-space:pre-wrap">${esc(text)}</div>
<p style="margin:18px 0"><a href="${link}" style="background:#3c5a6e;color:#fff;text-decoration:none;padding:11px 18px;border-radius:8px;display:inline-block">Jetzt antworten</a></p></div>`;
    const client = new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: gmail, password: pass.replace(/\s+/g, '') } } });
    try {
      await client.send({ from: gmail, to, replyTo: email, subject: subj(`[Raetslio Support] ${TOPIC} - ${email}`), content: plain, html });
    } catch (e) {
      // Ticket bleibt gespeichert (steht in der Answer-Liste); nur die Benachrichtigung fehlt.
      console.error('inbound-mail: Benachrichtigung fehlgeschlagen:', (e as Error).message);
      return reply({ ok: true, notified: false });
    } finally {
      try { await client.close(); } catch (_e) { /* egal */ }
    }
    return reply({ ok: true, notified: true });
  } catch (e) {
    console.error('inbound-mail: unerwarteter Fehler:', (e as Error).message);
    return reply({ ok: false, error: 'crash' });
  }
});
