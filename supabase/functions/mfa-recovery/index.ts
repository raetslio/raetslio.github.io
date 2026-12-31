// Supabase Edge Function: mfa-recovery  (Wiederherstellungscodes für die Zwei-Faktor-Anmeldung)
// Angemeldet (Authorization-Kopf), Aktionen:
//   status  -> wie viele Codes sind noch übrig
//   method  -> hat das Konto ein Passwort? (Funktion mfa_has_password aus supabase/mfa.sql)
//   mailsend-> sendet einen Code per E-Mail (für Konten ohne Passwort)
//   verify  -> prüft Passwort/E-Mail-Code, liefert 15 Min. gültigen "proof" (vor dem Aktivieren)
//   create  -> 10 neue Einmalcodes erzeugen (alte werden ungültig); nur mit aal2 UND Passwort ("password") oder E-Mail-Code ("emailcode") oder "proof"
//   clear   -> alle Codes löschen; nur mit aal2 und Passwort
//   disable -> Codes löschen und die Authenticator-App entfernen (Ausschalten); nur mit aal2 und Passwort. Der interne Faktor für den E-Mail-Code bleibt
//   use     -> Code einlösen: gültig -> Zweitfaktor des Kontos wird entfernt, alle Codes verfallen (Sitzung kann aal1 sein)
// Gespeichert werden nur gesalzene SHA-256-Hashes (Tabelle mfa_recovery, supabase/mfa.sql). 10 Zeichen aus 32 = 50 Bit;
// nach 5 Fehlversuchen 15 Minuten Sperre.
// Einrichten: 1) supabase/mfa.sql im SQL-Editor ausführen   2) supabase functions deploy mfa-recovery
//             3) optional: supabase secrets set MFA_PEPPER="zufälliger langer Text"  (nachträglich ändern entwertet alle Codes)
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const reply = (b: unknown) => new Response(JSON.stringify(b), { headers: { ...CORS, 'Content-Type': 'application/json' } });
const norm = (s: unknown) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const rnd = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => ALPHA[x % 32]).join('');
const hash = async (code: string, salt: string) => {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${code}:${salt}:${Deno.env.get('MFA_PEPPER') ?? ''}`));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
};
const jwtAal = (jwt: string) => {
  try { return JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).aal ?? ''; } catch { return ''; }
};

// Hinweis-Mail (gleiches Layout wie die Supabase-Mail "MFA-Methode entfernt"), wenn ein Wiederherstellungscode benutzt wurde.
// Nutzt dieselben Geheimnisse wie die Funktion "support": GMAIL_USER, GMAIL_APP_PASSWORD. Fehler werden still ignoriert.
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
async function mailRecoveryUsed(to: string) {
  const gmail = Deno.env.get('GMAIL_USER') ?? '', pass = Deno.env.get('GMAIL_APP_PASSWORD') ?? '';
  if (!gmail || !pass || !to) return;
  const html = `<!DOCTYPE html>
<html lang="de"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><meta name="color-scheme" content="light"><title>Zwei-Faktor-Authentifizierung deaktiviert</title></head>
<body style="margin:0;padding:0;background:#e9eef2">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">Die Zwei-Faktor-Authentifizierung wurde mit einem Wiederherstellungscode deaktiviert.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9eef2"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td align="center" style="padding:0 0 18px"><a href="https://raetslio.github.io/" target="_blank" style="text-decoration:none"><span style="font-family:Arial,Helvetica,sans-serif;font-size:38px;font-weight:bold;color:#3c5a6e;vertical-align:middle;letter-spacing:-0.5px">Rätslio</span><img src="https://raetslio.github.io/icons/rl-512.png" width="40" height="40" alt="?" style="display:inline-block;border:0;border-radius:10px;vertical-align:middle;margin-left:5px"></a></td></tr>
<tr><td style="background:#ffffff;border-radius:18px;padding:34px 32px;border-top:5px solid #3c5a6e">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:22px;font-weight:bold;color:#2b3a44;padding:0 0 14px">Zwei-Faktor-Authentifizierung deaktiviert</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#44525c;padding:0 0 22px">Hallo, für dein Konto <b>${esc(to)}</b> wurde die Zwei-Faktor-Authentifizierung deaktiviert, weil ein <b>Wiederherstellungscode</b> verwendet wurde. Alle übrigen Wiederherstellungscodes sind damit ungültig.</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#7a8892;padding:12px 0 0;border-top:1px solid #e3e9ee"><b>Das warst nicht du?</b> Ändere bitte sofort dein Passwort.</td></tr>
</table></td></tr>
<tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#8a97a0;padding:18px 10px 0"><a href="https://raetslio.github.io/" style="color:#8a97a0;text-decoration:none">Rätslio?</a></td></tr>
</table></td></tr></table></body></html>`;
  const text = `Zwei-Faktor-Authentifizierung deaktiviert\n\nFür dein Konto ${to} wurde die Zwei-Faktor-Authentifizierung deaktiviert, weil ein Wiederherstellungscode verwendet wurde. Alle übrigen Wiederherstellungscodes sind damit ungültig.\n\nDas warst nicht du? Ändere bitte sofort dein Passwort.\nhttps://raetslio.github.io/`;
  const client = new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: gmail, password: pass } } });
  try { await client.send({ from: `Raetslio <${gmail}>`, to, subject: 'Zwei-Faktor-Authentifizierung deaktiviert', content: text, html }); } catch (_e) { /* egal */ } finally { try { await client.close(); } catch (_e) { /* egal */ } }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const url = Deno.env.get('SUPABASE_URL')!, key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(url, key, { auth: { persistSession: false } });
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: u } = await admin.auth.getUser(jwt);
    if (!u?.user) return reply({ ok: false, error: 'Bitte melde dich an.' });
    const uid = u.user.id;
    const b = await req.json().catch(() => ({}));
    const action = String(b.action ?? '');
    const H = { apikey: key, Authorization: `Bearer ${key}` };
    // Berechtigung serverseitig prüfen: Passwort, ODER Code per E-Mail (für Konten ohne Passwort), ODER kurzlebiger Nachweis ("proof") aus "verify".
    const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? key;
    const hmac = async (m: string) => {
      const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key + (Deno.env.get('MFA_PEPPER') ?? '')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(m))), (x) => x.toString(16).padStart(2, '0')).join('');
    };
    // Hat das Konto ein Passwort, ist der E-Mail-Code als Ersatz NICHT erlaubt (nur Passwort).
    const hasPw = async () => { const { data, error } = await admin.rpc('mfa_has_password', { uid }); return !error && data === true; };
    const authOk = async () => {
      const email = u.user.email;
      if (b.proof) {
        const [exp, sig] = String(b.proof).split('.');
        return Number(exp) > Date.now() && sig === await hmac(`${uid}:${exp}`);
      }
      if (!email) return false;
      if (b.emailcode) {
        if (await hasPw()) return false;
        const r = await fetch(`${url}/auth/v1/verify`, { method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'email', email, token: String(b.emailcode).replace(/\s/g, '') }) });
        return r.ok;
      }
      const pw = String(b.password ?? ''); if (!pw) return false;
      const r = await fetch(`${url}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: pw, gotrue_meta_security: { captcha_token: String(b.captchaToken ?? '') } }) });
      return r.ok;
    };
    // Interner Server-Faktor der Methode "E-Mail-Code" (Funktion twofa) darf hier nicht mit entfernt werden.
    const tfRow = async () => (await admin.from('rs_2fa').select('*').eq('user_id', uid).maybeSingle()).data as any;
    const isSrv = (f: any, t: any) => f.friendly_name === 'rs-server-2fa' || (t?.srv_factor && f.id === t.srv_factor);
    const row = async () => (await admin.from('mfa_recovery').select('*').eq('user_id', uid).maybeSingle()).data;

    if (action === 'status') return reply({ ok: true, remaining: ((await row())?.hashes ?? []).length });

    if (action === 'method') { // hat das Konto ein Passwort? (null = unbekannt, z. B. mfa.sql noch nicht neu ausgeführt)
      const { data, error } = await admin.rpc('mfa_has_password', { uid });
      return reply({ ok: true, password: error ? null : !!data });
    }
    if (action === 'mailsend') {
      if (await hasPw()) return reply({ ok: false, error: 'Dieses Konto hat ein Passwort. Bitte bestätige mit dem Passwort.' });
      if (!u.user.email) return reply({ ok: false, error: 'Für dieses Konto ist keine E-Mail-Adresse hinterlegt.' });
      const r = await fetch(`${url}/auth/v1/otp`, { method: 'POST', headers: { apikey: anon, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: u.user.email, create_user: false, gotrue_meta_security: { captcha_token: String(b.captchaToken ?? '') } }) });
      return r.ok ? reply({ ok: true }) : reply({ ok: false, error: 'Die E-Mail konnte nicht gesendet werden. Bitte später erneut versuchen.' });
    }
    if (action === 'verify') {
      if (!(await authOk())) return reply({ ok: false, error: b.emailcode ? 'Der E-Mail-Code ist falsch oder abgelaufen.' : 'Das Passwort ist falsch.' });
      const exp = Date.now() + 15 * 6e4;
      const { error } = await admin.from('mfa_enroll_ok').upsert({ user_id: uid, until_at: new Date(exp).toISOString() });
      if (error) return reply({ ok: false, error: 'Speichern fehlgeschlagen. Wurde supabase/mfa.sql (neueste Fassung) ausgeführt?' });
      return reply({ ok: true, proof: `${exp}.${await hmac(`${uid}:${exp}`)}` });
    }

    if (action === 'create' || action === 'clear' || action === 'disable') {
      if (jwtAal(jwt) !== 'aal2') return reply({ ok: false, error: 'Bitte bestätige zuerst den Zweitfaktor (neu anmelden).' });
      if (!(await authOk())) return reply({ ok: false, error: b.emailcode ? 'Der E-Mail-Code ist falsch oder abgelaufen.' : 'Das Passwort ist falsch.' });
      if (action === 'disable') {
        const tf = await tfRow();
        await admin.from('mfa_recovery').delete().eq('user_id', uid);
        const ur = await (await fetch(`${url}/auth/v1/admin/users/${uid}`, { headers: H })).json();
        for (const f of (ur.factors ?? [])) {
          if (isSrv(f, tf)) continue;
          // Mit der Sitzung des Nutzers (aal2) entfernen: nur so verschickt Supabase die Sicherheits-Mail "MFA-Methode entfernt".
          const rr = await fetch(`${url}/auth/v1/factors/${f.id}`, { method: 'DELETE', headers: { apikey: anon, Authorization: `Bearer ${jwt}` } });
          if (!rr.ok) await fetch(`${url}/auth/v1/admin/users/${uid}/factors/${f.id}`, { method: 'DELETE', headers: H });
        }
        return reply({ ok: true });
      }
      if (action === 'clear') { await admin.from('mfa_recovery').delete().eq('user_id', uid); return reply({ ok: true }); }
      const salt = rnd(16), codes = Array.from({ length: 10 }, () => rnd(10));
      const hashes = await Promise.all(codes.map((c) => hash(c, salt)));
      const { error } = await admin.from('mfa_recovery').upsert({ user_id: uid, salt, hashes, fails: 0, locked_until: null, created_at: new Date().toISOString() });
      if (error) return reply({ ok: false, error: 'Speichern fehlgeschlagen. Wurde supabase/mfa.sql ausgeführt?' });
      return reply({ ok: true, codes: codes.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`) });
    }

    if (action === 'use') {
      const r = await row();
      if (!r) return reply({ ok: false, error: 'Für dieses Konto gibt es keine Wiederherstellungscodes.' });
      if (r.locked_until && new Date(r.locked_until) > new Date()) return reply({ ok: false, error: 'Zu viele Fehlversuche. Bitte warte 15 Minuten.' });
      const code = norm(b.code);
      const h = code.length === 10 ? await hash(code, r.salt) : '';
      if (!h || !(r.hashes as string[]).includes(h)) {
        const fails = (r.fails ?? 0) + 1;
        await admin.from('mfa_recovery').update({ fails: fails >= 5 ? 0 : fails, locked_until: fails >= 5 ? new Date(Date.now() + 15 * 6e4).toISOString() : null }).eq('user_id', uid);
        return reply({ ok: false, error: 'Der Code ist ungültig oder schon benutzt.' });
      }
      // Gültig: erst Code verbrauchen (alle Codes verfallen), dann Zweitfaktor entfernen
      await admin.from('mfa_recovery').delete().eq('user_id', uid);
      const tf = await tfRow();
      const keepSrv = !!tf && !!tf.email_on;
      const ur = await (await fetch(`${url}/auth/v1/admin/users/${uid}`, { headers: H })).json();
      for (const f of (ur.factors ?? [])) { if (keepSrv && isSrv(f, tf)) continue; await fetch(`${url}/auth/v1/admin/users/${uid}/factors/${f.id}`, { method: 'DELETE', headers: H }); }
      await mailRecoveryUsed(u.user.email ?? '');
      return reply({ ok: true });
    }
    return reply({ ok: false, error: 'Unbekannte Aktion.' });
  } catch (_e) {
    return reply({ ok: false, error: 'Serverfehler. Bitte später erneut versuchen.' });
  }
});
