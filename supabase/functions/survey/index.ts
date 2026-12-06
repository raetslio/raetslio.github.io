// Supabase Edge Function: survey (Umfrage unter /survey/)
// Aktionen (alle mit Anmeldung): "mine" (eigene Antworten), "submit" (Antworten speichern, pro Nutzer eine Zeile, erneutes Senden überschreibt),
// "whoami" (ist der Nutzer Admin?), "export" (nur Admin: alle Antworten ANONYM, ohne Nutzer-ID und E-Mail, plus Auswertung).
// Tabelle: supabase/survey.sql. Deploy: supabase functions deploy survey   (verify_jwt = true, siehe supabase/config.toml)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const reply = (o: unknown) => new Response(JSON.stringify(o), { headers: { ...CORS, 'Content-Type': 'application/json' } });
const DENIED = { ok: false, denied: true, error: 'Kein Zugriff.' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: u, error: ue } = await asUser.auth.getUser();
    if (ue || !u.user) return reply({ ok: false, error: 'Bitte melde dich an.' });
    const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const b = await req.json().catch(() => ({}));

    // Admin wie in support-admin: ADMIN_EMAILS (Geheimnis) + Oberadmin + Tabelle admins
    const split = (v: string) => v.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    const gmail = Deno.env.get('GMAIL_USER') ?? '';
    const envAdmins = split(Deno.env.get('ADMIN_EMAILS') || Deno.env.get('SUPPORT_TO') || gmail);
    const supers = split(Deno.env.get('SUPER_ADMIN_EMAILS') ?? '').length ? split(Deno.env.get('SUPER_ADMIN_EMAILS')!) : envAdmins.slice(0, 1);
    let tableAdmins: string[] = [];
    try { const { data: ta } = await db.from('admins').select('email'); tableAdmins = (ta ?? []).map((x: any) => String(x.email).toLowerCase()); } catch (_e) { /* Tabelle fehlt */ }
    const isAdmin = !!u.user.email && [...envAdmins, ...supers, ...tableAdmins].includes(u.user.email.toLowerCase());

    if (b.action === 'whoami') return reply({ ok: true, admin: isAdmin });
    if (b.action === 'mine') {
      const { data } = await db.from('survey_responses').select('answers').eq('user_id', u.user.id).maybeSingle();
      return reply({ ok: true, answers: data?.answers ?? null });
    }
    if (b.action === 'submit') {
      const a = b.answers;
      if (!a || typeof a !== 'object' || Array.isArray(a)) return reply({ ok: false, error: 'Ungültige Antworten.' });
      for (const k of ['start_raetsel', 'start_sonst', 'start_gruppen', 'seite_aufbau']) if (!Array.isArray(a[k]) || !a[k].length) return reply({ ok: false, error: 'Bitte beantworte alle Fragen.' });
      if (typeof a.zahleneingabe !== 'string' || !a.zahleneingabe) return reply({ ok: false, error: 'Bitte beantworte alle Fragen.' });
      if (a.start_raetsel[0] !== 'raetslio') return reply({ ok: false, error: 'Ungültige Reihenfolge.' });
      const txt = JSON.stringify(a);
      if (txt.length > 8000) return reply({ ok: false, error: 'Die Antworten sind zu lang.' });
      const { error } = await db.from('survey_responses').upsert({ user_id: u.user.id, answers: JSON.parse(txt), updated_at: new Date().toISOString() });
      if (error) return reply({ ok: false, error: 'Speichern fehlgeschlagen.' });
      return reply({ ok: true });
    }
    if (b.action === 'export') {
      if (!isAdmin) return reply(DENIED);
      // 2FA-Pflicht wie im Admin-Bereich (Notausgang: ADMIN_REQUIRE_2FA=off)
      if ((Deno.env.get('ADMIN_REQUIRE_2FA') ?? 'on').trim().toLowerCase() !== 'off') {
        let aal = '';
        try { aal = JSON.parse(atob((req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).aal ?? ''; } catch (_e) { /* nicht bestätigt */ }
        if (aal !== 'aal2') return reply({ ok: false, error: 'Für den Admin-Bereich ist die Zwei-Faktor-Anmeldung Pflicht. Bitte melde dich neu an und gib den Code deiner Authenticator-App ein.' });
      }
      const { data, error } = await db.from('survey_responses').select('answers, updated_at').order('updated_at', { ascending: true }).limit(20000);
      if (error) return reply({ ok: false, error: 'Auslesen fehlgeschlagen.' });
      return reply({ ok: true, rows: (data ?? []).map((r: any) => ({ updated_at: r.updated_at, answers: r.answers })) });
    }
    return reply({ ok: false, error: 'Unbekannte Aktion.' });
  } catch (_e) {
    return reply({ ok: false, error: 'Es ist ein Fehler aufgetreten.' });
  }
});
