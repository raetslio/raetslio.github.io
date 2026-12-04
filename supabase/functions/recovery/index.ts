// Supabase Edge Function: recovery  (Seite /recovery/ID-xxxx, öffentlich, nur mit der ID aus der Lösch-Mail)
// Aktionen:  info (Sicherung ansehen) | delete (Sicherung endgültig löschen) | request (neues Konto aus der Sicherung beim Support anfordern)
// Die Sicherung selbst (Tabelle account_backups, supabase/recovery.sql) wird beim Löschen eines Kontos von der Funktion support-admin angelegt und nach 100 Tagen entfernt.
// Das gewünschte Passwort wird nur verschlüsselt (AES-GCM) gespeichert und beim Entscheiden des Admins gelöscht.
// Deploy:  supabase functions deploy recovery --no-verify-jwt
// Optional: supabase secrets set RECOVERY_KEY="langer zufälliger Text"  (Schlüssel für das Passwort; Standard: abgeleitet vom Service-Key. Muss in support-admin derselbe sein!)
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
const reply = (b: unknown) => new Response(JSON.stringify(b), { headers: { ...CORS, 'Content-Type': 'application/json' } });
const ID_RE = /^ID-[A-Za-z0-9]{12,40}$/;
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
async function aesKey() {
  const raw = new TextEncoder().encode(`${Deno.env.get('RECOVERY_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''}:recovery`);
  return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', raw), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function encrypt(text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(), new TextEncoder().encode(text)));
  return `${b64(iv)}.${b64(ct)}`;
}
const maskMail = (m: string) => { const [a, d] = String(m ?? '').split('@'); return d ? `${a.slice(0, 2)}${'*'.repeat(Math.max(1, a.length - 2))}@${d}` : ''; };
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? ''), id = String(body.id ?? '').trim();
    // abgelaufene Sicherungen aufräumen (nebenbei bei jedem Aufruf)
    try { await admin.from('account_backups').delete().lt('expires_at', new Date().toISOString()); } catch (_e) { /* Tabelle fehlt noch */ }
    if (!ID_RE.test(id)) return reply({ ok: false, error: 'Dieser Link ist ungültig.' });
    const { data: bk, error: be } = await admin.from('account_backups').select('id,email,name,created_at,expires_at,request').eq('id', id).maybeSingle();
    if (be) { console.error('recovery', be.message); return reply({ ok: false, error: 'Die Sicherung konnte nicht geladen werden. Bitte versuche es später erneut.' }); }
    if (!bk) return reply({ ok: false, gone: true, error: 'Diese Sicherung gibt es nicht mehr. Sie wurde gelöscht oder ist nach 100 Tagen abgelaufen.' });

    if (action === 'info') {
      return reply({ ok: true, email: maskMail(bk.email), created_at: bk.created_at, expires_at: bk.expires_at, pending: bk.request ? { email: bk.request.email, at: bk.request.at } : null });
    }

    if (action === 'delete') {
      const { error } = await admin.from('account_backups').delete().eq('id', id);
      if (error) { console.error('recovery delete', error.message); return reply({ ok: false, error: 'Die Sicherung konnte nicht gelöscht werden. Bitte versuche es erneut.' }); }
      try { await admin.from('admin_log').insert({ admin_email: null, action: 'Sicherung vom Nutzer gelöscht', target_id: null, target_email: bk.email ?? null, details: id }); } catch (_e) { /* egal */ }
      return reply({ ok: true });
    }

    if (action === 'request') {
      const email = String(body.email ?? '').trim().toLowerCase(), password = String(body.password ?? ''), message = String(body.message ?? '').trim().slice(0, 2000);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return reply({ ok: false, error: 'Bitte gib eine gültige E-Mail-Adresse ein.' });
      if (password.length < 8 || password.length > 200) return reply({ ok: false, error: 'Das Passwort muss mindestens 8 Zeichen haben.' });
      const { data: taken } = await admin.rpc('recovery_email_taken', { p_email: email });
      if (taken) return reply({ ok: false, error: 'Mit dieser E-Mail-Adresse gibt es schon ein Konto. Bitte nimm eine andere.' });
      const request = { email, pw_enc: await encrypt(password), message, at: new Date().toISOString() };
      const { error } = await admin.from('account_backups').update({ request }).eq('id', id);
      if (error) { console.error('recovery request', error.message); return reply({ ok: false, error: 'Die Anfrage konnte nicht gespeichert werden. Bitte versuche es später erneut.' }); }
      try { await admin.from('admin_log').insert({ admin_email: null, action: 'Wiederherstellung angefordert', target_id: null, target_email: bk.email ?? null, details: `${id} · neue Adresse ${email}`, content: message || null }); } catch (_e) { /* egal */ }
      await pushAdmin('Wiederherstellung angefragt', `${bk.email ?? '?'} → ${email}`, '/answer/#sicherungen', 'recovery');
      // Mail an den Support (ohne Passwort)
      const gmail = Deno.env.get('GMAIL_USER') ?? '', pass = Deno.env.get('GMAIL_APP_PASSWORD') ?? '';
      if (gmail && pass) {
        const link = `${SITE}/answer/#sicherungen`;
        const text = [`Ein Nutzer moechte sein geloeschtes Konto aus der Sicherung wiederherstellen.`, `Altes Konto: ${bk.email ?? '?'}`, `Neue Adresse: ${email}`, `Sicherung: ${id}`, `Nachricht:`, message || '(keine)', ``, `Entscheiden: ${link}`].join('\n');
        const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#23272a;max-width:580px"><p><b>Wiederherstellung angefragt</b></p><p>Altes Konto: ${esc(String(bk.email ?? '?'))}<br>Neue Adresse: ${esc(email)}<br>Sicherung: ${esc(id)}</p>${message ? `<div style="border-left:4px solid #d9946e;background:#f6f2ee;padding:10px 14px;white-space:pre-wrap">${esc(message)}</div>` : ''}<p><a href="${link}" style="background:#3c5a6e;color:#fff;text-decoration:none;padding:11px 18px;border-radius:8px;display:inline-block">Im Admin-Bereich entscheiden</a></p></div>`;
        const client = new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: gmail, password: pass.replace(/\s+/g, '') } } });
        try { await client.send({ from: gmail, to: Deno.env.get('SUPPORT_TO') || gmail, subject: '[Raetslio Support] Konto-Wiederherstellung angefragt', content: text, html }); }
        catch (e) { console.error('recovery smtp', (e as Error).message); }
        finally { try { await client.close(); } catch (_e) { /* egal */ } }
      }
      return reply({ ok: true });
    }
    return reply({ ok: false, error: 'Unbekannte Aktion.' });
  } catch (e) {
    console.error('recovery', e);
    return reply({ ok: false, error: 'Unerwarteter Fehler. Bitte versuche es später erneut.' });
  }
});
