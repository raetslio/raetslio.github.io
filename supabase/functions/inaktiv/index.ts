// Supabase Edge Function: inaktiv
// Konten, die 30 Tage nicht benutzt wurden, bekommen eine Mail mit dem Knopf "Nicht löschen". Kommt dann 30 Tage lang keine Antwort und keine Anmeldung/Nutzung,
// wird das Konto mit Sicherung (Tabelle account_backups, supabase/recovery.sql, 100 Tage) gelöscht; die Mail dazu hat den Knopf "Konto wiederherstellen".
// Aktionen:  run (nur Workflow inaktiv-mail.yml, Header x-advent-secret; optional dry:true = nur zählen) | keep (Link aus der Warn-Mail) | restore (Link aus der Lösch-Mail)
// Deploy:  supabase functions deploy inaktiv --no-verify-jwt   (im Dashboard: "Enforce JWT verification" ausschalten)
// Geheimnisse (existieren schon): ADVENT_SECRET, GMAIL_USER, GMAIL_APP_PASSWORD, ADMIN_EMAILS
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-advent-secret' };
const SITE = 'https://raetslio.github.io';
const DAYS = 30, DAY = 86400000, MAX_MAILS = 120;
const reply = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unb64u = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
const b64u = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const ID_RE = /^ID-[A-Za-z0-9]{12,40}$/;
const newBackupId = () => 'ID-' + Array.from(crypto.getRandomValues(new Uint8Array(20)), (x) => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
async function sig(email: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(Deno.env.get('ADVENT_SECRET') ?? ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`inactive-keep-${email}`)));
  return Array.from(s).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
}

function mailHtml(name: string, title: string, paras: string[], btn: string, url: string, foot: string) {
  const F = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif", slate = '#3c5a6e', ink = '#23272a', muted = '#5c6468';
  const ps = paras.map((p) => `<div style="font-size:16px;line-height:25px;color:${ink};padding-bottom:12px">${esc(p).replace(/\n/g, '<br>')}</div>`).join('');
  return `<!doctype html><html lang="de"><body style="margin:0;background:#f3f5f4;font-family:${F}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:520px"><tr><td align="center" style="padding:0 0 18px"><table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto"><tr><td style="font-size:36px;line-height:1;font-weight:800;color:${slate};padding-right:10px;letter-spacing:-1px;font-family:${F}">Rätslio</td><td><img src="${SITE}/icons/rl-180.png" width="44" height="44" alt="?" style="display:block;border-radius:12px"></td></tr></table></td></tr><tr><td>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border-radius:18px;overflow:hidden"><tr><td style="height:10px;background:${slate};font-size:0">&nbsp;</td></tr>
<tr><td style="padding:26px 26px 8px"><div style="font-size:24px;font-weight:800;color:${slate};padding:4px 0 14px">${esc(title)}</div>
<div style="font-size:16px;color:${ink};padding-bottom:12px">${name ? `Hallo ${esc(name)},` : 'Hallo,'}</div>${ps}</td></tr>
<tr><td align="center" style="padding:6px 26px 26px"><a href="${url}" style="display:inline-block;background:${slate};color:#fff;text-decoration:none;font-weight:700;padding:13px 26px;border-radius:12px">${esc(btn)}</a></td></tr>
<tr><td style="padding:16px 26px;background:#f3f5f4;font-size:12px;color:${muted};line-height:18px">${esc(foot)}</td></tr></table></td></tr></table></td></tr></table></body></html>`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const b = await req.json().catch(() => ({}));
    const secret = Deno.env.get('ADVENT_SECRET') ?? '';
    if (!secret) return reply({ ok: false, error: 'Nicht eingerichtet.' }, 500);
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
    const gmail = Deno.env.get('GMAIL_USER') ?? '';
    const send = async (client: SMTPClient, to: string, subject: string, text: string, html: string) => { await client.send({ from: `Raetslio <${gmail}>`, to, subject, content: text, html }); };
    const mkClient = () => new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: gmail, password: (Deno.env.get('GMAIL_APP_PASSWORD') ?? '').replace(/\s+/g, '') } } });

    // ---- Knopf "Nicht löschen" ----
    if (b.action === 'keep') {
      const tk = String(b.t ?? ''), i = tk.lastIndexOf('.');
      let email = ''; try { email = unb64u(tk.slice(0, i)).toLowerCase(); } catch (_e) { return reply({ ok: false, error: 'invalid' }); }
      if (i < 1 || tk.slice(i + 1) !== (await sig(email))) return reply({ ok: false, error: 'invalid' });
      for (let page = 1; page <= 50; page++) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
        if (error) return reply({ ok: false, error: 'Fehler.' }, 500);
        const us = data?.users ?? [];
        const u = us.find((x: any) => (x.email ?? '').toLowerCase() === email);
        if (u) {
          const { error: ue } = await admin.auth.admin.updateUserById(u.id, { user_metadata: { ...(u.user_metadata ?? {}), inactive_warned_at: null, inactive_keep_at: new Date().toISOString() } });
          return ue ? reply({ ok: false, error: 'Fehler.' }, 500) : reply({ ok: true });
        }
        if (us.length < 200) break;
      }
      return reply({ ok: true, gone: true }); // Konto schon gelöscht: Seite zeigt Hinweis
    }

    // ---- Knopf "Konto wiederherstellen" ----
    if (b.action === 'restore') {
      const id = String(b.id ?? '').trim();
      if (!ID_RE.test(id)) return reply({ ok: false, error: 'Dieser Link ist ungültig.' });
      const { data: bk } = await admin.from('account_backups').select('*').eq('id', id).maybeSingle();
      if (!bk || bk.by_who !== 'inactive') return reply({ ok: false, error: 'Diese Sicherung gibt es nicht mehr. Sie ist nach 100 Tagen abgelaufen oder wurde schon wiederhergestellt.' });
      const email = String(bk.email ?? '').toLowerCase();
      const { data: taken } = await admin.rpc('recovery_email_taken', { p_email: email });
      if (taken) return reply({ ok: false, taken: true, error: 'Mit dieser E-Mail-Adresse gibt es schon wieder ein Konto. Melde dich dort an oder schreibe dem Support.' });
      const md = { ...(bk.user_metadata ?? {}), inactive_warned_at: null, inactive_keep_at: new Date().toISOString() };
      const { data: nu, error: ce } = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: md });
      if (ce || !nu?.user) { console.error('inaktiv restore create', ce); return reply({ ok: false, error: 'Das Konto konnte nicht wiederhergestellt werden. Bitte versuche es später erneut.' }); }
      const { error: cpe } = await admin.rpc('recovery_restore', { p_to: nu.user.id, p_rows: bk.data ?? [] });
      if (cpe) { console.error('inaktiv restore copy', cpe.message); await admin.auth.admin.deleteUser(nu.user.id); return reply({ ok: false, error: 'Die Daten konnten nicht übertragen werden. Es wurde nichts angelegt.' }); }
      await admin.from('account_backups').delete().eq('id', id);
      const { data: gl } = await admin.auth.admin.generateLink({ type: 'recovery', email, options: { redirectTo: `${SITE}/login/` } });
      try { await admin.from('admin_log').insert({ admin_email: null, action: 'Inaktives Konto wiederhergestellt', target_id: nu.user.id, target_email: email, details: id }); } catch (_e) { /* egal */ }
      return reply({ ok: true, link: gl?.properties?.action_link ?? null });
    }

    // ---- täglicher Lauf ----
    if (b.action !== 'run') return reply({ ok: false, error: 'Unbekannte Aktion.' }, 400);
    if (req.headers.get('x-advent-secret') !== secret) return reply({ ok: false, error: 'Kein Zugriff.' }, 403);
    const dry = b.dry === true, now = Date.now();
    const admins = (Deno.env.get('ADMIN_EMAILS') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const users: any[] = [];
    for (let page = 1; page <= 50; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
      if (error) throw error;
      users.push(...(data?.users ?? []));
      if ((data?.users ?? []).length < 200) break;
    }
    const client = dry ? null : mkClient();
    let warned = 0, deleted = 0, cleared = 0, failed = 0, mails = 0;
    try {
      for (const u of users) {
        if (!u.email || admins.includes(u.email.toLowerCase())) continue;
        if (u.banned_until && new Date(u.banned_until).getTime() > now) continue;
        const md = u.user_metadata ?? {};
        let act = Math.max(Date.parse(u.created_at) || 0, Date.parse(u.last_sign_in_at) || 0, Date.parse(md.inactive_keep_at) || 0);
        const wAt = md.inactive_warned_at ? Date.parse(md.inactive_warned_at) : 0;
        if (!wAt && now - act < DAYS * DAY) continue; // aktiv
        const { data: ud } = await admin.from('user_data').select('updated_at').eq('user_id', u.id).order('updated_at', { ascending: false }).limit(1);
        act = Math.max(act, Date.parse(ud?.[0]?.updated_at ?? '') || 0);
        const email = u.email.toLowerCase(), name = String(md.display_name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
        try {
          if (wAt && act > wAt) { // wieder benutzt: Warnung zurücknehmen
            if (!dry) await admin.auth.admin.updateUserById(u.id, { user_metadata: { ...md, inactive_warned_at: null } });
            cleared++; continue;
          }
          if (!wAt) {
            if (now - act < DAYS * DAY) continue;
            if (mails >= MAX_MAILS) continue;
            warned++;
            if (dry) continue;
            const url = `${SITE}/inaktiv-bleiben-${b64u(email)}.${await sig(email)}/`;
            const paras = [`Du hast dein Rätslio-Konto seit mehr als ${DAYS} Tagen nicht benutzt. Nutzt du es noch?`, `Wenn ja, tippe auf den Knopf. Dann bleibt alles, wie es ist, und du musst nichts weiter tun. Auch wenn du dich einfach wieder bei Rätslio anmeldest, bleibt dein Konto erhalten.`, `Wenn du nicht antwortest und dich nicht anmeldest, löschen wir dein Konto in ${DAYS} Tagen. Vorher machen wir eine Sicherung, die wir 100 Tage lang aufbewahren. Mit dem Knopf in der Lösch-Mail kannst du dein Konto dann mit allen Rätselständen wiederherstellen.`];
            await send(client!, email, 'Nutzt du Raetslio noch?', `${paras.join('\n\n')}\n\nNicht löschen: ${url}\n`, mailHtml(name, 'Nutzt du dein Konto noch?', paras, 'Nicht löschen', url, 'Du bekommst diese Mail, weil du ein Konto bei Rätslio? hast, das lange nicht benutzt wurde.'));
            mails++;
            await admin.auth.admin.updateUserById(u.id, { user_metadata: { ...md, inactive_warned_at: new Date().toISOString() } });
          } else if (now - wAt >= DAYS * DAY) { // 30 Tage ohne Antwort: sichern, löschen, Mail
            if (mails >= MAX_MAILS) continue;
            deleted++;
            if (dry) continue;
            const { data: rows, error: se } = await admin.rpc('recovery_snapshot', { p_user: u.id });
            if (se) { throw new Error('snapshot ' + se.message); }
            const id = newBackupId();
            const { error: ie } = await admin.from('account_backups').insert({ id, user_id: u.id, email, name: name || null, user_metadata: md, data: rows ?? [], by_who: 'inactive' });
            if (ie) throw new Error('backup ' + ie.message);
            const { error: de } = await admin.auth.admin.deleteUser(u.id);
            if (de) { await admin.from('account_backups').delete().eq('id', id); throw new Error('delete ' + de.message); }
            try { await admin.from('admin_log').insert({ admin_email: null, action: 'Inaktives Konto gelöscht', target_id: u.id, target_email: email, details: `${id} · Sicherung 100 Tage` }); } catch (_e) { /* egal */ }
            const url = `${SITE}/inaktiv-zurueck-${id}/`;
            const paras = [`Du hast auf unsere Frage nicht geantwortet und dein Rätslio-Konto lange nicht benutzt. Deshalb haben wir es gelöscht.`, `Das war vielleicht ein Irrtum? Kein Problem: Wir haben alles gesichert, 100 Tage lang. Tippe auf den Knopf, um dein Konto mit all deinen Rätselständen wiederherzustellen. Du legst danach ein neues Passwort fest.`];
            await send(client!, email, 'Dein Raetslio-Konto wurde geloescht', `${paras.join('\n\n')}\n\nKonto wiederherstellen: ${url}\n`, mailHtml(name, 'Dein Konto wurde gelöscht', paras, 'Konto wiederherstellen', url, 'Du bekommst diese Mail, weil dein Rätslio-Konto wegen langer Nichtbenutzung gelöscht wurde. Nach 100 Tagen wird die Sicherung endgültig entfernt.'));
            mails++;
          }
        } catch (e) { failed++; console.error('inaktiv', email, (e as Error).message); }
      }
    } finally { try { await client?.close(); } catch (_e) { /* */ } }
    return reply({ ok: true, dry, warned, deleted, cleared, failed });
  } catch (e) {
    console.error('inaktiv', (e as Error).message);
    return reply({ ok: false, error: 'Unerwarteter Fehler.' }, 500);
  }
});
