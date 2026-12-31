// Supabase Edge Function: user-push  (Mitteilungen für angemeldete Nutzer ein-/ausschalten)
// Deploy:  supabase functions deploy user-push     (mit JWT-Prüfung, SQL vorher: supabase/user_push.sql)
// Aktionen: key, subscribe, unsubscribe. Der Schlüssel kommt von der Funktion "push".
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const reply = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
const HOST_OK = /(^|\.)(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|mozaws\.net|notify\.windows\.com)$/;
const unb64u = (s: string) => { const t = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4); return Uint8Array.from(atob(t), (c) => c.charCodeAt(0)); };
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: u, error: ue } = await asUser.auth.getUser();
    if (ue || !u?.user) return reply({ ok: false, error: 'Bitte melde dich an.' }, 401);
    // Zweiter Faktor (Authenticator, E-Mail-Code): Sitzung ohne aal2 reicht nicht (aktive Methoden haben immer einen verifizierten Faktor)
    { let aal = ''; try { aal = JSON.parse(atob((req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).aal ?? ''; } catch (_e) { /* unlesbar */ }
      if (aal !== 'aal2' && ((u.user as any).factors ?? []).some((f: any) => f.status === 'verified')) return reply({ ok: false, error: 'Bitte schließe zuerst die Zwei-Faktor-Anmeldung ab.' }, 401); }
    const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
    const b = await req.json().catch(() => ({})); const a = String(b.action ?? '');
    if (a === 'key') {
      const r = await fetch(`${url}/functions/v1/push`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-advent-secret': Deno.env.get('ADVENT_SECRET') ?? '', Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}` }, body: JSON.stringify({ action: 'key' }) });
      return reply(await r.json().catch(() => ({ ok: false })));
    }
    if (a === 'subscribe') {
      const endpoint = String(b.endpoint ?? ''), p256dh = String(b.p256dh ?? ''), auth = String(b.auth ?? '');
      let host = ''; try { const x = new URL(endpoint); if (x.protocol === 'https:') host = x.hostname; } catch (_e) { /* ungültig */ }
      if (!host || !HOST_OK.test(host) || endpoint.length > 1000) return reply({ ok: false, error: 'Ungültiger Push-Dienst.' });
      let okKey = false; try { const k = unb64u(p256dh), x = unb64u(auth); okKey = k.length === 65 && k[0] === 4 && x.length >= 16 && x.length <= 32; } catch (_e) { /* ungültig */ }
      if (!okKey) return reply({ ok: false, error: 'Ungültige Schlüssel.' });
      const { error } = await db.from('push_subs').upsert({ endpoint, p256dh, auth, user_id: u.user.id, admin_email: null, ua: String(b.ua ?? '').slice(0, 200) || null, created_at: new Date().toISOString() }, { onConflict: 'endpoint' });
      return error ? reply({ ok: false, error: 'Speichern fehlgeschlagen: ' + error.message + ' (reminders.sql Teil 1 ausgeführt?)' }) : reply({ ok: true });
    }
    if (a === 'unsubscribe') { await db.from('push_subs').delete().eq('endpoint', String(b.endpoint ?? '')).eq('user_id', u.user.id); return reply({ ok: true }); }
    if (a === 'rem_get') { const { data } = await db.from('reminders').select('enabled,times,message,tz').eq('user_id', u.user.id).maybeSingle(); return reply({ ok: true, rem: data ?? null }); }
    if (a === 'rem_set') {
      const times = (Array.isArray(b.times) ? b.times : []).map((t: unknown) => String(t)).filter((t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)).filter((t: string, i: number, l: string[]) => l.indexOf(t) === i).slice(0, 5);
      let tz = String(b.tz ?? 'Europe/Berlin'); try { new Intl.DateTimeFormat('de', { timeZone: tz }); } catch (_e) { tz = 'Europe/Berlin'; }
      const { error } = await db.from('reminders').upsert({ user_id: u.user.id, enabled: !!b.enabled && times.length > 0, times, message: String(b.message ?? '').trim().slice(0, 120), tz, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      return error ? reply({ ok: false, error: 'Speichern fehlgeschlagen: ' + error.message + ' (reminders.sql Teil 1 ausgeführt?)' }) : reply({ ok: true });
    }
    if (a === 'rem_test') {
      const r = await fetch(`${url}/functions/v1/push`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-advent-secret': Deno.env.get('ADVENT_SECRET') ?? '', Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}` }, body: JSON.stringify({ action: 'user_test', user_id: u.user.id, message: String(b.message ?? '').slice(0, 120) }) });
      return reply(await r.json().catch(() => ({ ok: false })));
    }
    return reply({ ok: false, error: 'Unbekannte Aktion.' }, 400);
  } catch (e) { return reply({ ok: false, error: 'Fehler: ' + (e as Error).message }, 500); }
});
