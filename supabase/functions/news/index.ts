// Supabase Edge Function: news
// Verschickt die Neuigkeiten der Woche (Datei Neuigkeiten/neu-JJJJ-MM-TT-JJJJ-MM-TT.html, Anfangs- und Enddatum der Woche; Aufbau: <h1> Titel, <h2> Zwischenüberschrift, <p> Absatz) an alle nicht gesperrten Konten, die die Neuigkeiten nicht abbestellt haben (news_optout, getrennt von advent_optout). Aktion unsub: Abmelde-Link.
// Aufruf nur vom Workflow news-mail.yml mit dem Geheimnis ADVENT_SECRET (gleiches wie bei "advent").
// Deploy:  supabase functions deploy news --no-verify-jwt   (im Dashboard: "Enforce JWT verification" ausschalten)
// Benötigte Geheimnisse (existieren schon): ADVENT_SECRET, GMAIL_USER, GMAIL_APP_PASSWORD, ADMIN_EMAILS
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-advent-secret' };
const SITE = 'https://raetslio.github.io';
const reply = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unb64u = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
const b64u = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function unsubSig(email: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(Deno.env.get('ADVENT_SECRET') ?? ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`news-unsub-${email}`)));
  return Array.from(sig).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
}
async function unsubLink(email: string) { return `${SITE}/news-stop-${b64u(email)}.${await unsubSig(email)}/`; }

function deDate(d: string) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d); return m ? `${m[3]}.${m[2]}.${m[1]}` : d; }
type Block = { t: 'h' | 'p'; x: string };
function mailHtml(name: string, title: string, blocks: Block[], date: string, unsub: string) {
  const F = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif", slate = '#3c5a6e', ink = '#23272a', muted = '#5c6468', gold = '#b0883b';
  const lis = blocks.map((k) => k.t === 'h'
    ? `<div style="font-size:18px;line-height:24px;font-weight:700;color:${slate};padding:14px 0 4px">${esc(k.x)}</div>`
    : `<div style="font-size:16px;line-height:25px;color:${ink};padding-bottom:12px">${esc(k.x).replace(/\n/g, '<br>')}</div>`).join('');
  return `<!doctype html><html lang="de"><body style="margin:0;background:#f3f5f4;font-family:${F}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:520px"><tr><td align="center" style="padding:0 0 18px"><table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto"><tr><td style="font-size:36px;line-height:1;font-weight:800;color:${slate};padding-right:10px;letter-spacing:-1px;font-family:${F}">Rätslio</td><td><img src="${SITE}/icons/rl-180.png" width="44" height="44" alt="?" style="display:block;border-radius:12px"></td></tr></table></td></tr><tr><td>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border-radius:18px;overflow:hidden"><tr><td style="height:10px;background:${slate};font-size:0">&nbsp;</td></tr>
<tr><td style="padding:26px 26px 8px"><div style="font-size:13px;color:${muted}">${esc(date)}</div><div style="font-size:24px;font-weight:800;color:${slate};padding:4px 0 14px">${esc(title)}</div>
<div style="font-size:16px;color:${ink};padding-bottom:12px">${name ? `Hallo ${esc(name)},` : 'Hallo,'} das war diese Woche bei Rätslio neu:</div>
${lis}</td></tr>
<tr><td align="center" style="padding:6px 26px 26px"><a href="${SITE}/start/" style="display:inline-block;background:${slate};color:#fff;text-decoration:none;font-weight:700;padding:13px 26px;border-radius:12px">Zu Rätslio</a></td></tr>
<tr><td style="padding:16px 26px;background:#f3f5f4;font-size:12px;color:${muted};line-height:18px">Du bekommst diese Mail, weil du ein Konto bei Rätslio? hast. <a href="${unsub}" style="color:${muted}">Keine Mails mehr erhalten</a></td></tr></table></td></tr></table></td></tr></table></body></html>`;
}
function mailText(name: string, title: string, blocks: Block[], date: string, unsub: string) {
  return `${name ? `Hallo ${name},` : 'Hallo,'}\n\n${title} (${date})\n\n${blocks.map((k) => (k.t === 'h' ? '\n' + k.x.toUpperCase() + '\n' : k.x + '\n')).join('\n')}\n\n${SITE}/start/\n\nKeine Mails mehr erhalten: ${unsub}\n`;
}

async function allUsers(admin: any) {
  const out: { email: string; name: string; id: string; off: boolean }[] = [];
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const us = data?.users ?? [];
    for (const x of us) {
      if (!x.email) continue;
      if (x.banned_until && new Date(x.banned_until).getTime() > Date.now()) continue; // gesperrte Nutzer: keine Mail
      const md = x.user_metadata ?? {};
      out.push({ email: x.email.toLowerCase(), name: String(md.display_name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40), id: x.id, off: md.news_optout === true });
    }
    if (us.length < 200) break;
  }
  return out.sort((a, b) => a.email.localeCompare(b.email));
}


Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const b = await req.json().catch(() => ({}));
    const secret = Deno.env.get('ADVENT_SECRET') ?? '';
    if (!secret) return reply({ ok: false, error: 'Nicht eingerichtet.' }, 500);
    if (b.action === 'unsub') { // Abmelde-Link aus der Mail (Seite /advent/abmelden/?k=news): setzt news_optout im Konto
      const tk = String(b.t ?? ''), i = tk.lastIndexOf('.');
      let email = '';
      try { email = unb64u(tk.slice(0, i)).toLowerCase(); } catch (_e) { return reply({ ok: false, error: 'invalid' }); }
      if (i < 1 || tk.slice(i + 1) !== (await unsubSig(email))) return reply({ ok: false, error: 'invalid' });
      const adm = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
      for (let page = 1; page <= 50; page++) {
        const { data, error: le } = await adm.auth.admin.listUsers({ page, perPage: 200 });
        if (le) return reply({ ok: false, error: 'Fehler.' }, 500);
        const us = data?.users ?? [];
        const u = us.find((x: any) => (x.email ?? '').toLowerCase() === email);
        if (u) {
          const { error: ue } = await adm.auth.admin.updateUserById(u.id, { user_metadata: { ...(u.user_metadata ?? {}), news_optout: b.undo !== true } });
          if (ue) return reply({ ok: false, error: 'Fehler.' }, 500);
          return reply({ ok: true, off: b.undo !== true });
        }
        if (us.length < 200) break;
      }
      return reply({ ok: false, error: 'invalid' });
    }
    if (b.action !== 'send') return reply({ ok: false, error: 'Unbekannte Aktion.' }, 400);
    if (req.headers.get('x-advent-secret') !== secret) return reply({ ok: false, error: 'Kein Zugriff.' }, 403);
    let blocks: Block[] = (Array.isArray(b.blocks) ? b.blocks : []).map((k: any) => ({ t: k?.t === 'h' ? 'h' : 'p', x: String(k?.x ?? '').trim().slice(0, 3000) } as Block)).filter((k: Block) => k.x).slice(0, 80);
    if (!blocks.length && Array.isArray(b.items)) blocks = b.items.map((x: unknown) => ({ t: 'p', x: String(x).slice(0, 500) } as Block));   // alte Tages-Dateien (Liste)
    if (!blocks.some((k) => k.t === 'p')) return reply({ ok: false, error: 'Keine Absätze.' }, 400);
    const title = String(b.title ?? 'Neues bei Rätslio').slice(0, 120);
    const date = b.from && b.to ? `${deDate(String(b.from))} bis ${deDate(String(b.to))}` : deDate(String(b.date ?? ''));
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
    let list: { email: string; name: string; id?: string; off?: boolean }[];
    if (b.only) {
      const em = String(b.only).toLowerCase();
      const acc = (await allUsers(admin)).find((u) => u.email === em);
      list = [{ email: em, name: '', id: acc?.id }];
    } else {
      list = (await allUsers(admin)).filter((u) => !u.off);
      for (const a of (Deno.env.get('ADMIN_EMAILS') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)) if (!list.some((u) => u.email === a)) list.push({ email: a, name: '' });
    }
    const offset = Number(b.offset ?? 0), limit = Math.min(Number(b.limit ?? 40), 80);
    const part = list.slice(offset, offset + limit);
    const ids = part.map((u) => u.id).filter(Boolean) as string[];
    if (ids.length) {
      const { data: prof } = await admin.from('user_data').select('user_id,v').eq('k', 'profile').in('user_id', ids);
      const nm = new Map<string, string>((prof ?? []).map((r: any) => [r.user_id, String(r?.v?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)]));
      for (const u of part) if (u.id && !u.name) u.name = nm.get(u.id) ?? '';
    }
    const gmail = Deno.env.get('GMAIL_USER') ?? '';
    const client = new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: gmail, password: (Deno.env.get('GMAIL_APP_PASSWORD') ?? '').replace(/\s+/g, '') } } });
    const subject = `Neues bei Raetslio (${date})`;
    let sent = 0, failed = 0;
    try {
      for (const u of part) {
        try {
          const ul = await unsubLink(u.email);
          await client.send({ from: `Raetslio <${gmail}>`, to: u.email, subject, content: mailText(u.name, title, blocks, date, ul), html: mailHtml(u.name, title, blocks, date, ul), headers: { 'List-Unsubscribe': `<${ul}>` } });
          sent++;
        } catch (e) { failed++; console.error('news mail', u.email, (e as Error).message); }
      }
    } finally { try { await client.close(); } catch (_e) { /* */ } }
    return reply({ ok: true, sent, failed, total: list.length, done: offset + limit >= list.length, next: offset + limit });
  } catch (e) {
    console.error('news', (e as Error).message);
    return reply({ ok: false, error: 'Unerwarteter Fehler.' }, 500);
  }
});
