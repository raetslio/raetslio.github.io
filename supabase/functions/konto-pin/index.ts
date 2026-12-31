// PIN für den Kontowechsel. Das Gerät speichert die gesperrte Anmeldung nur verschlüsselt;
// den Schlüssel gibt es erst nach richtiger PIN (höchstens 5 Fehlversuche).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const b64 = (a: Uint8Array) => btoa(String.fromCharCode(...a));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rnd = (n: number) => crypto.getRandomValues(new Uint8Array(n));
async function hashPin(pin: string, salt: Uint8Array) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return b64(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, k, 256)));
}
const okPin = (p: unknown): p is string => typeof p === 'string' && /^\d{6}$/.test(p);
// Zeitpunkt der letzten echten Anmeldung oder Bestätigung (Sekunden).
function loginTime(token: string): number {
  try {
    const p = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return Math.max(0, ...(p.amr || []).filter((a: { method?: string }) => a.method !== 'token_refresh').map((a: { timestamp?: number }) => a.timestamp || 0));
  } catch { return 0; }
}
// Gerade frisch angemeldet oder bestätigt (höchstens 10 Minuten her)?
const fresh = (token: string) => Date.now() / 1000 - loginTime(token) < 600;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const body = await req.json();

    // Entsperren geht ohne Anmeldung: nur mit der zufälligen Sperr-Nummer des Geräts und der PIN.
    if (body.action === 'unlock') {
      if (!okPin(body.pin) || typeof body.id !== 'string') return out({ error: 'Falsche Eingabe.' });
      const { data: lock } = await db.from('konto_pin_lock').select('user_id, secret').eq('id', body.id).maybeSingle();
      if (!lock) return out({ error: 'Gesperrt. Bitte melde dich neu an.', gone: true });
      const { data } = await db.rpc('konto_pin_try', { uid: lock.user_id });
      const row = data && data[0];
      if (!row) return out({ error: 'Zu viele Fehlversuche. Bitte melde dich neu an.', gone: true });
      if (await hashPin(body.pin, unb64(row.salt)) !== row.hash) {
        const left = 5 - row.fails;
        // Zeitpunkt der Sperre merken: erst eine Anmeldung danach setzt den Zähler zurück.
        if (left <= 0) await db.from('konto_pin').update({ updated_at: new Date().toISOString() }).eq('user_id', lock.user_id);
        return out(left > 0 ? { error: `Falsche PIN. Noch ${left} Versuche.` } : { error: 'Zu viele Fehlversuche. Bitte melde dich neu an.', gone: true });
      }
      await db.from('konto_pin').update({ fails: 0 }).eq('user_id', lock.user_id);
      await db.from('konto_pin_lock').delete().eq('id', body.id);
      return out({ secret: lock.secret });
    }

    const token = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
    const { data: auth } = await db.auth.getUser(token);
    if (!auth?.user) return out({ error: 'Bitte melde dich neu an.' }, 401);
    const uid = auth.user.id;
    const { data: row, error: dbError } = await db.from('konto_pin').select('salt, hash, fails, updated_at').eq('user_id', uid).maybeSingle();
    if (dbError) return out({ error: 'Datenbank nicht eingerichtet: ' + dbError.message });

    if (body.action === 'status') return out({ has: !!row });
    if (body.action === 'set') {
      if (!okPin(body.pin)) return out({ error: 'Die PIN muss aus genau 6 Zahlen bestehen.' });
      if (row && !fresh(token)) {
        if (!okPin(body.old)) return out({ error: 'Bitte gib die alte PIN ein.' });
        const { data } = await db.rpc('konto_pin_try', { uid });
        if (!data?.[0] || await hashPin(body.old, unb64(data[0].salt)) !== data[0].hash) return out({ error: 'Die alte PIN stimmt nicht.' });
      }
      const salt = rnd(16);
      const { error } = await db.from('konto_pin').upsert({ user_id: uid, salt: b64(salt), hash: await hashPin(body.pin, salt), fails: 0, updated_at: new Date().toISOString() });
      return out(error ? { error: 'Speichern fehlgeschlagen: ' + error.message } : { ok: true });
    }
    if (body.action === 'lock') {
      if (!row) return out({ error: 'Keine PIN festgelegt.' });
      if (row.fails >= 5 && loginTime(token) * 1000 > Date.parse(row.updated_at)) await db.from('konto_pin').update({ fails: 0 }).eq('user_id', uid);
      const secret = b64(rnd(32));
      const { data, error } = await db.from('konto_pin_lock').insert({ user_id: uid, secret }).select('id').single();
      return out(error ? { error: 'Sperren fehlgeschlagen.' } : { id: data.id, secret });
    }
    return out({ error: 'Unbekannte Aktion.' }, 400);
  } catch {
    return out({ error: 'Gerade nicht verfügbar.' }, 500);
  }
});
