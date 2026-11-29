// Supabase Edge Function: ato  (Notfall-Code gegen Konto-Übernahme, Seite /ato/)
// A) Mit Anmeldung + Passwort (Konto > Sicherheit): status | create (Code erstellen oder erneuern) | disable (Deaktivierung mit 30 Tagen Frist)
// B) Ohne Anmeldung, nur mit dem 30-stelligen Code (das Konto ergibt sich aus dem Code): check | logout | restore | delete
// Der Code wird nur als SHA-256-Hash gespeichert (Tabelle ato_codes, supabase/ato.sql). 30 Zeichen aus 32 = 150 Bit, nicht erratbar.
// Neuer Code: alte Codes gelten noch 30 Tage, danach nur der neue. Deaktivieren: alle Codes gelten noch 30 Tage.
//
// Einrichten:  1) supabase/ato.sql im SQL-Editor ausführen
//              2) supabase functions deploy ato --no-verify-jwt     (B) läuft ohne Anmeldung, A) prüft die Anmeldung selbst)
//              3) optional: supabase secrets set ATO_PEPPER="zufälliger langer Text"   (wird in den Hash eingerechnet; nachträglich ändern macht alle Codes ungültig)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const DAYS = 30;                                   // Sicherheitsfrist
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  // 32 Zeichen, ohne I O 0 1
const reply = (b: unknown) => new Response(JSON.stringify(b), { headers: { ...CORS, 'Content-Type': 'application/json' } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const genCode = () => Array.from(crypto.getRandomValues(new Uint8Array(30)), (x) => ALPHA[x % 32]).join('');
const norm = (s: unknown) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const hashCode = async (code: string) => {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${code}:${Deno.env.get('ATO_PEPPER') ?? ''}`));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
};
const inDays = (n: number) => new Date(Date.now() + n * 864e5).toISOString();

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const url = Deno.env.get('SUPABASE_URL')!, anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? '');

    // ---------- A) Verwaltung im Konto ----------
    if (['status', 'create', 'disable'].includes(action)) {
      const asUser = createClient(url, anon, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
      const { data: u, error: ue } = await asUser.auth.getUser();
      if (ue || !u?.user) return reply({ ok: false, error: 'Bitte melde dich an.' });
      const uid = u.user.id;

      const status = async () => {
        await admin.from('ato_codes').delete().eq('user_id', uid).lt('valid_until', new Date().toISOString());
        const { data } = await admin.from('ato_codes').select('created_at,valid_until').eq('user_id', uid).order('created_at', { ascending: false });
        const codes = data ?? [];
        const open = codes.some((c) => !c.valid_until);
        const limited = codes.map((c) => c.valid_until).filter(Boolean).sort() as string[];
        return { ok: true, uid, active: codes.length > 0, disabling: codes.length > 0 && !open, until: open ? null : limited[limited.length - 1] ?? null, olderUntil: open ? limited[limited.length - 1] ?? null : null };
      };
      if (action === 'status') return reply(await status());

      // Passwort-Prüfung (serverseitig): Anmeldung mit einer Wegwerf-Sitzung, die danach sofort beendet wird
      const pw = String(body.password ?? '');
      if (!pw) return reply({ ok: false, error: 'Bitte gib dein Passwort ein.' });
      if (!u.user.email) return reply({ ok: false, error: 'Dein Konto hat kein Passwort.' });
      const chk = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: s, error: se } = await chk.auth.signInWithPassword({ email: u.user.email, password: pw, options: { captchaToken: body.captchaToken || undefined } });
      if (se || s?.user?.id !== uid) {
        await sleep(600);
        return reply({ ok: false, error: se && /captcha/i.test(se.message) ? 'Das Captcha ist abgelaufen. Bitte bestätige es erneut.' : 'Das Passwort ist nicht richtig.' });
      }
      try { await chk.auth.signOut({ scope: 'local' }); } catch (_e) { /* egal */ }

      if (action === 'create') {
        const code = genCode();
        const { data: ins, error } = await admin.from('ato_codes').insert({ user_id: uid, code_hash: await hashCode(code) }).select('id').single();
        if (error || !ins) { console.error('ato create', error); return reply({ ok: false, error: 'Der Code konnte nicht erstellt werden.' }); }
        // alle bisher unbegrenzten Codes laufen in 30 Tagen aus (frühere Fristen bleiben bestehen)
        await admin.from('ato_codes').update({ valid_until: inDays(DAYS) }).eq('user_id', uid).neq('id', ins.id).is('valid_until', null);
        return reply({ ...(await status()), code });
      }
      // disable
      await admin.from('ato_codes').update({ valid_until: inDays(DAYS) }).eq('user_id', uid).is('valid_until', null);
      return reply(await status());
    }

    // ---------- B) Notfall ohne Anmeldung: Konto-ID + Code ----------
    const code = norm(body.code);
    const bad = async () => { await sleep(900); return reply({ ok: false, error: 'Der Sicherheitscode stimmt nicht – oder er ist abgelaufen.' }); };
    if (code.length !== 30) return await bad();
    const { data: row } = await admin.from('ato_codes').select('id,user_id,valid_until').eq('code_hash', await hashCode(code)).maybeSingle();
    if (!row || (row.valid_until && new Date(row.valid_until) <= new Date())) return await bad();

    const uid = row.user_id as string;
    if (action === 'check') return reply({ ok: true, until: row.valid_until });

    if (action === 'logout') {
      const { error } = await admin.rpc('ato_logout_all', { p_user: uid });
      if (error) { console.error('ato logout', error); return reply({ ok: false, error: 'Das Abmelden hat nicht geklappt. Bitte versuche es erneut.' }); }
      return reply({ ok: true });
    }

    if (action === 'restore') {
      const email = String(body.email ?? '').trim().toLowerCase(), password = String(body.password ?? '');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return reply({ ok: false, error: 'Bitte gib eine gültige E-Mail-Adresse ein.' });
      if (password.length < 8) return reply({ ok: false, error: 'Das Passwort muss mindestens 8 Zeichen haben.' });
      // pw_set / prof_done: die App verlangt sonst Passwort- bzw. Profil-Einrichtung (siehe js/account-src)
      const { data: nu, error: ce } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { pw_set: true, prof_done: true } });
      if (ce || !nu?.user) {
        console.error('ato restore createUser', ce);
        const detail = ce ? `${ce.status ?? ''} ${ce.code ?? ''} ${ce.message}`.trim() : 'kein Nutzer zurückgegeben';
        if (ce && /already|registered|exists/i.test(ce.message)) return reply({ ok: false, error: 'Mit dieser E-Mail-Adresse gibt es schon ein Konto. Bitte nimm eine andere.' });
        return reply({ ok: false, error: ce && /password/i.test(ce.message) ? 'Das Passwort ist nicht sicher genug. Bitte wähle ein längeres.' : 'Das neue Konto konnte nicht erstellt werden.', detail });
      }
      const nid = nu.user.id;
      const { data: rows, error: re } = await admin.from('user_data').select('k,v,updated_at').eq('user_id', uid);
      let fail = !!re; let detail = re ? `Daten lesen: ${re.code ?? ''} ${re.message}`.trim() : '';
      for (let i = 0; !fail && rows && i < rows.length; i += 100) {
        const { error } = await admin.from('user_data').insert(rows.slice(i, i + 100).map((r) => ({ user_id: nid, k: r.k, v: r.v, updated_at: r.updated_at })));
        if (error) { console.error('ato restore copy', error); fail = true; detail = `Daten kopieren: ${error.code ?? ''} ${error.message}`.trim(); }
      }
      if (fail) { await admin.auth.admin.deleteUser(nid); return reply({ ok: false, error: 'Die Daten konnten nicht übertragen werden. Es wurde nichts angelegt, bitte versuche es erneut.', detail }); }
      return reply({ ok: true, email, copied: rows?.length ?? 0 });
    }

    if (action === 'delete') {
      await admin.from('user_data').delete().eq('user_id', uid);
      const { error } = await admin.auth.admin.deleteUser(uid); // löscht per ON DELETE CASCADE auch die Codes
      if (error) { console.error('ato delete', error); return reply({ ok: false, error: 'Das Konto konnte nicht gelöscht werden. Bitte versuche es erneut.' }); }
      return reply({ ok: true });
    }
    return reply({ ok: false, error: 'Unbekannte Aktion.' });
  } catch (e) {
    console.error('ato', e);
    return reply({ ok: false, error: 'Unerwarteter Fehler. Bitte versuche es später erneut.', detail: String((e as Error)?.message ?? e) });
  }
});
