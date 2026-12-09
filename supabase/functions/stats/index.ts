// Supabase Edge Function: stats  (anonyme Nutzungsstatistik; Sammler js/stats.js, Auswertung Admin-Seite /answer/#statistik)
// Öffentlich: POST { sess, v, events: [{ ev, p }] } -> speichert anonym (keine IP, keine Nutzer-ID, keine E-Mail).
// Nur mit Geheimnis (kommt von support-admin nach Admin-Prüfung): { action: 'stats_rows', days }.
// Aufbewahrung: Rohdaten 90 Tage. Deploy:  supabase functions deploy stats --no-verify-jwt     (SQL vorher: supabase/stats.sql)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-advent-secret' };
const reply = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const EVENTS = new Set(['ses', 'pv', 'ps', 'pd', 'pl', 'st', 'sv', 'er']);
const KEYS = new Set(['m', 't', 'd', 's', 'pct', 'k', 'v', 'msg', 'dev', 'th', 'pwa', 'viv', 'sz']);
const RETENTION_DAYS = 90;
function clean(p: any) {
  const o: Record<string, string | number | boolean> = {};
  if (!p || typeof p !== 'object') return o;
  for (const k of Object.keys(p)) {
    if (!KEYS.has(k)) continue;
    const x = p[k];
    if (typeof x === 'number' && isFinite(x)) o[k] = Math.round(x * 100) / 100;
    else if (typeof x === 'boolean') o[k] = x;
    else if (typeof x === 'string') o[k] = x.replace(/[\r\n\t]+/g, ' ').slice(0, k === 'msg' ? 140 : 40);
  }
  return o;
}
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  let b: any = {}; try { b = await req.json(); } catch (_) { return reply({ ok: false }, 400); }
  if (b.action === 'stats_rows') {
    if (!Deno.env.get('ADVENT_SECRET') || req.headers.get('x-advent-secret') !== Deno.env.get('ADVENT_SECRET')) return reply({ ok: false }, 401);
    const days = Math.max(1, Math.min(RETENTION_DAYS, Number(b.days) || 30));
    const since = new Date(Date.now() - days * 864e5).toISOString();
    const rows: any[] = [];
    for (let from = 0; from < 40000; from += 1000) {
      const { data, error } = await admin.from('stats_events').select('ts,sess,ev,v,p').gte('ts', since).order('ts', { ascending: false }).range(from, from + 999);
      if (error) { console.error('stats_rows:', error.message); return reply({ ok: false, error: 'Die Statistik konnte nicht geladen werden (SQL stats.sql ausgeführt?).' }, 500); }
      rows.push(...(data ?? []));
      if ((data ?? []).length < 1000) break;
    }
    return reply({ ok: true, days, truncated: rows.length >= 40000, rows });
  }
  const evs = Array.isArray(b.events) ? b.events.slice(0, 40) : [];
  const sess = String(b.sess ?? '').replace(/[^a-z0-9]/gi, '').slice(0, 16);
  const v = String(b.v ?? '').replace(/[^0-9.]/g, '').slice(0, 12);
  const rows = evs.filter((e: any) => e && EVENTS.has(String(e.ev))).map((e: any) => ({ sess, ev: String(e.ev), v, p: clean(e.p) }));
  if (!rows.length) return reply({ ok: true, n: 0 });
  const { error } = await admin.from('stats_events').insert(rows);
  if (error) { console.error('stats insert:', error.message); return reply({ ok: false }, 500); }
  if (Math.random() < 0.02) { try { await admin.from('stats_events').delete().lt('ts', new Date(Date.now() - RETENTION_DAYS * 864e5).toISOString()); } catch (_) { /* egal */ } }
  return reply({ ok: true, n: rows.length });
});
