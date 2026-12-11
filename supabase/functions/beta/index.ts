// Beta-Steuerung: nur für Oberadmins (E-Mail steht im Supabase-Geheimnis SUPER_ADMIN_EMAILS).
// action: check (Zugang prüfen) | deploy (Beta veröffentlichen) | discard (Beta verwerfen)
// Einmalig nötig: Supabase-Geheimnis GH_DEPLOY_TOKEN (GitHub-Token, nur "Actions: Read and write" für dieses Repo).
// Optional: GH_REPO (Standard raetslio/raetslio.github.io), GH_BRANCH (Standard main).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
    const { data, error } = await sb.auth.getUser(token);
    const email = (data?.user?.email || '').toLowerCase();
    const supers = (Deno.env.get('SUPER_ADMIN_EMAILS') || '').toLowerCase().split(/[\s,;]+/).filter(Boolean);
    if (error || !email || !supers.includes(email)) return json({ ok: false, error: 'Kein Zugriff' }, 403);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '');
    if (action === 'check') return json({ ok: true });
    if (action !== 'deploy' && action !== 'discard') return json({ ok: false, error: 'Unbekannte Aktion' }, 400);

    const tok = Deno.env.get('GH_DEPLOY_TOKEN');
    if (!tok) return json({ ok: false, error: 'GH_DEPLOY_TOKEN fehlt in Supabase' }, 500);
    const repo = Deno.env.get('GH_REPO') || 'raetslio/raetslio.github.io';
    const ref = Deno.env.get('GH_BRANCH') || 'main';
    const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/beta-deploy.yml/dispatches`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tok}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'raetslio-beta',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ref, inputs: { action } }),
    });
    if (r.status !== 204) return json({ ok: false, error: 'GitHub antwortet mit ' + r.status }, 502);
    return json({ ok: true });
  } catch (e) {
    return json({ ok: false, error: String((e as Error).message || e) }, 500);
  }
});
