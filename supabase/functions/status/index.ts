// Supabase Edge Function: status  (Statusseite raetslio.github.io/status/)
// Öffentlich: summary, subscribe, verify, unsub.  Mit Geheimnis (Workflow status-check.yml bzw. support-admin): check, weekly, admin_*.
// Deploy:  supabase functions deploy status --no-verify-jwt     (SQL vorher: supabase/status.sql)
// Geheimnisse (existieren schon): ADVENT_SECRET, GMAIL_USER, GMAIL_APP_PASSWORD. Optional: STATUS_ADMIN_MAIL (Standard Mail.raetslio@icloud.com)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

// Push-Nachricht an die Admin-App (Funktion "push"); Fehler und Wartezeit dürfen nie stören.
async function pushAdmin(title: string, body: string, url: string, tag?: string) {
  try { await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/push`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-advent-secret': Deno.env.get('ADVENT_SECRET') ?? '', Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''}` }, body: JSON.stringify({ action: 'notify', title, body, url, tag }), signal: AbortSignal.timeout(6000) }); } catch (_e) { /* egal */ }
}


const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-advent-secret' };
const SITE = 'https://raetslio.github.io';
const reply = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
const esc = (t: unknown) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const URL_ = Deno.env.get('SUPABASE_URL')!;
const db = createClient(URL_, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
const ADMIN_MAIL = Deno.env.get('STATUS_ADMIN_MAIL') || 'Mail.raetslio@icloud.com';

const COMPS: Record<string, { name: string; major: boolean }> = {
  website: { name: 'Website', major: true },
  login: { name: 'Anmeldung', major: true },
  konto: { name: 'Konto', major: true },
  support: { name: 'Support', major: false },
  mail: { name: 'E-Mail-Versand', major: false },
  raetsel: { name: 'Rätsel', major: true },
  sync: { name: 'Synchronisierung', major: true },
  ato: { name: 'ATO', major: false },
};
// Unterpunkte (Auswahl beim Eintragen im Admin-Bereich), je Bereich
const LOGIN: Record<string, string> = { passwort: 'Anmeldung mit Passwort', google: 'Anmeldung mit Google', github: 'Anmeldung mit GitHub', passkey: 'Passkey', code: 'E-Mail-Code bei der Anmeldung', mfa: 'Zwei-Faktor-Anmeldung (2FA)', gesperrt: 'Gesperrtes Konto' };
const PARTS: Record<string, Record<string, string>> = {
  website: { start: 'Startseite', spiele: 'Spieleübersicht', hefte: 'Hefte und Drucken', verlauf: 'Verlauf', advent: 'Adventskalender', offline: 'Offline-Nutzung (App)', design: 'Darstellung und Design' },
  login: { ...LOGIN },
  konto: { registrierung: 'Registrierung', ...LOGIN, mfacodes: '2FA-Wiederherstellungscodes', pwreset: 'Passwort ändern oder zurücksetzen', emailaendern: 'E-Mail-Adresse ändern', profil: 'Profil und Name', einstellungen: 'Einstellungen', mailein: 'Mail-Einstellungen', loeschen: 'Konto löschen', wiederherstellen: 'Konto wiederherstellen' },
  support: { senden: 'Nachricht senden', antwort: 'Antwort per E-Mail', antwortseite: 'Antwortseite' },
  mail: { codes: 'Bestätigungscodes', news: 'Neuigkeiten-Mails', advent: 'Adventskalender-Mails', status: 'Status-Mails', supportmail: 'Antworten vom Support' },
  raetsel: { sudoku: 'Sudoku', binoxxo: 'Binoxxo', suchsel: 'Suchsel', zahlenmauer: 'Zahlenmauer', hitori: 'Hitori', labyrinth: 'Labyrinth', magisches: 'Magisches Quadrat', raetslio: 'Rätslio', erzeugen: 'Rätsel erzeugen', drucken: 'Drucken' },
  sync: { speichern: 'Speichern', laden: 'Laden auf einem neuen Gerät', abgleich: 'Abgleich zwischen Geräten', verlauf: 'Verlauf', sicherung: 'Sicherung und Wiederherstellung' },
  ato: { meldung: 'Meldung "Das war ich nicht"', pruefung: 'Prüfung und Bestätigung', mail: 'Benachrichtigung per E-Mail', sperre: 'Konto sperren und zurückholen' },
};
const partIds = (i: any): string[] => String(i.part ?? '').split(',').filter(Boolean);
const partName = (i: any) => partIds(i).map((id) => { const c = (i.comps ?? []).find((c: string) => PARTS[c]?.[id]); return c ? PARTS[c][id] : ''; }).filter(Boolean).filter((v, k, a) => a.indexOf(v) === k).join(', ');
const STATUS_DE: Record<string, string> = { investigating: 'Wird untersucht', identified: 'Ursache gefunden', monitoring: 'Wird beobachtet', resolved: 'Behoben', scheduled: 'Geplant', in_progress: 'Läuft gerade', completed: 'Abgeschlossen', cancelled: 'Abgesagt' };
const isOpen = (i: any) => !['resolved', 'completed', 'cancelled'].includes(i.status);
const dtDe = (v: string) => new Date(v).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' });

// ---------- Mail ----------
const F = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif", slate = '#3c5a6e', ink = '#23272a', muted = '#5c6468';
function layout(tag: string, tagColor: string, title: string, inner: string, foot: string) {
  return `<!doctype html><html lang="de"><body style="margin:0;background:#f3f5f4;font-family:${F}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px"><tr><td align="center" style="padding:0 0 18px"><table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto"><tr><td style="font-size:36px;line-height:1;font-weight:800;color:${slate};padding-right:10px;letter-spacing:-1px">Rätslio</td><td><img src="${SITE}/icons/rl-180.png" width="44" height="44" alt="?" style="display:block;border-radius:12px"></td></tr></table></td></tr><tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:18px;overflow:hidden"><tr><td style="height:10px;background:${tagColor};font-size:0">&nbsp;</td></tr><tr><td style="padding:26px 26px 10px"><div style="display:inline-block;background:${tagColor};color:#fff;font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:4px 10px;border-radius:99px">${esc(tag)}</div><div style="font-size:22px;font-weight:800;color:${slate};padding:12px 0 10px">${esc(title)}</div><div style="font-size:15px;line-height:23px;color:${ink}">${inner}</div></td></tr><tr><td align="center" style="padding:8px 26px 26px"><a href="${SITE}/status/" style="display:inline-block;background:${slate};color:#fff;text-decoration:none;font-weight:700;padding:13px 26px;border-radius:12px">Zur Statusseite</a></td></tr><tr><td style="padding:16px 26px;background:#f3f5f4;font-size:12px;color:${muted};line-height:18px">${foot}</td></tr></table></td></tr></table></td></tr></table></body></html>`;
}
async function send(msgs: { to: string; subject: string; html: string; text: string }[]) {
  const gmail = Deno.env.get('GMAIL_USER') ?? '';
  if (!msgs.length || !gmail) return 0;
  let n = 0;
  const c = new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: gmail, password: (Deno.env.get('GMAIL_APP_PASSWORD') ?? '').replace(/\s+/g, '') } } });
  try { for (const m of msgs) { try { await c.send({ from: `Rätslio? Status <${gmail}>`, to: m.to, subject: m.subject, content: m.text, html: m.html }); n++; } catch (_e) { /* nächste */ } } } finally { try { await c.close(); } catch (_e) { /* egal */ } }
  return n;
}
function incidentBody(i: any, text: string) {
  const comps = (i.comps ?? []).map((c: string) => COMPS[c]?.name ?? c).join(', ') + (partName(i) ? ' (' + partName(i) + ')' : '');
  let h = `<p style="margin:0 0 10px">${esc(text).replace(/\n/g, '<br>')}</p>`;
  if (i.kind === 'notice') return h;
  h += `<table role="presentation" cellpadding="0" cellspacing="0" style="font-size:14px;color:${muted};margin:6px 0 4px"><tr><td style="padding:2px 14px 2px 0">Status</td><td style="color:${ink};font-weight:700">${esc(STATUS_DE[i.status] ?? i.status)}</td></tr>`;
  if (comps) h += `<tr><td style="padding:2px 14px 2px 0">Betrifft</td><td style="color:${ink}">${esc(comps)}</td></tr>`;
  if (i.kind === 'maintenance') h += `<tr><td style="padding:2px 14px 2px 0">Zeitraum</td><td style="color:${ink}">${esc(dtDe(i.start_at))}${i.end_at ? ' bis ' + esc(dtDe(i.end_at)) : ''}</td></tr>`;
  return h + '</table>';
}
// Öffentliche Statusseite (Anzeige, Abo, Mails an Abonnenten): AUS. Zum Einschalten das Supabase-Geheimnis STATUS_PUBLIC=1 setzen
// (und die Datei status/index.html wiederherstellen). Prüfungen, Admin-Verwaltung, Mail und Push an dich laufen immer weiter.
const PUBLIC = Deno.env.get('STATUS_PUBLIC') === '1';
async function notifySubs(label: string, color: string, i: any, text: string) {
  if (!PUBLIC) return 0;
  const { data } = await db.from('status_subs').select('email,token').eq('verified', true);
  const msgs = (data ?? []).map((s: any) => {
    const u = `${SITE}/status/?abmelden=${s.token}`;
    return {
      to: s.email, subject: `Rätslio? Status: ${label} – ${i.title}`,
      html: layout(label, color, i.title, incidentBody(i, text), `Du bekommst diese Mail, weil du die Statusmeldungen von Rätslio? abonniert hast. <a href="${u}" style="color:${muted}">Abbestellen</a>`),
      text: `${label}: ${i.title}\n\n${text}\n\nStatus: ${STATUS_DE[i.status] ?? i.status}\n${SITE}/status/\n\nAbbestellen: ${u}\n`,
    };
  });
  return await send(msgs);
}
const colorFor = (i: any) => (i.kind === 'maintenance' ? '#5f7c63' : i.status === 'resolved' ? '#3f6e49' : i.impact === 'major' ? '#a63d32' : '#8f6324');
async function adminMail(subject: string, lines: string[]) {
  await pushAdmin(`Status: ${subject}`, String(lines[0] ?? '').split('\n')[0], '/answer/#status', 'status');
  const inner = lines.map((l) => `<p style="margin:0 0 8px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:13px;line-height:19px;white-space:pre-wrap;word-break:break-word">${esc(l)}</p>`).join('');
  return await send([{ to: ADMIN_MAIL, subject: `[Rätslio Status] ${subject}`, html: layout('Admin-Bericht', slate, subject, inner, 'Interne Mail an dich (Admin). Ausführlich mit technischen Details.'), text: subject + '\n\n' + lines.join('\n') + '\n' }]);
}

// ---------- Prüfungen ----------
async function probe(url: string, init: RequestInit = {}, okIf: (r: Response) => boolean = (r) => r.ok) {
  const t = Date.now();
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(10000), redirect: 'follow' });
    const ms = Date.now() - t;
    return okIf(r) ? { ok: true, ms, err: '' } : { ok: false, ms, err: `${init.method ?? 'GET'} ${url} → HTTP ${r.status} ${r.statusText} (${ms} ms)` };
  } catch (e) { return { ok: false, ms: Date.now() - t, err: `${init.method ?? 'GET'} ${url} → ${(e as Error).name}: ${(e as Error).message} (nach ${Date.now() - t} ms)` }; }
}
// Mail-Prüfung: meldet sich bei Gmail per SMTP an (ohne etwas zu senden). Wird nur alle ~15 Minuten gemacht, damit Google nicht drosselt.
async function smtpProbe() {
  const t = Date.now(), user = Deno.env.get('GMAIL_USER') ?? '', pass = (Deno.env.get('GMAIL_APP_PASSWORD') ?? '').replace(/\s+/g, '');
  if (!user || !pass) return { ok: false, ms: 0, err: 'GMAIL_USER oder GMAIL_APP_PASSWORD fehlt in den Supabase-Geheimnissen.' };
  let conn: any = null, step = 'Verbindung zu smtp.gmail.com:465';
  const enc = new TextEncoder(), dec = new TextDecoder();
  const run = async () => {
    conn = await Deno.connectTls({ hostname: 'smtp.gmail.com', port: 465 });
    const read = async () => { let s = ''; for (;;) { const b = new Uint8Array(2048); const n = await conn.read(b); if (n === null) break; s += dec.decode(b.subarray(0, n)); const l = s.trim().split('\r\n'); if (/^\d{3} /.test(l[l.length - 1])) break; } return s.trim(); };
    const cmd = async (c: string, want: string, label: string) => { step = label; await conn.write(enc.encode(c + '\r\n')); const r = await read(); if (!r.startsWith(want)) throw new Error(`${label}: erwartet ${want}, erhalten "${r.slice(0, 120)}"`); };
    step = 'Begrüßung'; const g = await read(); if (!g.startsWith('220')) throw new Error(`Begrüßung: "${g.slice(0, 120)}"`);
    await cmd('EHLO raetslio', '250', 'EHLO'); await cmd('AUTH LOGIN', '334', 'AUTH LOGIN');
    await cmd(btoa(user), '334', 'Benutzername'); await cmd(btoa(pass), '235', 'Passwort (Anmeldung bei Gmail abgelehnt?)');
    try { await conn.write(enc.encode('QUIT\r\n')); } catch (_e) { /* egal */ }
  };
  try {
    let to: number | undefined;
    await Promise.race([run(), new Promise((_, rej) => { to = setTimeout(() => rej(new Error(`Zeitüberschreitung bei: ${step}`)), 12000); })]).finally(() => clearTimeout(to));
    return { ok: true, ms: Date.now() - t, err: '' };
  } catch (e) { return { ok: false, ms: Date.now() - t, err: `SMTP ${step} → ${(e as Error).message}` }; }
  finally { try { conn?.close(); } catch (_e) { /* egal */ } }
}
async function runChecks(prev: Record<string, any> = {}, now = new Date()) {
  const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? '', fn = (n: string) => `${URL_}/functions/v1/${n}`;
  const pre = (r: Response) => r.status < 500;   // Funktion erreichbar (Antwort auf OPTIONS), kein Serverfehler
  const games = ['sudoku', 'binoxxo', 'suchsel', 'zahlenmauer', 'hitori', 'labyrinth', 'magisches-quadrat', 'raetslio'];
  const pm = prev.mail, doMail = !pm || !pm.ok || now.getUTCMinutes() % 15 < 5;
  const [website, auth, loginPage, support, supportPage, ato, rest, kontoPage, mfaFn, recFn, ...g] = await Promise.all([
    probe(`${SITE}/`), probe(`${URL_}/auth/v1/health`, { headers: { apikey: anon } }), probe(`${SITE}/login/`),
    probe(fn('support'), { method: 'OPTIONS' }, pre), probe(`${SITE}/support/`),
    probe(fn('ato'), { method: 'OPTIONS' }, pre), probe(`${URL_}/rest/v1/`, { headers: { apikey: anon } }, (r) => r.status < 500),
    probe(`${SITE}/einstellungen/`), probe(fn('mfa-recovery'), { method: 'OPTIONS' }, pre), probe(fn('recovery'), { method: 'OPTIONS' }, pre),
    ...games.map((x) => probe(`${SITE}/${x}/`)),
  ]);
  const mail = doMail ? await smtpProbe() : { ok: true, ms: pm.ms ?? 0, err: '' };
  const t = Date.now(); let dbr = { ok: true, ms: 0, err: '' };
  try {
    const { error } = await db.from('status_state').select('comp').limit(1);
    const u = await db.from('user_data').select('*', { head: true, count: 'exact' }).limit(1);   // Speicher der Synchronisierung
    const bad = error ? `status_state: ${error.message}` : (u.error && (u.error as any).code !== '42501' ? `user_data: ${u.error.message}` : '');
    dbr = { ok: !bad, ms: Date.now() - t, err: bad ? `Datenbank-Abfrage: ${bad}` : '' };
  } catch (e) { dbr = { ok: false, ms: Date.now() - t, err: `Datenbank-Abfrage: ${(e as Error).message}` }; }
  const comb = (a: any[]) => ({ ok: a.every((x) => x.ok), ms: Math.round(a.reduce((s, x) => s + x.ms, 0) / a.length), err: a.filter((x) => !x.ok).map((x) => x.err).join('\n') });
  return { website, login: comb([auth, loginPage]), konto: comb([kontoPage, mfaFn, recFn]), support: comb([support, supportPage]), mail, raetsel: comb(g), sync: comb([dbr, rest]), ato } as Record<string, { ok: boolean; ms: number; err: string }>;
}
const addUpdate = (i: any, status: string, text: string) => [...(i.updates ?? []), { ts: new Date().toISOString(), status, text }];

async function check() {
  const now = new Date(), nowIso = now.toISOString(), day = nowIso.slice(0, 10);
  const { data: st } = await db.from('status_state').select('*'); const prev: Record<string, any> = {}; (st ?? []).forEach((r: any) => (prev[r.comp] = r));
  const res = await runChecks(prev, now);
  const { data: dl } = await db.from('status_daily').select('*').eq('day', day); const dprev: Record<string, any> = {}; (dl ?? []).forEach((r: any) => (dprev[r.comp] = r));
  const { data: inc } = await db.from('status_incidents').select('*').in('status', ['investigating', 'identified', 'monitoring', 'scheduled', 'in_progress']);
  let open = inc ?? []; const admin: string[] = []; let subj = '';
  // Wartungen: Beginn / Ende
  for (const m of open.filter((x: any) => x.kind === 'maintenance')) {
    if (m.status === 'scheduled' && new Date(m.start_at) <= now) { m.status = 'in_progress'; m.updates = addUpdate(m, 'in_progress', 'Die Wartung hat begonnen.'); await db.from('status_incidents').update({ status: m.status, updates: m.updates }).eq('id', m.id); await notifySubs('Wartung beginnt', colorFor(m), m, 'Die geplante Wartung hat begonnen. Einzelne Funktionen können kurz nicht erreichbar sein.'); admin.push(`Wartung begonnen: ${m.title}`); subj ||= 'Wartung begonnen'; }
    else if (m.status === 'in_progress' && m.end_at && new Date(m.end_at) <= now) { m.status = 'completed'; m.updates = addUpdate(m, 'completed', 'Die Wartung ist abgeschlossen.'); await db.from('status_incidents').update({ status: 'completed', updates: m.updates, resolved_at: nowIso }).eq('id', m.id); await notifySubs('Wartung abgeschlossen', colorFor(m), m, 'Die Wartung ist abgeschlossen. Alles sollte wieder wie gewohnt funktionieren.'); admin.push(`Wartung beendet: ${m.title}`); subj ||= 'Wartung beendet'; }
  }
  open = open.filter(isOpen);
  const inMaint = (c: string) => open.some((x: any) => x.kind === 'maintenance' && x.status === 'in_progress' && (x.comps ?? []).includes(c));
  for (const [c, r] of Object.entries(res)) {
    const p = prev[c], fails = r.ok ? 0 : (p?.fails ?? 0) + 1;
    let avg = p?.avg_ms ?? r.ms, alerted = p?.alerted_at ?? null;
    const spike = r.ok && p?.avg_ms && r.ms > Math.max(1500, p.avg_ms * 3);
    if (r.ok && !spike) avg = Math.round(avg * 0.9 + r.ms * 0.1);
    if (spike && (!alerted || now.getTime() - new Date(alerted).getTime() > 6 * 3600e3)) { alerted = nowIso; admin.push(`Langsam: ${COMPS[c].name} antwortet in ${r.ms} ms (normal ca. ${p.avg_ms} ms, Faktor ${(r.ms / p.avg_ms).toFixed(1)}).`); subj ||= 'Deutlich langsamer'; }
    const mine = open.find((x: any) => x.auto && x.comp === c);
    if (!r.ok && fails >= 2 && !mine && !inMaint(c)) {
      const i = { kind: 'incident', title: `${COMPS[c].name}: Störung`, impact: COMPS[c].major ? 'major' : 'minor', status: 'investigating', comps: [c], start_at: nowIso, auto: true, comp: c, updates: [{ ts: nowIso, status: 'investigating', text: 'Unsere automatische Prüfung hat ein Problem erkannt. Wir untersuchen es.' }] };
      const { data: ins } = await db.from('status_incidents').insert(i).select().single(); const ii = ins ?? i; open.push(ii);
      await notifySubs('Neuer Ausfall', colorFor(ii), ii, 'Unsere automatische Prüfung hat ein Problem erkannt. Wir untersuchen es und melden uns, sobald es neue Informationen gibt.');
      admin.push(`AUSFALL erkannt: ${COMPS[c].name} (${fails} Prüfungen in Folge fehlgeschlagen)\nFehler:\n${r.err}`); subj = `Ausfall: ${COMPS[c].name}`;
    } else if (r.ok && mine) {
      const u = addUpdate(mine, 'resolved', 'Das Problem ist behoben. Alles funktioniert wieder.');
      await db.from('status_incidents').update({ status: 'resolved', updates: u, resolved_at: nowIso }).eq('id', mine.id);
      const ii = { ...mine, status: 'resolved' }; open = open.filter((x: any) => x.id !== mine.id);
      await notifySubs('Ausfall behoben', colorFor(ii), ii, 'Das Problem ist behoben. Alles funktioniert wieder.');
      admin.push(`Behoben: ${COMPS[c].name} (Ausfall seit ${dtDe(mine.start_at)}, Antwortzeit jetzt ${r.ms} ms)`); subj ||= `Behoben: ${COMPS[c].name}`;
    } else if (!r.ok) { admin.push(`Prüfung fehlgeschlagen (${fails}. in Folge, Ausfall wird ab der 2. gemeldet): ${COMPS[c].name}\n${r.err}`); subj ||= `Prüfung fehlgeschlagen: ${COMPS[c].name}`; }
    await db.from('status_state').upsert({ comp: c, ok: r.ok, fails, ms: r.ms, avg_ms: avg, since: p && p.ok === r.ok ? p.since : nowIso, err: r.err || null, alerted_at: alerted });
    await db.from('status_checks').insert({ comp: c, ok: r.ok, ms: r.ms, err: r.err || null });
    const d = dprev[c]; await db.from('status_daily').upsert({ day, comp: c, total: (d?.total ?? 0) + 1, ok: (d?.ok ?? 0) + (r.ok ? 1 : 0), ms_sum: Number(d?.ms_sum ?? 0) + r.ms });
  }
  await db.from('status_checks').delete().lt('ts', new Date(now.getTime() - 48 * 3600e3).toISOString());
  if (admin.length) await adminMail(subj || 'Meldung', admin.concat([`\nAlle Werte jetzt: ` + Object.entries(res).map(([c, r]) => `${COMPS[c].name} ${r.ok ? 'OK' : 'FEHLER'} ${r.ms} ms`).join(' | ')]));
  return { ok: true, results: res, notified: admin.length };
}

async function weekly() {
  const from = new Date(Date.now() - 7 * 86400e3), f = from.toISOString().slice(0, 10);
  const { data: d } = await db.from('status_daily').select('*').gte('day', f);
  const { data: inc } = await db.from('status_incidents').select('*').gte('created_at', from.toISOString()).order('created_at');
  const { data: up } = await db.from('status_incidents').select('*').eq('kind', 'maintenance').eq('status', 'scheduled');
  const { count: subs } = await db.from('status_subs').select('email', { count: 'exact', head: true }).eq('verified', true);
  const L = ['Zeitraum: letzte 7 Tage', ''];
  for (const [c, v] of Object.entries(COMPS)) { const r = (d ?? []).filter((x: any) => x.comp === c); const t = r.reduce((s: number, x: any) => s + x.total, 0), o = r.reduce((s: number, x: any) => s + x.ok, 0), ms = r.reduce((s: number, x: any) => s + Number(x.ms_sum), 0); L.push(`${v.name}: Verfügbarkeit ${t ? ((o / t) * 100).toFixed(2) : '–'} % (${t - o} von ${t} Prüfungen fehlgeschlagen), Ø Antwortzeit ${t ? Math.round(ms / t) : '–'} ms`); }
  L.push('', `Ausfälle/Wartungen in der Woche: ${(inc ?? []).length}`);
  (inc ?? []).forEach((i: any) => L.push(`• [${i.kind === 'maintenance' ? 'Wartung' : i.auto ? 'automatisch' : 'manuell'}] ${i.title} – ${dtDe(i.start_at)} – ${STATUS_DE[i.status]}${i.resolved_at ? ' (' + Math.round((new Date(i.resolved_at).getTime() - new Date(i.start_at).getTime()) / 60000) + ' min)' : ''}`));
  L.push('', `Kommende Wartungen: ${(up ?? []).length ? (up ?? []).map((m: any) => `${m.title} (${dtDe(m.start_at)})`).join('; ') : 'keine'}`, `Bestätigte Abonnenten: ${subs ?? 0}`);
  await adminMail('Wochenzusammenfassung', L); return { ok: true };
}

// ---------- öffentliche Daten ----------
async function summary() {
  const since = new Date(Date.now() - 90 * 86400e3).toISOString().slice(0, 10);
  const [{ data: st }, { data: dl }, { data: inc }, { data: ck }] = await Promise.all([
    db.from('status_state').select('*'), db.from('status_daily').select('day,comp,total,ok,ms_sum').gte('day', since),
    db.from('status_incidents').select('*').gte('created_at', new Date(Date.now() - 45 * 86400e3).toISOString()).order('start_at', { ascending: false }).limit(60),
    db.from('status_checks').select('ts,ms,ok').eq('comp', 'website').gte('ts', new Date(Date.now() - 24 * 3600e3).toISOString()).order('ts'),
  ]);
  const list = inc ?? [], act = list.filter(isOpen);
  const comps = Object.entries(COMPS).map(([id, v]) => {
    const s = (st ?? []).find((x: any) => x.comp === id); let status = 'ok';
    if (s && !s.ok) status = 'degraded';
    const hit = act.filter((x: any) => (x.comps ?? []).includes(id));
    if (hit.some((x: any) => x.kind === 'incident' && x.impact === 'major')) status = 'down'; else if (hit.some((x: any) => x.kind === 'incident')) status = 'degraded';
    if (hit.some((x: any) => x.kind === 'maintenance' && x.status === 'in_progress')) status = 'maintenance';
    const days = (dl ?? []).filter((x: any) => x.comp === id); const t = days.reduce((a: number, x: any) => a + x.total, 0), o = days.reduce((a: number, x: any) => a + x.ok, 0);
    return { id, name: v.name, status, ms: s?.ms ?? null, uptime: t ? Math.round((o / t) * 10000) / 100 : null, days: days.map((x: any) => ({ d: x.day, p: x.total ? Math.round((x.ok / x.total) * 1000) / 10 : null })) };
  });
  const buckets: Record<string, number[]> = {}; (ck ?? []).forEach((x: any) => { if (x.ok) (buckets[x.ts.slice(0, 13)] ??= []).push(x.ms); });
  const latency = Object.entries(buckets).map(([h, a]) => ({ h: h + ':00:00Z', ms: Math.round(a.reduce((s, v) => s + v, 0) / a.length) }));
  const slim = (i: any) => ({ part: partName(i) || null, id: i.id, kind: i.kind, title: i.title, impact: i.impact, status: i.status, comps: i.comps, start_at: i.start_at, end_at: i.end_at, resolved_at: i.resolved_at, updates: i.updates });
  return { ok: true, now: new Date().toISOString(), comps, active: act.filter((x: any) => x.kind === 'incident' || x.status === 'in_progress').map(slim), upcoming: act.filter((x: any) => x.kind === 'maintenance' && x.status === 'scheduled').reverse().map(slim), past: list.filter((x: any) => !isOpen(x) && x.status !== 'cancelled').slice(0, 20).map(slim), latency };
}

// Text für das Protokoll (Seite /hist/): was wurde eingetragen
const logDetail = (i: any, mails: number | null) => [i.title, STATUS_DE[i.status] ?? i.status, (i.comps ?? []).map((c: string) => COMPS[c]?.name ?? c).join(', ') + (partName(i) ? ' / ' + partName(i) : ''), mails === null ? '' : `${mails} Mail(s)`].filter(Boolean).join(' · ');
// ---------- Handler ----------
const rnd = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b % 10).join('');
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const b = await req.json().catch(() => ({})); const a = String(b.action ?? '');
    if (!PUBLIC && ['summary', 'subscribe', 'verify', 'unsub'].includes(a)) return reply({ ok: false, error: 'Die Statusseite ist deaktiviert.' }, 410);
    if (a === 'summary') return reply(await summary());
    if (a === 'subscribe') {
      const email = String(b.email ?? '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) return reply({ ok: false, error: 'Bitte gib eine gültige E-Mail-Adresse ein.' });
      const { data: ex } = await db.from('status_subs').select('code_sent').eq('email', email).maybeSingle();
      if (ex?.code_sent && Date.now() - new Date(ex.code_sent).getTime() < 60000) return reply({ ok: false, error: 'Bitte warte kurz, bevor du einen neuen Code anforderst.' });
      const code = rnd(6);
      await db.from('status_subs').upsert({ email, code, code_exp: new Date(Date.now() + 10 * 60000).toISOString(), code_sent: new Date().toISOString(), tries: 0, ...(ex ? {} : { verified: false }) });
      const n = await send([{ to: email, subject: `Dein Code: ${code}`, html: layout('Bestätigung', slate, 'Dein Bestätigungscode', `<p style="margin:0 0 14px">Gib diesen Code auf der Statusseite ein, um Statusmeldungen von Rätslio? per E-Mail zu erhalten:</p><div style="font-size:34px;font-weight:800;letter-spacing:8px;color:${slate};background:#f3f5f4;border-radius:12px;padding:14px;text-align:center">${code}</div><p style="margin:14px 0 0;color:${muted};font-size:13px">Der Code ist 10 Minuten gültig. Du hast das nicht angefordert? Dann ignoriere diese Mail einfach.</p>`, 'Es werden nur Meldungen zu Ausfällen und Wartungen verschickt.'), text: `Dein Bestätigungscode für die Rätslio?-Statusmeldungen: ${code}\nGültig für 10 Minuten.\n` }]);
      return n ? reply({ ok: true }) : reply({ ok: false, error: 'Die Mail konnte gerade nicht gesendet werden. Bitte versuche es später erneut.' });
    }
    if (a === 'verify') {
      const email = String(b.email ?? '').trim().toLowerCase(), code = String(b.code ?? '').replace(/\D/g, '');
      const { data: s } = await db.from('status_subs').select('*').eq('email', email).maybeSingle();
      if (!s || !s.code || new Date(s.code_exp) < new Date()) return reply({ ok: false, error: 'Der Code ist abgelaufen. Bitte fordere einen neuen an.' });
      if (s.tries >= 5) return reply({ ok: false, error: 'Zu viele Versuche. Bitte fordere einen neuen Code an.' });
      if (s.code !== code) { await db.from('status_subs').update({ tries: s.tries + 1 }).eq('email', email); return reply({ ok: false, error: 'Der Code stimmt nicht.' }); }
      await db.from('status_subs').update({ verified: true, code: null, code_exp: null, tries: 0 }).eq('email', email);
      return reply({ ok: true });
    }
    if (a === 'unsub') {
      const t = String(b.t ?? '');
      if (!/^[a-f0-9]{32}$/.test(t)) return reply({ ok: false, error: 'invalid' });
      const { data } = await db.from('status_subs').delete().eq('token', t).select('email');
      return reply({ ok: !!(data && data.length) , error: data?.length ? undefined : 'invalid' });
    }
    // ab hier nur mit Geheimnis
    const secret = Deno.env.get('ADVENT_SECRET') ?? '';
    if (!secret || req.headers.get('x-advent-secret') !== secret) return reply({ ok: false, error: 'Kein Zugriff.' }, 403);
    if (a === 'check') return reply(await check());
    if (a === 'weekly') return reply(await weekly());
    if (a === 'admin_list') {
      const { data } = await db.from('status_incidents').select('*').order('created_at', { ascending: false }).limit(40);
      const { count } = await db.from('status_subs').select('email', { count: 'exact', head: true }).eq('verified', true);
      return reply({ ok: true, items: data ?? [], subs: count ?? 0, comps: Object.fromEntries(Object.entries(COMPS).map(([k, v]) => [k, v.name])), parts: PARTS });
    }
    if (a === 'admin_create') {
      const kind = b.kind === 'maintenance' ? 'maintenance' : 'incident', title = String(b.title ?? '').trim().slice(0, 120), msg = String(b.message ?? '').trim().slice(0, 1500);
      if (!title || !msg) return reply({ ok: false, error: 'Titel und Text fehlen.' });
      const comps = (Array.isArray(b.comps) ? b.comps : []).filter((c: string) => COMPS[c]);
      const start = b.start_at ? new Date(b.start_at) : new Date(); if (isNaN(+start)) return reply({ ok: false, error: 'Ungültiger Beginn.' });
      const end = b.end_at ? new Date(b.end_at) : null; if (end && (isNaN(+end) || end <= start)) return reply({ ok: false, error: 'Das Ende muss nach dem Beginn liegen.' });
      const part = String(b.part ?? '').split(',').filter((id) => comps.some((c: string) => PARTS[c]?.[id])).filter((v, k, a) => a.indexOf(v) === k).join(','), partOk = !!part;
      const status = kind === 'maintenance' ? 'scheduled' : (String(b.status) in STATUS_DE ? String(b.status) : 'investigating');
      const i = { kind, title, impact: kind === 'maintenance' ? 'maintenance' : (b.impact === 'major' ? 'major' : 'minor'), status, comps, start_at: start.toISOString(), end_at: end?.toISOString() ?? null, auto: false, comp: null, updates: [{ ts: new Date().toISOString(), status, text: msg }], ...(partOk ? { part } : {}) };
      const { data, error } = await db.from('status_incidents').insert(i).select().single(); if (error) return reply({ ok: false, error: 'Speichern fehlgeschlagen.' });
      let n = 0; if (b.notify !== false) n = await notifySubs(kind === 'maintenance' ? 'Geplante Wartung' : 'Neuer Ausfall', colorFor(data), data, msg);
      return reply({ ok: true, mails: n, log: { action: kind === 'maintenance' ? 'Status: Wartung eingetragen' : 'Status: Ausfall eingetragen', id: data.id, detail: logDetail(data, n), content: msg } });
    }
    if (a === 'admin_update') {
      const { data: i } = await db.from('status_incidents').select('*').eq('id', String(b.id)).maybeSingle(); if (!i) return reply({ ok: false, error: 'Nicht gefunden.' });
      const msg = String(b.message ?? '').trim().slice(0, 1500), status = String(b.status) in STATUS_DE ? String(b.status) : i.status;
      const nS = b.start_at ? new Date(b.start_at).toISOString() : i.start_at, nE = b.end_at ? new Date(b.end_at).toISOString() : i.end_at;
      const moved = i.kind === 'maintenance' && (nS !== i.start_at || nE !== i.end_at);
      if (!msg && status === i.status && !moved) return reply({ ok: false, error: 'Es gibt nichts zu ändern.' });
      const text = msg || (moved ? 'Der Zeitplan der Wartung wurde geändert.' : STATUS_DE[status]);
      const upd: any = { status, start_at: nS, end_at: nE, title: String(b.title ?? '').trim().slice(0, 120) || i.title, updates: addUpdate(i, status, text) };
      if (!isOpen({ status })) upd.resolved_at = new Date().toISOString(); else upd.resolved_at = null;
      const { error } = await db.from('status_incidents').update(upd).eq('id', i.id); if (error) return reply({ ok: false, error: 'Speichern fehlgeschlagen.' });
      const m = { ...i, ...upd }; let n = 0;
      if (b.notify !== false) {
        const label = i.kind === 'maintenance' ? (status === 'cancelled' ? 'Wartung abgesagt' : status === 'completed' ? 'Wartung abgeschlossen' : moved ? 'Wartung geändert' : 'Update zur Wartung') : (status === 'resolved' ? 'Ausfall behoben' : 'Neue Informationen');
        n = await notifySubs(label, colorFor(m), m, text);
      }
      return reply({ ok: true, mails: n, log: { action: i.kind === 'maintenance' ? 'Status: Wartung aktualisiert' : 'Status: Ausfall aktualisiert', id: i.id, detail: logDetail(m, n), content: text } });
    }
    if (a === 'admin_notice') {
      const title = String(b.title ?? '').trim().slice(0, 120), msg = String(b.message ?? '').trim().slice(0, 1500); if (!title || !msg) return reply({ ok: false, error: 'Titel und Text fehlen.' });
      const n = await notifySubs('Hinweis', slate, { title, status: 'monitoring', kind: 'notice', comps: [] }, msg);
      return reply({ ok: true, mails: n, log: { action: 'Status: Hinweis gesendet', id: null, detail: `${title} · ${n} Mail(s)`, content: msg } });
    }
    if (a === 'admin_delete') {
      const { data: d } = await db.from('status_incidents').delete().eq('id', String(b.id)).select();
      const x = d?.[0]; return reply({ ok: true, log: x ? { action: 'Status: Eintrag gelöscht', id: x.id, detail: logDetail(x, null), content: (x.updates ?? []).map((u: any) => u.text).join('\n') } : null });
    }
    return reply({ ok: false, error: 'Unbekannte Aktion.' }, 400);
  } catch (e) { return reply({ ok: false, error: 'Fehler: ' + (e as Error).message }, 500); }
});
