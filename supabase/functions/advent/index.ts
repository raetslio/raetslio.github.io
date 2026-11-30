// Supabase Edge Function: advent
// Adventskalender 2026: (1) liefert das Rätsel eines Türchens nur mit gültiger ID und nur ab dem jeweiligen Tag (action "puzzle"),
// (2) verschickt jeden Morgen um 1 Uhr die Türchen-Mail an alle Konten außer gesperrten (action "send", nur mit Geheimnis ADVENT_SECRET).
// Admins bekommen die Mail ebenfalls (sie sind normale Konten; zusätzlich werden die Adressen aus ADMIN_EMAILS sicherheitshalber mitgenommen).
// Deploy:  supabase functions deploy advent --no-verify-jwt
// Geheimnisse:  supabase secrets set ADVENT_SECRET=<langes-zufälliges-Passwort>   (GMAIL_USER, GMAIL_APP_PASSWORD, ADMIN_EMAILS existieren schon)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-advent-secret' };
const SITE = 'https://raetslio.github.io';
const YEAR = 2026;
const reply = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const subj = (s: string) => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss').replace(/[^\x20-\x7E]/g, '').replace(/[?=]/g, '').replace(/\s+/g, ' ').trim();

const PUZZLES: any[] = [{"type": "text", "title": "Buchstabensalat", "prompt": "Ordne die Buchstaben zu einem Weihnachtswort: M N A T N B A E N U", "answer": ["tannenbaum", "tannenbaum"]}, {"type": "sudoku", "title": "Mini-Sudoku", "prompt": "Fülle das 4×4-Gitter: In jeder Zeile, Spalte und jedem 2×2-Feld steht jede Zahl von 1 bis 4 genau einmal.", "given": [0, 0, 1, 2, 1, 0, 3, 0, 0, 3, 2, 0, 0, 0, 0, 3], "solution": [3, 4, 1, 2, 1, 2, 3, 4, 4, 3, 2, 1, 2, 1, 4, 3]}, {"type": "mauer", "title": "Zahlenmauer", "prompt": "Jeder Stein ist die Summe der zwei Steine direkt darunter. Finde die leeren Zahlen.", "rows": [[54], [29, 25], [17, 12, 13], [9, 8, 4, 9]], "show": [[1], [0, 0], [1, 0, 1], [1, 0, 0, 0]]}, {"type": "choice", "title": "Weihnachts-Quiz", "prompt": "Wie viele Adventssonntage gibt es vor Weihnachten?", "options": ["Zwei", "Drei", "Vier", "Fünf"], "correct": 2}, {"type": "suchsel", "title": "Weihnachts-Suchsel", "prompt": "Finde alle Wörter: Ziehe mit dem Finger über die Buchstaben (waagerecht, senkrecht oder diagonal, auch rückwärts).", "grid": ["KEDESTERNG", "ENAOENGELI", "SCHNEELWEH", "HREEDGIKKG", "AKZGENMNSL", "EEUNLUNMLE", "TRKGGOENBZ", "LZNDERCNHA", "DEITGLAKNM", "MHWZOESDET"], "words": ["KERZE", "STERN", "ENGEL", "SCHNEE", "KUGEL", "GLOCKE"]}, {"type": "text", "title": "Rätsel", "prompt": "Ich habe viele Nadeln, kann aber nicht nähen. Im Dezember stehe ich geschmückt im Wohnzimmer. Wer bin ich?", "answer": ["tannenbaum", "weihnachtsbaum", "tanne"]}, {"type": "text", "title": "Buchstabensalat", "prompt": "Ordne die Buchstaben zu einem Weihnachtswort: C E U K H B L N E", "answer": ["lebkuchen", "lebkuchen"]}, {"type": "sudoku", "title": "Mini-Sudoku", "prompt": "Fülle das 4×4-Gitter: In jeder Zeile, Spalte und jedem 2×2-Feld steht jede Zahl von 1 bis 4 genau einmal.", "given": [0, 0, 0, 0, 1, 4, 0, 3, 4, 1, 0, 0, 3, 0, 4, 0], "solution": [2, 3, 1, 4, 1, 4, 2, 3, 4, 1, 3, 2, 3, 2, 4, 1]}, {"type": "mauer", "title": "Zahlenmauer", "prompt": "Jeder Stein ist die Summe der zwei Steine direkt darunter. Finde die leeren Zahlen.", "rows": [[32], [20, 12], [10, 10, 2], [1, 9, 1, 1]], "show": [[1], [0, 0], [1, 0, 1], [1, 0, 0, 0]]}, {"type": "choice", "title": "Weihnachts-Quiz", "prompt": "Welches Tier zieht im Märchen den Schlitten des Weihnachtsmanns?", "options": ["Pferd", "Rentier", "Esel", "Hirsch"], "correct": 1}, {"type": "suchsel", "title": "Weihnachts-Suchsel", "prompt": "Finde alle Wörter: Ziehe mit dem Finger über die Buchstaben (waagerecht, senkrecht oder diagonal, auch rückwärts).", "grid": ["NIESLSKMTG", "SCHLITTENN", "UMBTUIMTKI", "GIHNREUNHK", "EOOHEFEGEO", "ZIZDNETZEL", "GHRMTLZLKA", "HELEIEEHLU", "BTLLEWNSRS", "NDLWRNMNKA"], "words": ["NIKOLAUS", "RENTIER", "SCHLITTEN", "MUETZE", "STIEFEL"]}, {"type": "text", "title": "Rechenrätsel", "prompt": "Der Weihnachtsmann packt 3 Säcke mit je 9 Geschenken. Wie viele Geschenke sind das insgesamt?", "answer": ["27"]}, {"type": "text", "title": "Buchstabensalat", "prompt": "Ordne die Buchstaben zu einem Weihnachtswort: E F O N K L E C S H C E", "answer": ["schneeflocke", "schneeflocke"]}, {"type": "sudoku", "title": "Mini-Sudoku", "prompt": "Fülle das 4×4-Gitter: In jeder Zeile, Spalte und jedem 2×2-Feld steht jede Zahl von 1 bis 4 genau einmal.", "given": [0, 0, 0, 0, 4, 0, 2, 0, 3, 4, 0, 2, 2, 0, 4, 0], "solution": [1, 2, 3, 4, 4, 3, 2, 1, 3, 4, 1, 2, 2, 1, 4, 3]}, {"type": "mauer", "title": "Zahlenmauer", "prompt": "Jeder Stein ist die Summe der zwei Steine direkt darunter. Finde die leeren Zahlen.", "rows": [[43], [23, 20], [12, 11, 9], [3, 9, 2, 7]], "show": [[1], [0, 0], [1, 0, 1], [1, 0, 0, 0]]}, {"type": "choice", "title": "Weihnachts-Quiz", "prompt": "Aus welcher Stadt stammt der berühmte Christstollen ursprünglich?", "options": ["Dresden", "Hamburg", "München", "Köln"], "correct": 0}, {"type": "suchsel", "title": "Weihnachts-Suchsel", "prompt": "Finde alle Wörter: Ziehe mit dem Finger über die Buchstaben (waagerecht, senkrecht oder diagonal, auch rückwärts).", "grid": ["LESTOLLENE", "NERNSLZSTH", "BZBMLRGDNO", "ETIKAZMMAN", "PERMUNMSNE", "TUELTCDLIR", "EUNTDOHESE", "NHWSLKEELM", "BTMMCIKLNN", "HENZWHLNOL"], "words": ["LEBKUCHEN", "STOLLEN", "ZIMT", "PUNSCH", "MANDELN", "ANIS"]}, {"type": "text", "title": "Rätsel", "prompt": "Ich falle leise vom Himmel, bin kalt und weiß, und aus mir baut man im Winter Männer. Wer bin ich?", "answer": ["schnee"]}, {"type": "text", "title": "Buchstabensalat", "prompt": "Ordne die Buchstaben zu einem Weihnachtswort: L E T E N P A Z C H", "answer": ["plätzchen", "plaetzchen"]}, {"type": "sudoku", "title": "Mini-Sudoku", "prompt": "Fülle das 4×4-Gitter: In jeder Zeile, Spalte und jedem 2×2-Feld steht jede Zahl von 1 bis 4 genau einmal.", "given": [0, 0, 1, 0, 2, 0, 4, 3, 0, 2, 0, 0, 4, 3, 0, 0], "solution": [3, 4, 1, 2, 2, 1, 4, 3, 1, 2, 3, 4, 4, 3, 2, 1]}, {"type": "mauer", "title": "Zahlenmauer", "prompt": "Jeder Stein ist die Summe der zwei Steine direkt darunter. Finde die leeren Zahlen.", "rows": [[33], [13, 20], [4, 9, 11], [2, 2, 7, 4]], "show": [[1], [0, 0], [1, 0, 1], [1, 0, 0, 0]]}, {"type": "choice", "title": "Weihnachts-Quiz", "prompt": "Wann ist Heiligabend?", "options": ["23. Dezember", "24. Dezember", "25. Dezember", "26. Dezember"], "correct": 1}, {"type": "suchsel", "title": "Weihnachts-Suchsel", "prompt": "Finde alle Wörter: Ziehe mit dem Finger über die Buchstaben (waagerecht, senkrecht oder diagonal, auch rückwärts).", "grid": ["WEEWNKKKRM", "LTAGNNKRZD", "IGEZHWWAGE", "CEASBNINEK", "HNDHEGCZSR", "TOVRONHOCI", "ELETDLTBHP", "RRNKONEUEP", "MNTIKBLKNE", "SEBWLELSKR"], "words": ["ADVENT", "KRIPPE", "GESCHENK", "WICHTEL", "LICHTER", "KRANZ"]}, {"type": "finale", "title": "Das große Finale", "prompt": "Löse die fünf Hinweise. Die Anfangsbuchstaben der Lösungen ergeben das Lösungswort.", "word": "STERN", "clues": [{"t": "Weiß, kalt und leise: Sie fällt im Winter vom Himmel.", "a": ["schnee"]}, {"t": "Er steht geschmückt im Wohnzimmer und trägt Kugeln und Lichter.", "a": ["tannenbaum", "weihnachtsbaum", "tanne"]}, {"t": "Sie haben Flügel, Heiligenschein und singen im Himmelschor.", "a": ["engel"]}, {"t": "Es zieht den Schlitten des Weihnachtsmanns durch die Nacht.", "a": ["rentier", "rentiere"]}, {"t": "Er füllt am 6. Dezember die Stiefel mit Süßigkeiten.", "a": ["nikolaus", "sankt nikolaus"]}], "wish": "Du hast alle 24 Türchen geöffnet. Danke, dass du die Adventszeit mit uns gerätselt hast. Wir wünschen dir und deinen Liebsten ein friedliches Weihnachtsfest, Zeit zum Durchatmen und einen guten Start ins neue Jahr.", "sign": "Dein Team von Rätslio?"}];

async function dayId(day: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(Deno.env.get('ADVENT_SECRET') ?? ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`advent-${YEAR}-${day}`)));
  return String(day).padStart(2, '0') + Array.from(sig).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}
const b64u = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
async function unsubSig(email: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(Deno.env.get('ADVENT_SECRET') ?? ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`advent-unsub-${email}`)));
  return Array.from(sig).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
}
async function unsubLink(email: string) { return `${SITE}/advent-stop-${b64u(email)}.${await unsubSig(email)}/`; }
function berlinToday() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date()).map((x) => [x.type, Number(x.value)]));
  return p as { year: number; month: number; day: number };
}
/** Welches Türchen ist heute offen? 0 = noch keines, 24 = alle (ab 24.12. bleibt alles offen) */
function openUntil() {
  const t = berlinToday();
  if (t.year > YEAR || (t.year === YEAR && t.month === 12 && t.day >= 24)) return 24;
  if (t.year === YEAR && t.month === 12) return t.day;
  return t.year > YEAR ? 24 : 0;
}

function mailHtml(name: string, day: number, link: string, unsub: string) {
  const fin = day === 24;
  const hello = name ? `Hallo ${esc(name)},` : 'Hallo,';
  const F = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";
  const gold = '#b0883b', slate = '#3c5a6e', sage = '#4f6b53', ink = '#23272a', muted = '#5c6468';
  const dots = Array.from({ length: 24 }, (_, i) => i + 1).map((n) =>
    `<td style="width:9px;height:9px;border-radius:5px;background:${n === 24 ? (day === 24 ? gold : '#e6d9b8') : n < day ? '#a9bfae' : n === day ? gold : '#dde2df'};font-size:0;line-height:0">&nbsp;</td><td style="width:3px;font-size:0">&nbsp;</td>`).join('');
  const band = fin
    ? `<td style="height:10px;background:#8a6a2a;font-size:0">&nbsp;</td><td style="height:10px;background:#e9d49a;font-size:0">&nbsp;</td><td style="height:10px;background:${gold};font-size:0">&nbsp;</td><td style="height:10px;background:#e9d49a;font-size:0">&nbsp;</td><td style="height:10px;background:#8a6a2a;font-size:0">&nbsp;</td>`
    : `<td width="34%" style="height:10px;background:${slate};font-size:0">&nbsp;</td><td width="32%" style="height:10px;background:${sage};font-size:0">&nbsp;</td><td width="34%" style="height:10px;background:${gold};font-size:0">&nbsp;</td>`;
  const tileBg = fin ? '#b0883b' : '#3c5a6e';
  const tile = `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto 22px"><tr>
    <td style="width:104px;height:124px;border-radius:20px;background:${tileBg};background-image:linear-gradient(155deg,${fin ? '#e9d49a,#b0883b 60%,#8a6a2a' : '#4d6e84,#2f4757'});text-align:center;border:3px solid ${fin ? '#f6ecd0' : '#e9d9ae'}">
      <div style="font-size:15px;line-height:1;color:${fin ? '#fff6dc' : '#e9c46a'};padding-top:4px">&#9733;</div>
      <div style="width:64px;height:64px;line-height:64px;margin:6px auto 0;border-radius:32px;background:${fin ? '#2f4757' : '#fbf3dc'};color:${fin ? '#f6e6b8' : '#2f4757'};font-size:34px;font-weight:800;font-family:${F};border:3px solid ${fin ? '#f6ecd0' : gold}">${day}</div>
      <div style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:${fin ? '#fff6dc' : '#dfe8ee'};font-weight:700;padding-top:7px;font-family:${F}">T&uuml;rchen</div>
    </td></tr></table>`;
  const title = fin ? 'Das letzte Türchen wartet' : `Türchen ${day} ist geöffnet`;
  const lead = fin
    ? 'heute ist Heiligabend, und hinter dem 24. Türchen wartet etwas ganz Besonderes: ein großes Weihnachtsrätsel mit einer kleinen Überraschung von uns. Öffne das goldene Türchen und finde das Lösungswort.'
    : `heute wartet hinter dem ${day}. Türchen ein Weihnachtsrätsel auf dich. Öffne das Türchen und knacke es.`;
  const left = 24 - day;
  const sub = fin ? 'Das große Finale zu Heiligabend' : `Noch ${left} ${left === 1 ? 'Türchen' : 'Türchen'} bis Heiligabend`;
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Rätslio Adventskalender</title></head>
<body style="margin:0;padding:0;background:#eef1f0">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${fin ? 'Heiligabend: Dein goldenes Finale-Türchen ist offen.' : `Türchen ${day} ist offen: Dein Weihnachtsrätsel für heute.`}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f0"><tr><td align="center" style="padding:32px 14px 28px;font-family:${F}">
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 6px"><tr>
    <td style="font-size:42px;line-height:1;font-weight:800;color:${slate};padding-right:10px;letter-spacing:-1px;font-family:${F}">Rätslio</td>
    <td><img src="${SITE}/icons/rl-180.png" width="48" height="48" alt="?" style="display:block;border-radius:12px"></td>
  </tr></table>
  <div style="font-size:14px;letter-spacing:10px;color:${gold};margin:0 0 18px;padding-left:10px">&#10052; &#10022; &#10052; &#10022; &#10052;</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:26px;overflow:hidden;border:1px solid #dde2df">
    <tr><td style="font-size:0;line-height:0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${band}</tr></table></td></tr>
    <tr><td style="padding:32px 34px 30px">
      ${tile}
      <div style="text-align:center;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${fin ? '#8a6a2a' : '#8f6324'};font-weight:700;margin:0 0 10px">Adventskalender ${YEAR}</div>
      <h1 style="margin:0 0 6px;font-size:28px;line-height:1.25;color:${ink};text-align:center">${title}</h1>
      <p style="margin:0 0 24px;font-size:15px;line-height:1.5;color:${muted};text-align:center">${sub}</p>
      <p style="margin:0 0 12px;font-size:17px;line-height:1.65;color:#3f4a53">${hello}</p>
      <p style="margin:0 0 26px;font-size:17px;line-height:1.65;color:#3f4a53">${lead}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="border-radius:16px;background:${fin ? gold : slate}">
        <a href="${link}" style="display:block;color:#ffffff;text-decoration:none;font-size:19px;font-weight:700;padding:17px 24px;border-radius:16px;text-align:center;font-family:${F}">${fin ? '★ Goldenes Türchen öffnen' : `Türchen ${day} öffnen`}</a>
      </td></tr></table>
      <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:26px auto 0"><tr>${dots}</tr></table>
      <div style="border-top:1px solid #dde2df;margin:26px 0 16px"></div>
      <p style="margin:0;font-size:14px;line-height:1.6;color:#7b8590;text-align:center">Der Link gehört nur dir und führt direkt zu diesem Türchen. Spätere Türchen verraten wir noch nicht.<br>Frohe Adventszeit wünscht dir das Team von Rätslio?</p>
      <p style="margin:14px 0 0;font-size:13px;line-height:1.6;color:#8a929a;text-align:center">Du möchtest keine Adventsmails mehr? <a href="${unsub}" style="color:#5c6468;text-decoration:underline">Hier abmelden</a></p>
    </td></tr>
  </table>
  <p style="margin:22px 0 0;font-size:14px;color:#8a929a">Rätslio? &middot; <a href="${SITE}/" style="color:#8a929a">raetslio.github.io</a></p>
</td></tr></table></body></html>`;
}
function mailText(name: string, day: number, link: string, unsub: string) {
  return `${name ? `Hallo ${name},` : 'Hallo,'}\n\nTürchen ${day} im Rätslio?-Adventskalender ist geöffnet. Heute wartet ein besonderes Weihnachtsrätsel auf dich:\n\n${link}\n\nFrohe Adventszeit wünscht dir das Team von Rätslio?\n\nKeine Adventsmails mehr? Hier abmelden: ${unsub}`;
}

async function allUsers(admin: any) {
  const out: { email: string; name: string; id: string; off: boolean }[] = [];
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const us = data?.users ?? [];
    for (const x of us) {
      if (!x.email) continue;
      if (x.banned_until && new Date(x.banned_until).getTime() > Date.now()) continue; // gesperrte Nutzer: keine Mail
      const md = x.user_metadata ?? {};
      out.push({ email: x.email.toLowerCase(), name: String(md.name ?? md.full_name ?? md.display_name ?? ''), id: x.id, off: md.advent_optout === true });
    }
    if (us.length < 200) break;
  }
  return out.sort((a, b) => a.email.localeCompare(b.email));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const b = await req.json().catch(() => ({}));
    const secret = Deno.env.get('ADVENT_SECRET') ?? '';
    if (!secret) return reply({ ok: false, error: 'Nicht eingerichtet.' }, 500);

    if (b.action === 'puzzle') {
      const id = String(b.id ?? '');
      const day = Number(id.slice(0, 2));
      if (!/^\d{2}[0-9a-f]{16}$/.test(id) || day < 1 || day > 24 || id !== (await dayId(day))) return reply({ ok: false, error: 'invalid' });
      if (day > openUntil()) return reply({ ok: false, error: 'early', day });
      return reply({ ok: true, day, open: openUntil(), puzzle: PUZZLES[day - 1] });
    }

    if (b.action === 'unsub') {
      const tk = String(b.t ?? ''), i = tk.lastIndexOf('.');
      let email = '';
      try { email = unb64u(tk.slice(0, i)).toLowerCase(); } catch (_e) { return reply({ ok: false, error: 'invalid' }); }
      if (i < 1 || tk.slice(i + 1) !== (await unsubSig(email))) return reply({ ok: false, error: 'invalid' });
      const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
      const off = b.undo !== true;
      for (let page = 1; page <= 50; page++) {
        const { data } = await admin.auth.admin.listUsers({ page, perPage: 200 });
        const us = data?.users ?? [];
        const u = us.find((x: any) => (x.email ?? '').toLowerCase() === email);
        if (u) { await admin.auth.admin.updateUserById(u.id, { user_metadata: { ...(u.user_metadata ?? {}), advent_optout: off } }); break; }
        if (us.length < 200) break;
      }
      return reply({ ok: true, off });
    }

    if (b.action === 'send') {
      if (req.headers.get('x-advent-secret') !== secret) return reply({ ok: false, error: 'Kein Zugriff.' }, 403);
      const day = Number(b.day ?? openUntil());
      if (!(day >= 1 && day <= 24)) return reply({ ok: true, done: true, note: 'Heute kein Türchen.' });
      const url = Deno.env.get('SUPABASE_URL')!;
      const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
      let list: { email: string; name: string; off?: boolean }[]; const offSet = new Set<string>();
      if (b.only) list = [{ email: String(b.only).toLowerCase(), name: '' }]; // Testmail an eine Adresse
      else {
        const all = await allUsers(admin); all.forEach((u) => { if (u.off) offSet.add(u.email); }); list = all.filter((u) => !u.off);
        for (const a of (Deno.env.get('ADMIN_EMAILS') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)) if (!offSet.has(a) && !list.some((u) => u.email === a)) list.push({ email: a, name: '' });
      }
      const offset = Number(b.offset ?? 0), limit = Math.min(Number(b.limit ?? 40), 80);
      const part = list.slice(offset, offset + limit);
      const gmail = Deno.env.get('GMAIL_USER') ?? '';
      const link = `${SITE}/advent-ID-${await dayId(day)}/`;
      const client = new SMTPClient({ connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: gmail, password: (Deno.env.get('GMAIL_APP_PASSWORD') ?? '').replace(/\s+/g, '') } } });
      let sent = 0, failed = 0;
      try {
        for (const u of part) {
          try {
            const ul = await unsubLink(u.email);
            await client.send({ from: `Raetslio <${gmail}>`, to: u.email, subject: subj(day === 24 ? 'Tuerchen 24: Dein goldenes Weihnachtsraetsel bei Raetslio' : `Tuerchen ${day} ist offen: Dein Weihnachtsraetsel bei Raetslio`), content: mailText(u.name, day, link, ul), html: mailHtml(u.name, day, link, ul), headers: { 'List-Unsubscribe': `<${ul}>` } });
            sent++;
          } catch (e) { failed++; console.error('advent mail', u.email, (e as Error).message); }
        }
      } finally { try { await client.close(); } catch (_e) { /* */ } }
      return reply({ ok: true, day, sent, failed, total: list.length, done: offset + limit >= list.length, next: offset + limit });
    }
    return reply({ ok: false, error: 'Unbekannte Aktion.' }, 400);
  } catch (e) {
    console.error('advent', (e as Error).message);
    return reply({ ok: false, error: 'Unerwarteter Fehler.' }, 500);
  }
});
