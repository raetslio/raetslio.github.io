// Supabase Edge Function: twofa  (E-Mail-Code und Bestätigung auf einem anderen Gerät als Zweitfaktor)
// Erzwingung: Der Server hält einen internen Authenticator-Faktor ("rs-server-2fa"), dessen Geheimnis nur er kennt.
// Erst NACH erfolgreicher Prüfung (E-Mail-Code) bestätigt der Server diesen Faktor für die Sitzung des Nutzers
// und hebt sie damit auf aal2. Supabase, die Datenbank (mfa_ok) und alle Funktionen verlangen aal2 -> nicht umgehbar.
// Aktionen (angemeldet, Authorization-Kopf):
//   state      -> welche Methoden sind aktiv, ggf. Altbestand (otp_required) übernehmen
//   mailsend   -> sendet einen 6-stelligen Code per E-Mail (nur für diese Sitzung gültig)
//   mailverify -> prüft den Code, liefert neue Tokens (aal2)
//   qrstate/qrset/qrcreate/qrstatus/qrcancel -> Anmeldung mit QR-Code (supabase/qr_login.sql)
//   qrlogin    -> OHNE Anmeldung: löst einen QR-Code ein (einmalig, 2 Minuten gültig)
//   set        -> E-Mail-Code ein-/ausschalten (aal2, falls schon ein Zweitfaktor aktiv ist; plus Passwort oder E-Mail-Code)
// Einrichten: supabase/twofa.sql ausführen, Funktion deployen. Optional: supabase secrets set TWOFA_KEY="langer zufälliger Text"
// (nachträglich ändern macht gespeicherte Geheimnisse unlesbar; sie werden dann beim nächsten Einrichten neu angelegt).
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const FNAME = 'rs-server-2fa';
const reply = (b: unknown) => new Response(JSON.stringify(b), { headers: { ...CORS, 'Content-Type': 'application/json' } });
const fail = (error: string, extra: Record<string, unknown> = {}) => reply({ ok: false, error, ...extra });
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rndInt = (max: number) => { const m = Math.floor(0x100000000 / max) * max; let x; do { x = crypto.getRandomValues(new Uint32Array(1))[0]; } while (x >= m); return x % max; };
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const claims = (jwt: string): Record<string, any> => { try { return JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch { return {}; } };
const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const mask = (e: string) => e.replace(/^(.).*(@.*)$/, (_m, a, b) => a + '***' + b);

// Gerät aus dem User-Agent (nur grob, wird anderen Geräten angezeigt)
function device(ua: string) {
  const b = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const o = /iPhone|iPad|iPod/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'unbekanntes System';
  return `${b} auf ${o}`;
}

// TOTP (RFC 6238, SHA-1, 6 Stellen, 30 s) für den internen Faktor
function b32(s: string) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = '';
  for (const ch of s.replace(/=+$/, '').toUpperCase()) { const i = A.indexOf(ch); if (i >= 0) bits += i.toString(2).padStart(5, '0'); }
  const out = new Uint8Array(Math.floor(bits.length / 8)); for (let i = 0; i < out.length; i++) out[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2); return out;
}
async function totp(secret: string) {
  const key = await crypto.subtle.importKey('raw', b32(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const ctr = new DataView(new ArrayBuffer(8)); ctr.setBigUint64(0, BigInt(Math.floor(Date.now() / 30000)));
  const s = new Uint8Array(await crypto.subtle.sign('HMAC', key, ctr.buffer)); const o = s[19] & 15;
  return String((((s[o] & 0x7f) << 24) | (s[o + 1] << 16) | (s[o + 2] << 8) | s[o + 3]) % 1000000).padStart(6, '0');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const url = Deno.env.get('SUPABASE_URL')!, key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? key;
    const admin = createClient(url, key, { auth: { persistSession: false } });
    const b = await req.json().catch(() => ({}));
    const action = String(b.action ?? '');
    const sha = async (t: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(t)));
    const redeem = action === 'qrlogin';   // einzige Aktion ohne Anmeldung: neues Gerät löst einen QR-Code ein
    let jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    let uid = '', email = '', sid = '', aal2 = false, cl: Record<string, any> = {}, u: any = null;
    if (!redeem) {
      u = (await admin.auth.getUser(jwt)).data;   // prüft Signatur UND dass die Sitzung noch existiert
      if (!u?.user) return fail('Bitte melde dich an.');
      uid = u.user.id; email = u.user.email ?? '';
      cl = claims(jwt); aal2 = cl.aal === 'aal2'; sid = String(cl.session_id ?? '');
      if (!/^[0-9a-f-]{36}$/.test(sid)) return fail('Sitzung nicht erkannt. Bitte neu anmelden.');
    }
    const H = { apikey: key, Authorization: `Bearer ${key}` };
    const pepper = Deno.env.get('TWOFA_KEY') ?? (Deno.env.get('MFA_PEPPER') ?? '') + key;

    // ---- Geheimnis des internen Faktors verschlüsselt ablegen ----
    const aes = async () => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode('twofa:' + pepper)), 'AES-GCM', false, ['encrypt', 'decrypt']);
    const seal = async (t: string) => { const iv = crypto.getRandomValues(new Uint8Array(12)); const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(), enc.encode(t))); return b64(new Uint8Array([...iv, ...c])); };
    const unseal = async (s: string) => { try { const a = unb64(s); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.slice(0, 12) }, await aes(), a.slice(12))); } catch { return ''; } };

    const getRow = async () => (await admin.from('rs_2fa').select('*').eq('user_id', uid).maybeSingle()).data as any;
    const adminUser = async () => { try { return await (await fetch(`${url}/auth/v1/admin/users/${uid}`, { headers: H })).json(); } catch { return {}; } };
    const delFactor = async (id: string) => { await fetch(`${url}/auth/v1/admin/users/${uid}/factors/${id}`, { method: 'DELETE', headers: H }); };
    const ownTotp = (fs: any[], srv: string | null) => (fs ?? []).filter((f) => f.factor_type === 'totp' && f.status === 'verified' && f.friendly_name !== FNAME && f.id !== srv);

    // ---- interner Faktor: sicherstellen, dass er existiert, und für DIESE Sitzung bestätigen (-> aal2). Gibt neue Tokens zurück. ----
    const verifySrv = async (fid: string, secret: string) => {
      const ah = { apikey: anon, Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' };
      const c = await (await fetch(`${url}/auth/v1/factors/${fid}/challenge`, { method: 'POST', headers: ah, body: '{}' })).json();
      if (!c?.id) throw new Error('challenge');
      const v = await fetch(`${url}/auth/v1/factors/${fid}/verify`, { method: 'POST', headers: ah, body: JSON.stringify({ challenge_id: c.id, code: await totp(secret) }) });
      const j = await v.json();
      if (!v.ok || !j.access_token) throw new Error('verify');
      return { access_token: j.access_token as string, refresh_token: j.refresh_token as string };
    };
    const passSession = async () => {
      const row = await getRow(); const ur = await adminUser(); const fs: any[] = ur.factors ?? [];
      const have = row?.srv_factor ? fs.find((f) => f.id === row.srv_factor && f.status === 'verified') : null;
      const secret = have && row?.srv_secret ? await unseal(row.srv_secret) : '';
      if (have && secret) return await verifySrv(row.srv_factor, secret);
      // fehlt oder unlesbar: neu anlegen (alte Reste des internen Faktors entfernen)
      for (const f of fs) if (f.friendly_name === FNAME || f.id === row?.srv_factor) await delFactor(f.id);
      await admin.from('mfa_enroll_ok').upsert({ user_id: uid, until_at: new Date(Date.now() + 2 * 6e4).toISOString() });
      const r = await fetch(`${url}/auth/v1/factors`, { method: 'POST', headers: { apikey: anon, Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ factor_type: 'totp', friendly_name: FNAME, issuer: 'Raetslio' }) });
      const j = await r.json();
      if (!r.ok || !j.id || !j.totp?.secret) throw new Error('enroll');
      const { error } = await admin.from('rs_2fa').upsert({ user_id: uid, srv_factor: j.id, srv_secret: await seal(j.totp.secret), updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) throw new Error('save');
      return await verifySrv(j.id, j.totp.secret);
    };
    const dropSrv = async () => {   // keine Methode mehr aktiv: internen Faktor entfernen
      const row = await getRow(); const ur = await adminUser();
      for (const f of (ur.factors ?? [])) if (f.friendly_name === FNAME || f.id === row?.srv_factor) await delFactor(f.id);
      await admin.from('rs_2fa').update({ srv_factor: null, srv_secret: null, updated_at: new Date().toISOString() }).eq('user_id', uid);
    };
    const reauth = async () => {   // Passwort ODER (nur Konten ohne Passwort) Code per E-Mail
      const hasPw = async () => { const { data, error } = await admin.rpc('mfa_has_password', { uid }); return !error && data === true; };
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
    const tokensOrFail = async () => { try { return reply({ ok: true, tokens: await passSession() }); } catch (_e) { return fail('Die Bestätigung ist fehlgeschlagen. Bitte versuche es erneut oder nutze eine andere Option.'); } };

    const qrEnabled = async () => !!((await admin.from('rs_qr_user').select('enabled').eq('user_id', uid).maybeSingle()).data as any)?.enabled;
    const twoFa = async () => {   // eigener Zweitfaktor aktiv? (Authenticator-App oder E-Mail-Code)
      const row = await getRow(); const ur = await adminUser();
      return { row, fs: (ur.factors ?? []) as any[], own: ownTotp(ur.factors ?? [], row?.srv_factor ?? null).length > 0, email_on: !!row?.email_on };
    };

    // ================= QR-Code: auf dem neuen Gerät einlösen (ohne Anmeldung, ohne 2FA-Abfrage) =================
    if (redeem) {
      const code = String(b.code ?? '');
      const gone = 'Dieser QR-Code ist abgelaufen oder wurde schon benutzt. Erzeuge auf dem anderen Gerät einen neuen.';
      if (!/^[0-9a-f]{64}$/.test(code)) return fail(gone);
      const { data: used } = await admin.from('rs_qr_codes').update({ status: 'used' }).eq('code_hash', await sha(code)).eq('status', 'pending').gt('expires_at', new Date().toISOString()).select('id, user_id');   // nur einmal einlösbar
      if (!used?.length) return fail(gone);
      uid = used[0].user_id;
      if (!(await qrEnabled())) return fail('Die Anmeldung mit QR-Code ist für dieses Konto ausgeschaltet.');
      const { data: us } = await admin.auth.admin.getUserById(uid);
      const usr = us?.user as any;
      if (!usr?.email || (usr.banned_until && new Date(usr.banned_until) > new Date())) return fail('Dieses Konto kann sich nicht anmelden.');
      const { data: link } = await admin.auth.admin.generateLink({ type: 'magiclink', email: usr.email });   // verschickt keine E-Mail
      const pub = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: v } = await pub.auth.verifyOtp({ type: 'magiclink', token_hash: link?.properties?.hashed_token ?? '' });
      if (!v?.session) return fail('Die Anmeldung ist fehlgeschlagen. Bitte versuche es mit einem neuen QR-Code.');
      jwt = v.session.access_token;
      await admin.from('rs_qr_codes').update({ session_id: claims(jwt).session_id ?? null }).eq('id', used[0].id);
      let tokens = { access_token: jwt, refresh_token: v.session.refresh_token };
      const t = await twoFa();
      if (t.own || t.email_on) {
        try {
          const have = t.fs.find((x) => x.id === t.row?.srv_factor && x.status === 'verified');
          const secret = have && t.row?.srv_secret ? await unseal(t.row.srv_secret) : '';
          if (!secret) throw new Error('factor');
          tokens = await verifySrv(t.row.srv_factor, secret);
        } catch (_e) {
          await admin.auth.admin.signOut(jwt, 'local');
          return fail('Die Anmeldung per QR-Code ist fehlgeschlagen. Bitte melde dich einmal normal an.');
        }
      }
      return reply({ ok: true, tokens });
    }

    // ================= QR-Code: Einstellungen (angemeldet) =================
    if (action === 'qrstate') {
      const t = await twoFa();
      return reply({ ok: true, on: await qrEnabled(), has2fa: t.own || t.email_on });
    }
    if (action === 'qrset') {
      const on = b.on === true, t = await twoFa(), has2fa = t.own || t.email_on;
      if (has2fa && !aal2) return fail('Bitte bestätige zuerst deinen Zweitfaktor (neu anmelden).');
      if (on) {   // Aktivieren nur direkt nach Passwort bzw. E-Mail-Code, nie aus einer per QR entstandenen Sitzung
        const fresh = (cl.amr ?? []).some((m: any) => (m.method === 'password' || m.method === 'otp') && Date.now() / 1000 - m.timestamp < 600);
        const { data: viaQr } = await admin.from('rs_qr_codes').select('id').eq('session_id', sid).limit(1);
        if (!fresh || viaQr?.length) return fail('Bitte melde dich kurz neu an und versuche es noch einmal.');
      }
      let tokens: unknown = null;
      if (on && has2fa) { try { tokens = await passSession(); } catch (_e) { return fail('Einrichten fehlgeschlagen. Bitte versuche es erneut.'); } }
      const { error } = await admin.from('rs_qr_user').upsert({ user_id: uid, enabled: on }, { onConflict: 'user_id' });
      if (error) return fail('Speichern fehlgeschlagen. Wurde supabase/qr_login.sql ausgeführt?');
      if (!on) {
        await admin.from('rs_qr_codes').update({ status: 'void' }).eq('user_id', uid).eq('status', 'pending');
        if (!t.email_on) await dropSrv();
      }
      return reply({ ok: true, on, tokens });
    }
    if (action === 'qrcreate') {
      if (!(await qrEnabled())) return fail('Die Anmeldung mit QR-Code ist nicht aktiviert.');
      const t = await twoFa(), has2fa = t.own || t.email_on;
      if (has2fa && !aal2) return fail('Bitte bestätige zuerst deinen Zweitfaktor (neu anmelden).');
      let tokens: unknown = null;
      if (has2fa) { try { tokens = await passSession(); } catch (_e) { return fail('Der QR-Code konnte nicht erzeugt werden.'); } }
      await admin.from('rs_qr_codes').update({ status: 'void' }).eq('user_id', uid).eq('status', 'pending');
      await admin.from('rs_qr_codes').delete().eq('user_id', uid).lt('expires_at', new Date(Date.now() - 30 * 864e5).toISOString());
      const code = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
      const { data: ins, error } = await admin.from('rs_qr_codes').insert({ user_id: uid, code_hash: await sha(code), expires_at: new Date(Date.now() + 2 * 6e4).toISOString() }).select('id').single();
      if (error || !ins) return fail('Speichern fehlgeschlagen. Wurde supabase/qr_login.sql ausgeführt?');
      return reply({ ok: true, id: ins.id, code, ttl: 120, tokens });
    }
    if (action === 'qrstatus' || action === 'qrcancel') {
      const id = String(b.id ?? '');
      if (action === 'qrcancel') await admin.from('rs_qr_codes').update({ status: 'void' }).eq('id', id).eq('user_id', uid).eq('status', 'pending');
      const { data: c } = await admin.from('rs_qr_codes').select('status, expires_at').eq('id', id).eq('user_id', uid).maybeSingle();
      return reply({ ok: true, status: !c ? 'void' : c.status === 'pending' && new Date(c.expires_at) < new Date() ? 'expired' : c.status });
    }

    // ================= state =================
    if (action === 'state') {
      let row = await getRow(); const ur = await adminUser(); const fs: any[] = ur.factors ?? [];
      // Altbestand: früher "E-Mail-Code bei Passwort-Anmeldung" (otp_required) -> jetzt Zweitfaktor "E-Mail"
      const md = (u.user.user_metadata ?? {}) as Record<string, unknown>;
      if (!row?.email_on && md.otp_required === true) {
        await admin.from('rs_2fa').upsert({ user_id: uid, email_on: true, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
        await admin.auth.admin.updateUserById(uid, { user_metadata: { ...md, otp_required: false } });
        row = await getRow();
      }
      const own = ownTotp(fs, row?.srv_factor ?? null).length > 0;
      const email_on = !!row?.email_on, needs = own || email_on;
      const srvOk = !!(row?.srv_factor && fs.some((f) => f.id === row.srv_factor && f.status === 'verified'));
      let tokens: unknown = null;
      if (!email_on && fs.some((f) => f.friendly_name === FNAME) && !(own && await qrEnabled())) await dropSrv();   // Rest ohne aktive Methode aufräumen
      else if (email_on && aal2 && !srvOk) { try { tokens = await passSession(); } catch (_e) { /* beim nächsten Mal */ } }   // fehlenden internen Faktor nachtragen
      return reply({ ok: true, totp: own, email: email_on, needs, passed: aal2, to: email ? mask(email) : '', tokens });
    }

    // ================= E-Mail-Code =================
    if (action === 'mailsend') {
      const row = await getRow(); if (!row?.email_on) return fail('Der Code per E-Mail ist für dieses Konto nicht aktiviert.');
      if (!email) return fail('Für dieses Konto ist keine E-Mail-Adresse hinterlegt.');
      const since = new Date(Date.now() - 60 * 6e4).toISOString();
      const { data: recent } = await admin.from('rs_2fa_chal').select('created_at').eq('user_id', uid).eq('kind', 'email').gte('created_at', since).order('created_at', { ascending: false });
      if ((recent ?? []).length >= 6) return fail('Zu viele Codes angefordert. Bitte warte eine Stunde oder nutze eine andere Option.');
      if (recent?.[0] && Date.now() - new Date(recent[0].created_at).getTime() < 45000) return fail('Bitte warte kurz, bevor du einen neuen Code anforderst.');
      await admin.from('rs_2fa_chal').update({ status: 'void' }).eq('user_id', uid).eq('kind', 'email').eq('status', 'pending');
      const code = String(rndInt(1000000)).padStart(6, '0'), salt = b64(crypto.getRandomValues(new Uint8Array(12)));
      const { data: ins, error } = await admin.from('rs_2fa_chal').insert({ user_id: uid, session_id: sid, kind: 'email', salt, code_hash: hex(await crypto.subtle.digest('SHA-256', enc.encode(`${code}:${salt}:${pepper}`))), expires_at: new Date(Date.now() + 10 * 6e4).toISOString() }).select('id').single();
      if (error || !ins) return fail('Speichern fehlgeschlagen. Wurde supabase/twofa.sql ausgeführt?');
      const ok = await mailCode(email, code, device(req.headers.get('user-agent') ?? ''));
      if (!ok) { await admin.from('rs_2fa_chal').update({ status: 'void' }).eq('id', ins.id); return fail('Die E-Mail konnte nicht gesendet werden. Bitte später erneut versuchen.'); }
      return reply({ ok: true, to: mask(email) });
    }
    if (action === 'mailverify') {
      const row = await getRow(); if (!row?.email_on) return fail('Der Code per E-Mail ist für dieses Konto nicht aktiviert.');
      const code = String(b.code ?? '').replace(/\s/g, '');
      const { data: c } = await admin.from('rs_2fa_chal').select('*').eq('user_id', uid).eq('kind', 'email').eq('session_id', sid).eq('status', 'pending').order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (!c || new Date(c.expires_at) < new Date()) return fail('Der Code ist abgelaufen. Bitte fordere einen neuen an.');
      if (c.fails >= 5) { await admin.from('rs_2fa_chal').update({ status: 'void' }).eq('id', c.id); return fail('Zu viele Fehlversuche. Bitte fordere einen neuen Code an.'); }
      const h = /^\d{6}$/.test(code) ? hex(await crypto.subtle.digest('SHA-256', enc.encode(`${code}:${c.salt}:${pepper}`))) : '';
      if (!h || !same(h, c.code_hash)) { await admin.from('rs_2fa_chal').update({ fails: c.fails + 1 }).eq('id', c.id); return fail('Der Code stimmt nicht.'); }
      const { data: used } = await admin.from('rs_2fa_chal').update({ status: 'used' }).eq('id', c.id).eq('status', 'pending').select('id');   // nur einmal einlösbar
      if (!used?.length) return fail('Der Code wurde schon benutzt.');
      return await tokensOrFail();
    }

    // ================= Einstellungen =================
    if (action === 'set') {
      const on = b.on === true;
      const row = await getRow(); const ur = await adminUser(); const fs: any[] = ur.factors ?? [];
      const own = ownTotp(fs, row?.srv_factor ?? null).length > 0;
      const email_on = !!row?.email_on;
      if ((own || email_on) && !aal2) return fail('Bitte bestätige zuerst deinen Zweitfaktor (neu anmelden).');
      if (!(await reauth())) return fail(b.emailcode ? 'Der E-Mail-Code ist falsch oder abgelaufen.' : 'Das Passwort ist falsch.');
      const { error } = await admin.from('rs_2fa').upsert({ user_id: uid, email_on: on, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      if (error) return fail('Speichern fehlgeschlagen. Wurde supabase/twofa.sql ausgeführt?');
      let tokens: unknown = null;
      if (on) { try { tokens = await passSession(); } catch (_e) { await admin.from('rs_2fa').update({ email_on }).eq('user_id', uid); return fail('Einrichten fehlgeschlagen. Ist in Supabase die Zwei-Faktor-Anmeldung (TOTP) aktiviert?'); } }
      else if (!(own && await qrEnabled())) await dropSrv();
      return reply({ ok: true, email: on, tokens });
    }
    return fail('Unbekannte Aktion.');
  } catch (_e) {
    return fail('Serverfehler. Bitte später erneut versuchen.');
  }

  async function mailCode(to: string, code: string, dev: string) {
    const gmail = Deno.env.get('GMAIL_USER') ?? '', pass = Deno.env.get('GMAIL_APP_PASSWORD') ?? '';
    if (!gmail || !pass || !to) return false;
    const html = `<!DOCTYPE html>
<html lang="de"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><meta name="color-scheme" content="light"><title>Dein Bestätigungscode</title></head>
<body style="margin:0;padding:0;background:#e9eef2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9eef2"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td align="center" style="padding:0 0 18px"><a href="https://raetslio.github.io/" target="_blank" style="text-decoration:none"><span style="font-family:Arial,Helvetica,sans-serif;font-size:38px;font-weight:bold;color:#3c5a6e;letter-spacing:-0.5px">Rätslio</span></a></td></tr>
<tr><td style="background:#ffffff;border-radius:18px;padding:34px 32px;border-top:5px solid #3c5a6e">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:22px;font-weight:bold;color:#2b3a44;padding:0 0 14px">Dein Bestätigungscode</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#44525c;padding:0 0 18px">Jemand meldet sich mit ${esc(dev)} bei deinem Rätslio-Konto an. Gib diesen Code ein, um die Anmeldung zu bestätigen:</td></tr>
<tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:36px;font-weight:bold;letter-spacing:8px;color:#2b3a44;padding:6px 0 20px">${code}</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#7a8892;padding:12px 0 0;border-top:1px solid #e3e9ee">Der Code gilt 10 Minuten. <b>Das warst nicht du?</b> Gib den Code niemandem weiter und ändere bitte dein Passwort.</td></tr>
</table></td></tr></table></td></tr></table></body></html>`;
    const text = `Dein Rätslio-Bestätigungscode: ${code}\n\nJemand meldet sich mit ${dev} bei deinem Konto an. Der Code gilt 10 Minuten.\nDas warst nicht du? Gib den Code niemandem weiter und ändere bitte dein Passwort.\nhttps://raetslio.github.io/`;
    const client = new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: gmail, password: pass } } });
    try { await client.send({ from: `Raetslio <${gmail}>`, to, subject: `Dein Rätslio-Code: ${code}`, content: text, html }); return true; }
    catch (_e) { return false; } finally { try { await client.close(); } catch (_e) { /* egal */ } }
  }
});
