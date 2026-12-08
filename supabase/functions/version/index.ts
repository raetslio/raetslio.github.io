// Supabase Edge Function: version  (Update-Prüfung der Website, js/update-check.js)
// Öffentlich lesen: GET/POST ohne Inhalt -> { ok, version }.  Setzen: POST { action: 'set', version } mit Header x-advent-secret (Workflow publish-version.yml).
// Deploy:  supabase functions deploy version --no-verify-jwt     (SQL vorher: supabase/app_version.sql)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-advent-secret' };
const reply = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  let body: any = {}; try { if (req.method === 'POST') body = await req.json(); } catch (_) {}
  if (body.action === 'set') {
    if (!Deno.env.get('ADVENT_SECRET') || req.headers.get('x-advent-secret') !== Deno.env.get('ADVENT_SECRET')) return reply({ ok: false }, 401);
    const v = String(body.version ?? '').trim();
    if (!/^\d+\.\d+\.\d+$/.test(v)) return reply({ ok: false, error: 'Ungültige Version' }, 400);
    const { error } = await admin.from('app_version').upsert({ id: 1, version: v, updated_at: new Date().toISOString() });
    if (error) { console.error('version set:', error.message, error.code); return reply({ ok: false, error: 'Speichern fehlgeschlagen', detail: error.message }, 500); }
    return reply({ ok: true, version: v });
  }
  const { data, error } = await admin.from('app_version').select('version').eq('id', 1).maybeSingle();
  if (error) { console.error('version get:', error.message, error.code); return reply({ ok: false, detail: error.message }, 500); }
  if (!data) return reply({ ok: false, detail: 'keine Zeile' }, 500);
  return reply({ ok: true, version: data.version });
});
