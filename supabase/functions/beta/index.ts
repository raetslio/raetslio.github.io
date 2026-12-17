// Beta-Steuerung: nur für Oberadmins (E-Mail steht im Supabase-Geheimnis SUPER_ADMIN_EMAILS).
// Beta-Tester (Tabelle beta_tester, supabase/beta_tester.sql) dürfen NUR "check" (Beta ansehen); alles andere nur Oberadmins.
// action: check | plans | plan (version, run_at) | unplan (id) | deploy (version) | delete (version) | preview (version)
// run_due: nur für den Zeitplaner (pg_cron, Kopfzeile x-cron-secret = Geheimnis BETA_CRON_SECRET), startet fällige Veröffentlichungen.
// Einmalig nötig: GH_DEPLOY_TOKEN (GitHub-Token, nur "Actions: Read and write"), BETA_CRON_SECRET; Tabelle aus supabase/beta_plan.sql.
// Optional: GH_REPO (Standard raetslio/raetslio.github.io), GH_BRANCH (Standard main).
// Die Funktion prüft die Anmeldung selbst (verify_jwt = false in config.toml, damit der Zeitplaner sie ohne Anmeldung aufrufen kann).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
const VER = /^\d+\.\d+\.\d+$/;

async function dispatch(action: string, version: string): Promise<string | null> {
  const tok = Deno.env.get('GH_DEPLOY_TOKEN');
  if (!tok) return 'GH_DEPLOY_TOKEN fehlt in Supabase';
  const repo = Deno.env.get('GH_REPO') || 'raetslio/raetslio.github.io';
  const ref = Deno.env.get('GH_BRANCH') || 'main';
  const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/beta-deploy.yml/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tok}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'raetslio-beta', 'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ref, inputs: { action, version } }),
  });
  return r.status === 204 ? null : 'GitHub antwortet mit ' + r.status;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '');

    if (action === 'run_due') {  // Zeitplaner: pro Minute höchstens eine Veröffentlichung (GitHub reiht sonst nur eine wartende ein)
      const sec = Deno.env.get('BETA_CRON_SECRET');
      if (!sec || req.headers.get('x-cron-secret') !== sec) return json({ ok: false, error: 'Kein Zugriff' }, 403);
      const { data } = await db.from('beta_plan').select('*').eq('status', 'pending').lte('run_at', new Date().toISOString()).order('run_at').limit(1);
      const p = data && data[0];
      if (!p) return json({ ok: true, ran: 0 });
      const { data: claimed } = await db.from('beta_plan').update({ status: 'done', done_at: new Date().toISOString() }).eq('id', p.id).eq('status', 'pending').select('id');
      if (!claimed || !claimed.length) return json({ ok: true, ran: 0 });
      const err = await dispatch('deploy', p.version);
      if (err) await db.from('beta_plan').update({ status: 'failed', error: err }).eq('id', p.id);
      return json({ ok: !err, ran: 1, error: err });
    }

    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!);
    const { data, error } = await sb.auth.getUser(token);
    const email = (data?.user?.email || '').toLowerCase();
    const supers = (Deno.env.get('SUPER_ADMIN_EMAILS') || '').toLowerCase().split(/[\s,;]+/).filter(Boolean);
    if (error || !email) return json({ ok: false, error: 'Kein Zugriff' }, 403);
    if (!supers.includes(email)) {
      if (action !== 'check') return json({ ok: false, error: 'Kein Zugriff' }, 403);
      const t = await db.from('beta_tester').select('email').eq('email', email).maybeSingle();
      if (t.error || !t.data) return json({ ok: false, error: 'Kein Zugriff' }, 403);
      return json({ ok: true, role: 'tester' });
    }

    if (action === 'check') return json({ ok: true, role: 'super' });
    if (action === 'plans') {
      const r = await db.from('beta_plan').select('id,version,run_at,status,error').in('status', ['pending', 'failed']).order('run_at');
      if (r.error) return json({ ok: false, error: 'Zeitplan-Tabelle nicht lesbar: ' + (r.error.message || r.error.code || 'unbekannt') + ' (supabase/beta_plan.sql ausgeführt?)' }, 500);
      return json({ ok: true, plans: r.data });
    }
    const version = String(body.version || '');
    if (action === 'unplan') {
      await db.from('beta_plan').update({ status: 'canceled' }).eq('id', String(body.id || '')).eq('status', 'pending');
      return json({ ok: true });
    }
    if (!['plan', 'deploy', 'delete', 'preview'].includes(action)) return json({ ok: false, error: 'Unbekannte Aktion' }, 400);
    if (!VER.test(version)) return json({ ok: false, error: 'Ungültige Versionsnummer' }, 400);
    if (action === 'plan') {
      const t = new Date(String(body.run_at || ''));
      if (isNaN(t.getTime()) || t.getTime() < Date.now() - 30000) return json({ ok: false, error: 'Der Zeitpunkt liegt in der Vergangenheit' }, 400);
      const r = await db.from('beta_plan').insert({ version, run_at: t.toISOString() });
      if (r.error) return json({ ok: false, error: 'Speichern fehlgeschlagen' }, 500);
      return json({ ok: true });
    }
    if (action === 'delete') await db.from('beta_plan').update({ status: 'canceled' }).eq('version', version).eq('status', 'pending');
    const err = await dispatch(action, version);
    return err ? json({ ok: false, error: err }, 502) : json({ ok: true });
  } catch (e) {
    return json({ ok: false, error: String((e as Error).message || e) }, 500);
  }
});
