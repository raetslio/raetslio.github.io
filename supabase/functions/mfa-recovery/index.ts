// Supabase Edge Function: mfa-recovery  (Wiederherstellungscodes für die Zwei-Faktor-Anmeldung)
// Angemeldet (Authorization-Kopf), Aktionen:
//   status  -> wie viele Codes sind noch übrig
//   create  -> 10 neue Einmalcodes erzeugen (alte werden ungültig); nur mit Sitzungsstufe aal2 (Zweitfaktor eben bestätigt)
//   clear   -> alle Codes löschen (beim Ausschalten); nur mit aal2
//   use     -> Code einlösen: gültig -> Zweitfaktor des Kontos wird entfernt, alle Codes verfallen (Sitzung kann aal1 sein)
// Gespeichert werden nur gesalzene SHA-256-Hashes (Tabelle mfa_recovery, supabase/mfa.sql). 10 Zeichen aus 32 = 50 Bit;
// nach 5 Fehlversuchen 15 Minuten Sperre.
// Einrichten: 1) supabase/mfa.sql im SQL-Editor ausführen   2) supabase functions deploy mfa-recovery
//             3) optional: supabase secrets set MFA_PEPPER="zufälliger langer Text"  (nachträglich ändern entwertet alle Codes)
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
    const row = async () => (await admin.from('mfa_recovery').select('*').eq('user_id', uid).maybeSingle()).data;

    if (action === 'status') return reply({ ok: true, remaining: ((await row())?.hashes ?? []).length });

    if (action === 'create' || action === 'clear') {
      if (jwtAal(jwt) !== 'aal2') return reply({ ok: false, error: 'Bitte bestätige zuerst den Zweitfaktor (neu anmelden).' });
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
      const H = { apikey: key, Authorization: `Bearer ${key}` };
      const ur = await (await fetch(`${url}/auth/v1/admin/users/${uid}`, { headers: H })).json();
      for (const f of (ur.factors ?? [])) await fetch(`${url}/auth/v1/admin/users/${uid}/factors/${f.id}`, { method: 'DELETE', headers: H });
      return reply({ ok: true });
    }
    return reply({ ok: false, error: 'Unbekannte Aktion.' });
  } catch (_e) {
    return reply({ ok: false, error: 'Serverfehler. Bitte später erneut versuchen.' });
  }
});
