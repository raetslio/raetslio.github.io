// Supabase Edge Function: push  (Push-Benachrichtigungen an die Admin-App auf dem Home-Bildschirm)
// Nur mit Geheimnis (x-advent-secret = ADVENT_SECRET). Aktionen: key, subscribe, unsubscribe, test, notify.
//   - Die Admin-Seite spricht mit support-admin (prüft Admin), das reicht push_* hierher weiter.
//   - Andere Funktionen (support, ato, recovery, inbound-mail, status) rufen "notify" auf.
// Deploy:  supabase functions deploy push --no-verify-jwt     (SQL vorher: supabase/push.sql)
// Die VAPID-Schlüssel erzeugt die Funktion beim ersten Aufruf selbst und speichert sie in der Tabelle push_config. Keine Geheimnisse nötig.
// Web-Push (RFC 8030/8291/8292) ist hier selbst mit WebCrypto gebaut (keine Fremdbibliothek).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-advent-secret' };
const reply = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const SUBJECT = Deno.env.get('PUSH_SUBJECT') || 'mailto:Mail.raetslio@icloud.com';
// Nur echte Push-Dienste (Apple, Google, Mozilla, Microsoft) als Ziel erlaubt
const HOST_OK = /(^|\.)(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|mozaws\.net|notify\.windows\.com)$/;

const enc = (s: string) => new TextEncoder().encode(s);
const b64u = (u: Uint8Array) => { let s = ''; u.forEach((c) => (s += String.fromCharCode(c))); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (s: string) => { const t = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4); return Uint8Array.from(atob(t), (c) => c.charCodeAt(0)); };
const concat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; a.forEach((x) => { o.set(x, p); p += x.length; }); return o; };

// ---------- VAPID-Schlüssel ----------
let cached: { pub: string; priv: CryptoKey } | null = null;
async function keys() {
  if (cached) return cached;
  const read = async () => (await db.from('push_config').select('pub,jwk').eq('id', 1).maybeSingle()).data;
  let row = await read();
  if (!row?.jwk) {
    const kp = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey), pub = b64u(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)));
    await db.from('push_config').upsert({ id: 1, pub, jwk }, { onConflict: 'id', ignoreDuplicates: true });
    row = await read();   // falls gleichzeitig ein anderer Aufruf schneller war: dessen Schlüssel gilt
  }
  if (!row?.jwk) throw new Error('Schlüssel konnten nicht gespeichert werden (Tabelle push_config vorhanden? push.sql ausgeführt?)');
  cached = { pub: row.pub, priv: await crypto.subtle.importKey('jwk', row.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']) };
  return cached;
}
async function vapid(endpoint: string) {
  const k = await keys(), now = Math.floor(Date.now() / 1000);
  const head = b64u(enc(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))), claims = b64u(enc(JSON.stringify({ aud: new URL(endpoint).origin, exp: now + 12 * 3600, sub: SUBJECT })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k.priv, enc(`${head}.${claims}`)));
  return `vapid t=${head}.${claims}.${b64u(sig)}, k=${k.pub}`;
}

// ---------- Verschlüsselung (aes128gcm, RFC 8291) ----------
async function hkdf(ikm: Uint8Array, salt: Uint8Array, info: Uint8Array, len: number) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}
async function encrypt(p256dh: string, authKey: string, text: string) {
  const ua = unb64u(p256dh), auth = unb64u(authKey);
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const eph = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey } as any, eph.privateKey, 256));
  const ikm = await hkdf(secret, auth, concat(enc('WebPush: info\0'), ua, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(ikm, salt, enc('Content-Encoding: aes128gcm\0'), 16), nonce = await hkdf(ikm, salt, enc('Content-Encoding: nonce\0'), 12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']), concat(enc(text), new Uint8Array([2]))));
  return concat(salt, new Uint8Array([0, 0, 0x10, 0]), new Uint8Array([asPub.length]), asPub, ct);   // Record-Größe 4096
}

// ---------- Senden ----------
async function sendOne(s: any, payload: string) {
  try {
    const r = await fetch(s.endpoint, {
      method: 'POST', signal: AbortSignal.timeout(8000),
      headers: { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high', Authorization: await vapid(s.endpoint) },
      body: await encrypt(s.p256dh, s.auth, payload),
    });
    if (r.status === 404 || r.status === 410) { await db.from('push_subs').delete().eq('endpoint', s.endpoint); return { ok: false, gone: true, err: `HTTP ${r.status} (Gerät abgemeldet, entfernt)` }; }
    if (r.status >= 200 && r.status < 300) return { ok: true, err: '' };
    return { ok: false, err: `HTTP ${r.status} ${(await r.text().catch(() => '')).slice(0, 120)}` };
  } catch (e) { return { ok: false, err: (e as Error).message }; }
}
async function notify(subs: any[], title: string, body: string, url: string, tag?: string, badge?: boolean) {
  const payload = JSON.stringify({ title: title.slice(0, 120), body: body.slice(0, 160), url: url.startsWith('/') || url.startsWith('https://raetslio.github.io/') ? url : '/answer/', tag: tag || undefined, badge: badge ? 1 : undefined });
  const res = await Promise.all(subs.map((s) => sendOne(s, payload)));
  return { sent: res.filter((r) => r.ok).length, failed: res.filter((r) => !r.ok && !(r as any).gone).length, removed: res.filter((r) => (r as any).gone).length, errors: res.filter((r) => !r.ok).map((r) => r.err) };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const secret = Deno.env.get('ADVENT_SECRET') ?? '', rsec = Deno.env.get('REMINDER_SECRET') ?? '';
    const b = await req.json().catch(() => ({})); const a = String(b.action ?? '');
    // "tick" (Erinnerungen, von pg_cron) gilt nur mit eigenem Geheimnis REMINDER_SECRET; alle anderen Aktionen nur mit ADVENT_SECRET
    const okTick = a === 'tick' && !!rsec && req.headers.get('x-reminder-secret') === rsec;
    const okAdv = a !== 'tick' && !!secret && req.headers.get('x-advent-secret') === secret;
    if (!okTick && !okAdv && !(a === 'user_test' && !!secret && req.headers.get('x-advent-secret') === secret)) return reply({ ok: false, error: 'Kein Zugriff.' }, 403);
    if (a === 'key') return reply({ ok: true, key: (await keys()).pub });
    if (a === 'subscribe') {
      const endpoint = String(b.endpoint ?? ''), p256dh = String(b.p256dh ?? ''), auth = String(b.auth ?? '');
      let host = ''; try { const u = new URL(endpoint); if (u.protocol === 'https:') host = u.hostname; } catch (_e) { /* ungültig */ }
      if (!host || !HOST_OK.test(host) || endpoint.length > 1000) return reply({ ok: false, error: 'Ungültiger Push-Dienst.' });
      let okKey = false; try { const k = unb64u(p256dh), x = unb64u(auth); okKey = k.length === 65 && k[0] === 4 && x.length >= 16 && x.length <= 32; } catch (_e) { /* ungültig */ }
      if (!okKey) return reply({ ok: false, error: 'Ungültige Schlüssel.' });
      const { error } = await db.from('push_subs').upsert({ endpoint, p256dh, auth, admin_email: String(b.by ?? '').slice(0, 200) || null, ua: String(b.ua ?? '').slice(0, 200) || null, created_at: new Date().toISOString() });
      return error ? reply({ ok: false, error: 'Speichern fehlgeschlagen (push.sql ausgeführt?).' }) : reply({ ok: true });
    }
    if (a === 'unsubscribe') { await db.from('push_subs').delete().eq('endpoint', String(b.endpoint ?? '')); return reply({ ok: true }); }
    if (a === 'test') {
      const { data } = await db.from('push_subs').select('*').eq('admin_email', String(b.by ?? ''));
      if (!(data ?? []).length) return reply({ ok: false, error: 'Auf diesem Konto ist noch kein Gerät angemeldet.' });
      return reply({ ok: true, ...(await notify(data!, 'Test', 'Benachrichtigungen funktionieren.', '/answer/', 'test')) });
    }
    if (a === 'user_test' || a === 'tick') {
      // Erinnerungen für Nutzer (user_test: ein Nutzer, tick: alle fälligen, wird jede Minute von pg_cron aufgerufen)
      const DEF = 'Zeit für ein Rätsel';
      const send = async (uid: string, msg: string) => { const { data } = await db.from('push_subs').select('*').eq('user_id', uid).like('endpoint', 'https://web.push.apple.com/%'); return (data ?? []).length ? await notify(data!, msg || DEF, '', '/', 'erinnerung', true) : { sent: 0, failed: 0, removed: 0, errors: ['Kein Gerät angemeldet.'] }; };
      if (a === 'user_test') return reply({ ok: true, ...(await send(String(b.user_id ?? ''), String(b.message ?? ''))) });
      const { data: rows } = await db.from('reminders').select('*').eq('enabled', true);
      let sent = 0; const now = new Date();
      for (const r of rows ?? []) {
        let p: Record<string, string> = {};
        try { new Intl.DateTimeFormat('en-GB', { timeZone: r.tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).forEach((x) => (p[x.type] = x.value)); } catch (_e) { continue; }
        const cur = (+p.hour) * 60 + (+p.minute);
        for (const t of (r.times ?? []) as string[]) {
          const m = /^(\d{2}):(\d{2})$/.exec(t); if (!m) continue;
          const diff = cur - ((+m[1]) * 60 + (+m[2])), key = `${p.year}-${p.month}-${p.day} ${t}`;
          if (diff >= 0 && diff < 3 && r.last_key !== key) {
            // atomar reservieren: bei gleichzeitigen Aufrufen sendet nur einer
            const { data: got } = await db.from('reminders').update({ last_key: key }).eq('user_id', r.user_id).or(`last_key.is.null,last_key.neq."${key}"`).select('user_id');
            if (!got?.length) break;
            const x = await send(r.user_id, r.message); sent += x.sent; break;
          }
        }
      }
      return reply({ ok: true, sent });
    }
    if (a === 'notify') {
      const title = String(b.title ?? '').trim(); if (!title) return reply({ ok: false, error: 'Titel fehlt.' });
      const { data } = await db.from('push_subs').select('*');
      if (!(data ?? []).length) return reply({ ok: true, sent: 0, failed: 0, removed: 0, errors: [] });
      return reply({ ok: true, ...(await notify(data!, title, String(b.body ?? ''), String(b.url ?? '/answer/'), b.tag ? String(b.tag) : undefined)) });
    }
    return reply({ ok: false, error: 'Unbekannte Aktion.' }, 400);
  } catch (e) { return reply({ ok: false, error: 'Fehler: ' + (e as Error).message }, 500); }
});
