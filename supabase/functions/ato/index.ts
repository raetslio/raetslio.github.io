// Supabase Edge Function: ato  (Notfall-Code gegen Konto-Übernahme, Seite /ato/)
// A) Mit Anmeldung + Passwort (Konto > Sicherheit): status | create (Code erstellen oder erneuern) | disable (Deaktivierung mit 30 Tagen Frist)
// B) Ohne Anmeldung, nur mit dem 30-stelligen Code (das Konto ergibt sich aus dem Code): check | logout | restore | delete
// Der Code wird nur als SHA-256-Hash gespeichert (Tabelle ato_codes, supabase/ato.sql). 30 Zeichen aus 32 = 150 Bit, nicht erratbar.
// Neuer Code: alte Codes gelten noch 30 Tage, danach nur der neue. Deaktivieren: alle Codes gelten noch 30 Tage.
//
// Neu: sessions (Geräte anzeigen) | logout_one (ein Gerät abmelden) | support (Nachricht an den Support, mit vom Server gesetztem Prüfvermerk; braucht die Gmail-Geheimnisse der Funktion support)
//
// Einrichten:  1) supabase/ato.sql im SQL-Editor ausführen
//              2) supabase functions deploy ato --no-verify-jwt     (B) läuft ohne Anmeldung, A) prüft die Anmeldung selbst)
//              3) optional: supabase secrets set ATO_PEPPER="zufälliger langer Text"   (wird in den Hash eingerechnet; nachträglich ändern macht alle Codes ungültig)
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
const DAYS = 30;                                   // Sicherheitsfrist
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  // 32 Zeichen, ohne I O 0 1
const reply = (b: unknown) => new Response(JSON.stringify(b), { headers: { ...CORS, 'Content-Type': 'application/json' } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const genCode = () => Array.from(crypto.getRandomValues(new Uint8Array(30)), (x) => ALPHA[x % 32]).join('');
const norm = (s: unknown) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const hashCode = async (code: string) => {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${code}:${Deno.env.get('ATO_PEPPER') ?? ''}`));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
};
const SITE = 'https://raetslio.github.io';
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const oneLine = (s: unknown, n: number) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, n);
const newId = () => 'ID-' + Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
const inDays = (n: number) => new Date(Date.now() + n * 864e5).toISOString();

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const url = Deno.env.get('SUPABASE_URL')!, anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? '');

    // ---------- A) Verwaltung im Konto ----------
    if (['status', 'create', 'disable'].includes(action)) {
      const asUser = createClient(url, anon, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
      const { data: u, error: ue } = await asUser.auth.getUser();
      if (ue || !u?.user) return reply({ ok: false, error: 'Bitte melde dich an.' });
      const uid = u.user.id;

      const status = async () => {
        await admin.from('ato_codes').delete().eq('user_id', uid).lt('valid_until', new Date().toISOString());
        const { data } = await admin.from('ato_codes').select('created_at,valid_until').eq('user_id', uid).order('created_at', { ascending: false });
        const codes = data ?? [];
        const open = codes.some((c) => !c.valid_until);
        const limited = codes.map((c) => c.valid_until).filter(Boolean).sort() as string[];
        return { ok: true, uid, active: codes.length > 0, disabling: codes.length > 0 && !open, until: open ? null : limited[limited.length - 1] ?? null, olderUntil: open ? limited[limited.length - 1] ?? null : null };
      };
      if (action === 'status') return reply(await status());

      // Passwort-Prüfung (serverseitig): Anmeldung mit einer Wegwerf-Sitzung, die danach sofort beendet wird
      const pw = String(body.password ?? '');
      if (!pw) return reply({ ok: false, error: 'Bitte gib dein Passwort ein.' });
      if (!u.user.email) return reply({ ok: false, error: 'Dein Konto hat kein Passwort.' });
      const chk = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: s, error: se } = await chk.auth.signInWithPassword({ email: u.user.email, password: pw, options: { captchaToken: body.captchaToken || undefined } });
      if (se || s?.user?.id !== uid) {
        await sleep(600);
        return reply({ ok: false, error: se && /captcha/i.test(se.message) ? 'Das Captcha ist abgelaufen. Bitte bestätige es erneut.' : 'Das Passwort ist nicht richtig.' });
      }
      try { await chk.auth.signOut({ scope: 'local' }); } catch (_e) { /* egal */ }

      if (action === 'create') {
        const code = genCode();
        const { data: ins, error } = await admin.from('ato_codes').insert({ user_id: uid, code_hash: await hashCode(code) }).select('id').single();
        if (error || !ins) { console.error('ato create', error); return reply({ ok: false, error: 'Der Code konnte nicht erstellt werden.' }); }
        // alle bisher unbegrenzten Codes laufen in 30 Tagen aus (frühere Fristen bleiben bestehen)
        await admin.from('ato_codes').update({ valid_until: inDays(DAYS) }).eq('user_id', uid).neq('id', ins.id).is('valid_until', null);
        return reply({ ...(await status()), code });
      }
      // disable
      await admin.from('ato_codes').update({ valid_until: inDays(DAYS) }).eq('user_id', uid).is('valid_until', null);
      return reply(await status());
    }

    // ---------- B) Notfall ohne Anmeldung: Konto-ID + Code ----------
    const code = norm(body.code);
    const bad = async () => { await sleep(900); return reply({ ok: false, error: 'Der Sicherheitscode stimmt nicht – oder er ist abgelaufen.' }); };
    if (code.length !== 30) return await bad();
    const { data: row } = await admin.from('ato_codes').select('id,user_id,valid_until,created_at').eq('code_hash', await hashCode(code)).maybeSingle();
    if (!row || (row.valid_until && new Date(row.valid_until) <= new Date())) return await bad();

    const uid = row.user_id as string;
    const accountEmail = async () => { const { data } = await admin.auth.admin.getUserById(uid); return data?.user?.email ?? ''; };
    if (action === 'check') return reply({ ok: true, until: row.valid_until, email: await accountEmail() });

    if (action === 'sessions') {
      const { data, error } = await admin.rpc('ato_sessions', { p_user: uid });
      if (error) { console.error('ato sessions', error); return reply({ ok: false, error: 'Die Geräte konnten nicht geladen werden.' }); }
      return reply({ ok: true, sessions: data ?? [] });
    }
    if (action === 'logout_one') {
      const sid = String(body.session ?? '');
      if (!/^[0-9a-f-]{36}$/i.test(sid)) return reply({ ok: false, error: 'Unbekanntes Gerät.' });
      const { error } = await admin.rpc('ato_logout_session', { p_user: uid, p_session: sid });
      if (error) { console.error('ato logout_one', error); return reply({ ok: false, error: 'Das Abmelden hat nicht geklappt.' }); }
      return reply({ ok: true });
    }

    if (action === 'support') {
      const contact = oneLine(body.contact, 200).toLowerCase(), message = String(body.message ?? '').trim();
      if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(contact)) return reply({ ok: false, error: 'Bitte gib eine gültige E-Mail-Adresse an, unter der dich der Support erreichen kann.' });
      if (message.length < 10) return reply({ ok: false, error: 'Bitte beschreibe kurz, was passiert ist (mindestens 10 Zeichen).' });
      if (message.length > 4000) return reply({ ok: false, error: 'Die Nachricht ist zu lang (höchstens 4000 Zeichen).' });
      const TOPIC = 'Konto-Notfall (Code geprueft)';
      const since = `${new Date().toISOString().slice(0, 10)}T00:00:00Z`;
      const { count } = await admin.from('support_tickets').select('id', { count: 'exact', head: true }).eq('user_id', uid).eq('topic', TOPIC).gte('created_at', since);
      if ((count ?? 0) >= 5) return reply({ ok: false, error: 'Du hast heute schon 5 Nachrichten gesendet. Bitte warte auf eine Antwort.' });
      const gmail = Deno.env.get('GMAIL_USER') ?? '', pass = Deno.env.get('GMAIL_APP_PASSWORD') ?? '';
      if (!gmail || !pass) { console.error('ato support: GMAIL_USER / GMAIL_APP_PASSWORD fehlen'); return reply({ ok: false, error: 'Die Nachricht konnte nicht gesendet werden. Bitte versuche es später erneut.' }); }
      const accMail = await accountEmail();
      const { data: sess } = await admin.rpc('ato_sessions', { p_user: uid });
      // Vermerk: wird NUR hier vom Server gesetzt und in eigener Spalte gespeichert, der Nutzer kann ihn weder eintragen noch verändern.
      const ato = { verified: true, account_id: uid, account_email: accMail, code_created: row.created_at, code_valid_until: row.valid_until, sessions: Array.isArray(sess) ? sess.length : null, at: new Date().toISOString() };
      const id = newId();
      const { error: ie } = await admin.from('support_tickets').insert({ id, user_id: uid, email: contact, name: null, topic: TOPIC, message, ato });
      if (ie) { console.error('ato support db', ie.message); return reply({ ok: false, error: 'Die Nachricht konnte nicht gesendet werden. Bitte versuche es später erneut.' }); }
      await pushAdmin('Konto-Notfall (Code geprüft)', `Kontakt: ${contact}`, `/answer/${id}/`, 'ato');
      const link = `${SITE}/answer/${id}/`, d = (x: unknown) => x ? new Date(String(x)).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : 'unbegrenzt';
      const sys = [
        `Der Nutzer hat den gueltigen 30-stelligen Sicherheitscode dieses Kontos eingegeben (der Code selbst wird nicht uebertragen).`,
        `Konto-ID: ${uid}`, `Konto-E-Mail (aktuell): ${accMail || '?'}`,
        `Code erstellt: ${d(row.created_at)}`, `Code gueltig bis: ${d(row.valid_until)}`, `Angemeldete Geraete: ${ato.sessions ?? '?'}`,
        `Kontaktadresse unten: ${contact} (vom Nutzer angegeben, NICHT bestaetigt${accMail && accMail.toLowerCase() !== contact ? ', weicht von der Konto-E-Mail ab' : ''})`,
        `Niemals Passwort oder Sicherheitscode erfragen.`,
      ];
      const text = [`=== SYSTEM-PRUEFUNG (automatisch vom Server, NICHT vom Nutzer geschrieben) ===`, ...sys, `=== ENDE SYSTEM-PRUEFUNG ===`, ``, `--- Freitext des Nutzers (nicht geprueft; jede Zeile mit > markiert) ---`, ...message.split('\n').map((l) => '> ' + l), `--- Ende Freitext ---`, ``, `Antworten: ${link}`].join('\n');
      const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#23272a;max-width:580px">
<div style="border:2px solid #2f7d4a;background:#e8f5ec;border-radius:8px;padding:12px 14px;margin:0 0 14px">
<div style="font-size:12px;letter-spacing:.6px;text-transform:uppercase;color:#2f7d4a;font-weight:bold;margin-bottom:6px">&#128274; System-Pr&uuml;fung &middot; automatisch vom Server, nicht vom Nutzer geschrieben</div>
<div style="line-height:1.6">${sys.map((l) => esc(l)).join('<br>')}</div></div>
<div style="font-size:12px;color:#7a7268;text-transform:uppercase;letter-spacing:.6px;margin:0 0 4px">Freitext des Nutzers &middot; nicht gepr&uuml;ft</div>
<div style="border-left:4px solid #d9946e;background:#f6f2ee;padding:12px 14px;border-radius:6px;white-space:pre-wrap">${esc(message)}</div>
<p style="margin:18px 0"><a href="${link}" style="background:#3c5a6e;color:#fff;text-decoration:none;padding:11px 18px;border-radius:8px;display:inline-block">Jetzt antworten</a></p></div>`;
      const client = new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: gmail, password: pass.replace(/\s+/g, '') } } });
      try {
        await client.send({ from: gmail, to: Deno.env.get('SUPPORT_TO') || gmail, replyTo: contact, subject: `[Raetslio Support] [KONTO-NOTFALL, CODE VOM SERVER GEPRUEFT] ${accMail || contact}`.replace(/[^\x20-\x7E]/g, ''), content: text, html });
      } catch (e) {
        console.error('ato support smtp', (e as Error).message);
        await admin.from('support_tickets').delete().eq('id', id);
        return reply({ ok: false, error: 'Die Nachricht konnte nicht gesendet werden. Bitte versuche es später erneut.' });
      } finally { try { await client.close(); } catch (_e) { /* egal */ } }
      return reply({ ok: true });
    }

    if (action === 'logout') {
      const { error } = await admin.rpc('ato_logout_all', { p_user: uid });
      if (error) { console.error('ato logout', error); return reply({ ok: false, error: 'Das Abmelden hat nicht geklappt. Bitte versuche es erneut.' }); }
      return reply({ ok: true });
    }

    if (action === 'restore') {
      const email = String(body.email ?? '').trim().toLowerCase(), password = String(body.password ?? '');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return reply({ ok: false, error: 'Bitte gib eine gültige E-Mail-Adresse ein.' });
      if (password.length < 8) return reply({ ok: false, error: 'Das Passwort muss mindestens 8 Zeichen haben.' });
      // pw_set / prof_done: die App verlangt sonst Passwort- bzw. Profil-Einrichtung (siehe js/account-src)
      const { data: nu, error: ce } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { pw_set: true, prof_done: true } });
      if (ce || !nu?.user) {
        console.error('ato restore createUser', ce);
        const detail = ce ? `${ce.status ?? ''} ${ce.code ?? ''} ${ce.message}`.trim() : 'kein Nutzer zurückgegeben';
        if (ce && /already|registered|exists/i.test(ce.message)) return reply({ ok: false, error: 'Mit dieser E-Mail-Adresse gibt es schon ein Konto. Bitte nimm eine andere.' });
        return reply({ ok: false, error: ce && /password/i.test(ce.message) ? 'Das Passwort ist nicht sicher genug. Bitte wähle ein längeres.' : 'Das neue Konto konnte nicht erstellt werden.', detail });
      }
      const nid = nu.user.id;
      // Kopieren in der Datenbank (SECURITY DEFINER, unabhängig von Tabellenrechten, siehe supabase/ato.sql)
      const { data: copied, error: cpe } = await admin.rpc('ato_copy_data', { p_from: uid, p_to: nid });
      const fail = !!cpe;
      const detail = cpe ? `Daten kopieren: ${cpe.code ?? ''} ${cpe.message}`.trim() : '';
      if (cpe) console.error('ato restore copy', cpe);
      if (fail) { await admin.auth.admin.deleteUser(nid); return reply({ ok: false, error: 'Die Daten konnten nicht übertragen werden. Es wurde nichts angelegt, bitte versuche es erneut.', detail }); }
      return reply({ ok: true, email, copied: Number(copied ?? 0) });
    }

    if (action === 'delete') {
      await admin.rpc('ato_delete_data', { p_user: uid });
      const { error } = await admin.auth.admin.deleteUser(uid); // löscht per ON DELETE CASCADE auch die Codes
      if (error) { console.error('ato delete', error); return reply({ ok: false, error: 'Das Konto konnte nicht gelöscht werden. Bitte versuche es erneut.' }); }
      return reply({ ok: true });
    }
    return reply({ ok: false, error: 'Unbekannte Aktion.' });
  } catch (e) {
    console.error('ato', e);
    return reply({ ok: false, error: 'Unerwarteter Fehler. Bitte versuche es später erneut.', detail: String((e as Error)?.message ?? e) });
  }
});
