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

const PUZZLES: any[] = [{"type": "text", "title": "Buchstabensalat", "prompt": "Ordne die Buchstaben zu einem Weihnachtswort: M N A T N B A E N U", "answer": ["tannenbaum", "tannenbaum"]}, {"type": "sudoku", "title": "Mini-Sudoku", "prompt": "Fülle das 4×4-Gitter: In jeder Zeile, Spalte und jedem 2×2-Feld steht jede Zahl von 1 bis 4 genau einmal.", "given": [0, 0, 1, 2, 1, 0, 3, 0, 0, 3, 2, 0, 0, 0, 0, 3], "solution": [3, 4, 1, 2, 1, 2, 3, 4, 4, 3, 2, 1, 2, 1, 4, 3]}, {"type": "mauer", "title": "Zahlenmauer", "prompt": "Jeder Stein ist die Summe der zwei Steine direkt darunter. Finde die leeren Zahlen.", "rows": [[54], [29, 25], [17, 12, 13], [9, 8, 4, 9]], "show": [[1], [0, 0], [1, 0, 1], [1, 0, 0, 0]]}, {"type": "choice", "title": "Weihnachts-Quiz", "prompt": "Wie viele Adventssonntage gibt es vor Weihnachten?", "options": ["Zwei", "Drei", "Vier", "Fünf"], "correct": 2}, {"type": "suchsel", "title": "Weihnachts-Suchsel", "prompt": "Finde alle Wörter: Ziehe mit dem Finger über die Buchstaben (waagerecht, senkrecht oder diagonal, auch rückwärts).", "grid": ["KEDESTERNG", "ENAOENGELI", "SCHNEELWEH", "HREEDGIKKG", "AKZGENMNSL", "EEUNLUNMLE", "TRKGGOENBZ", "LZNDERCNHA", "DEITGLAKNM", "MHWZOESDET"], "words": ["KERZE", "STERN", "ENGEL", "SCHNEE", "KUGEL", "GLOCKE"]}, {"type": "text", "title": "Rätsel", "prompt": "Ich habe viele Nadeln, kann aber nicht nähen. Im Dezember stehe ich geschmückt im Wohnzimmer. Wer bin ich?", "answer": ["tannenbaum", "weihnachtsbaum", "tanne"]}, {"type": "text", "title": "Buchstabensalat", "prompt": "Ordne die Buchstaben zu einem Weihnachtswort: C E U K H B L N E", "answer": ["lebkuchen", "lebkuchen"]}, {"type": "sudoku", "title": "Mini-Sudoku", "prompt": "Fülle das 4×4-Gitter: In jeder Zeile, Spalte und jedem 2×2-Feld steht jede Zahl von 1 bis 4 genau einmal.", "given": [0, 0, 0, 0, 1, 4, 0, 3, 4, 1, 0, 0, 3, 0, 4, 0], "solution": [2, 3, 1, 4, 1, 4, 2, 3, 4, 1, 3, 2, 3, 2, 4, 1]}, {"type": "mauer", "title": "Zahlenmauer", "prompt": "Jeder Stein ist die Summe der zwei Steine direkt darunter. Finde die leeren Zahlen.", "rows": [[32], [20, 12], [10, 10, 2], [1, 9, 1, 1]], "show": [[1], [0, 0], [1, 0, 1], [1, 0, 0, 0]]}, {"type": "choice", "title": "Weihnachts-Quiz", "prompt": "Welches Tier zieht im Märchen den Schlitten des Weihnachtsmanns?", "options": ["Pferd", "Rentier", "Esel", "Hirsch"], "correct": 1}, {"type": "suchsel", "title": "Weihnachts-Suchsel", "prompt": "Finde alle Wörter: Ziehe mit dem Finger über die Buchstaben (waagerecht, senkrecht oder diagonal, auch rückwärts).", "grid": ["NIESLSKMTG", "SCHLITTENN", "UMBTUIMTKI", "GIHNREUNHK", "EOOHEFEGEO", "ZIZDNETZEL", "GHRMTLZLKA", "HELEIEEHLU", "BTLLEWNSRS", "NDLWRNMNKA"], "words": ["NIKOLAUS", "RENTIER", "SCHLITTEN", "MUETZE", "STIEFEL"]}, {"type": "text", "title": "Rechenrätsel", "prompt": "Der Weihnachtsmann packt 3 Säcke mit je 9 Geschenken. Wie viele Geschenke sind das insgesamt?", "answer": ["27"]}, {"type": "text", "title": "Buchstabensalat", "prompt": "Ordne die Buchstaben zu einem Weihnachtswort: E F O N K L E C S H C E", "answer": ["schneeflocke", "schneeflocke"]}, {"type": "sudoku", "title": "Mini-Sudoku", "prompt": "Fülle das 4×4-Gitter: In jeder Zeile, Spalte und jedem 2×2-Feld steht jede Zahl von 1 bis 4 genau einmal.", "given": [0, 0, 0, 0, 4, 0, 2, 0, 3, 4, 0, 2, 2, 0, 4, 0], "solution": [1, 2, 3, 4, 4, 3, 2, 1, 3, 4, 1, 2, 2, 1, 4, 3]}, {"type": "mauer", "title": "Zahlenmauer", "prompt": "Jeder Stein ist die Summe der zwei Steine direkt darunter. Finde die leeren Zahlen.", "rows": [[43], [23, 20], [12, 11, 9], [3, 9, 2, 7]], "show": [[1], [0, 0], [1, 0, 1], [1, 0, 0, 0]]}, {"type": "choice", "title": "Weihnachts-Quiz", "prompt": "Aus welcher Stadt stammt der berühmte Christstollen ursprünglich?", "options": ["Dresden", "Hamburg", "München", "Köln"], "correct": 0}, {"type": "suchsel", "title": "Weihnachts-Suchsel", "prompt": "Finde alle Wörter: Ziehe mit dem Finger über die Buchstaben (waagerecht, senkrecht oder diagonal, auch rückwärts).", "grid": ["LESTOLLENE", "NERNSLZSTH", "BZBMLRGDNO", "ETIKAZMMAN", "PERMUNMSNE", "TUELTCDLIR", "EUNTDOHESE", "NHWSLKEELM", "BTMMCIKLNN", "HENZWHLNOL"], "words": ["LEBKUCHEN", "STOLLEN", "ZIMT", "PUNSCH", "MANDELN", "ANIS"]}, {"type": "text", "title": "Rätsel", "prompt": "Ich falle leise vom Himmel, bin kalt und weiß, und aus mir baut man im Winter Männer. Wer bin ich?", "answer": ["schnee"]}, {"type": "text", "title": "Buchstabensalat", "prompt": "Ordne die Buchstaben zu einem Weihnachtswort: L E T E N P A Z C H", "answer": ["plätzchen", "plaetzchen"]}, {"type": "sudoku", "title": "Mini-Sudoku", "prompt": "Fülle das 4×4-Gitter: In jeder Zeile, Spalte und jedem 2×2-Feld steht jede Zahl von 1 bis 4 genau einmal.", "given": [0, 0, 1, 0, 2, 0, 4, 3, 0, 2, 0, 0, 4, 3, 0, 0], "solution": [3, 4, 1, 2, 2, 1, 4, 3, 1, 2, 3, 4, 4, 3, 2, 1]}, {"type": "mauer", "title": "Zahlenmauer", "prompt": "Jeder Stein ist die Summe der zwei Steine direkt darunter. Finde die leeren Zahlen.", "rows": [[33], [13, 20], [4, 9, 11], [2, 2, 7, 4]], "show": [[1], [0, 0], [1, 0, 1], [1, 0, 0, 0]]}, {"type": "choice", "title": "Weihnachts-Quiz", "prompt": "Wann ist Heiligabend?", "options": ["23. Dezember", "24. Dezember", "25. Dezember", "26. Dezember"], "correct": 1}, {"type": "suchsel", "title": "Weihnachts-Suchsel", "prompt": "Finde alle Wörter: Ziehe mit dem Finger über die Buchstaben (waagerecht, senkrecht oder diagonal, auch rückwärts).", "grid": ["WEEWNKKKRM", "LTAGNNKRZD", "IGEZHWWAGE", "CEASBNINEK", "HNDHEGCZSR", "TOVRONHOCI", "ELETDLTBHP", "RRNKONEUEP", "MNTIKBLKNE", "SEBWLELSKR"], "words": ["ADVENT", "KRIPPE", "GESCHENK", "WICHTEL", "LICHTER", "KRANZ"]}, {"type": "text", "title": "Rechenrätsel", "prompt": "24 Plätzchen werden gleichmäßig auf 6 Teller verteilt. Dann isst jeder Teller-Gast 1 Plätzchen. Wie viele Plätzchen bleiben übrig?", "answer": ["18"]}];

async function dayId(day: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(Deno.env.get('ADVENT_SECRET') ?? ''), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`advent-${YEAR}-${day}`)));
  return String(day).padStart(2, '0') + Array.from(sig).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}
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

function mailHtml(name: string, day: number, link: string) {
  const hello = name ? `Hallo ${esc(name)},` : 'Hallo,';
  const dots = Array.from({ length: 24 }, (_, i) => i + 1).map((n) =>
    `<td style="width:11px;height:11px;border-radius:6px;background:${n < day ? '#c7d6c9' : n === day ? '#b8892f' : '#e3e8ee'};font-size:0;line-height:0">&nbsp;</td><td style="width:4px;font-size:0">&nbsp;</td>`).join('');
  return `<!doctype html><html lang="de"><body style="margin:0;padding:0;background:#e9edf2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9edf2"><tr><td align="center" style="padding:36px 14px 28px;font-family:-apple-system,'Segoe UI',Arial,sans-serif">
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 26px"><tr>
    <td style="font-size:44px;line-height:1;font-weight:800;color:#3c5a6e;padding-right:10px;letter-spacing:-1px">Rätslio</td>
    <td><img src="${SITE}/icons/rl-180.png" width="50" height="50" alt="?" style="display:block;border-radius:12px"></td>
  </tr></table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:26px;overflow:hidden">
    <tr><td style="font-size:0;line-height:0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="height:10px;background:#8f3a32;font-size:0">&nbsp;</td><td style="height:10px;background:#3f6e49;font-size:0">&nbsp;</td><td style="height:10px;background:#b8892f;font-size:0">&nbsp;</td><td style="height:10px;background:#3f6e49;font-size:0">&nbsp;</td><td style="height:10px;background:#8f3a32;font-size:0">&nbsp;</td></tr></table></td></tr>
    <tr><td style="padding:34px 34px 30px">
    <div style="font-size:13px;letter-spacing:1.6px;text-transform:uppercase;color:#8f6324;font-weight:700;margin:0 0 14px">❄ &nbsp;Adventskalender ${YEAR}</div>
    <h1 style="margin:0 0 20px;font-size:28px;line-height:1.25;color:#3a4b5a">Türchen ${day} ist geöffnet</h1>
    <p style="margin:0 0 14px;font-size:17px;line-height:1.65;color:#3f4a53">${hello}</p>
    <p style="margin:0 0 22px;font-size:17px;line-height:1.65;color:#3f4a53">heute wartet hinter dem ${day}. Türchen ein besonderes Weihnachtsrätsel auf dich. Öffne das Türchen und knacke es.</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 26px;background:#f6f2ee;border-left:4px solid #b8892f;border-radius:6px"><tr><td style="padding:18px 20px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td style="width:64px;height:64px;border-radius:18px;background:#3f6e49;color:#ffffff;text-align:center;font-size:32px;font-weight:800;font-family:-apple-system,'Segoe UI',Arial,sans-serif">${day}</td>
        <td style="padding-left:16px;font-size:16px;line-height:1.5;color:#4a4a48"><b style="color:#3a4b5a">Dein Rätsel für heute</b><br>noch ${24 - day} ${24 - day === 1 ? 'Türchen' : 'Türchen'} bis Heiligabend</td>
      </tr></table>
    </td></tr></table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
      <a href="${link}" style="display:block;background:#44596b;color:#ffffff;text-decoration:none;font-size:19px;font-weight:700;padding:18px 24px;border-radius:18px;text-align:center">Türchen ${day} öffnen</a>
    </td></tr></table>
    <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:26px auto 0"><tr>${dots}</tr></table>
    <div style="border-top:2px solid #e3e8ee;margin:28px 0 18px"></div>
    <p style="margin:0;font-size:15px;line-height:1.6;color:#7b8590">Der Link gehört nur dir und führt direkt zu diesem Türchen. Später geöffnete Türchen verraten wir noch nicht. Frohe Adventszeit wünscht dir das Team von Rätslio?</p>
  </td></tr></table>
  <p style="margin:26px 0 0;font-size:15px;color:#8a929a">Rätslio?</p>
</td></tr></table></body></html>`;
}
function mailText(name: string, day: number, link: string) {
  return `${name ? `Hallo ${name},` : 'Hallo,'}\n\nTürchen ${day} im Rätslio?-Adventskalender ist geöffnet. Heute wartet ein besonderes Weihnachtsrätsel auf dich:\n\n${link}\n\nFrohe Adventszeit wünscht dir das Team von Rätslio?`;
}

async function allUsers(admin: any) {
  const out: { email: string; name: string }[] = [];
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const us = data?.users ?? [];
    for (const x of us) {
      if (!x.email) continue;
      if (x.banned_until && new Date(x.banned_until).getTime() > Date.now()) continue; // gesperrte Nutzer: keine Mail
      const md = x.user_metadata ?? {};
      out.push({ email: x.email.toLowerCase(), name: String(md.name ?? md.full_name ?? md.display_name ?? '') });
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

    if (b.action === 'send') {
      if (req.headers.get('x-advent-secret') !== secret) return reply({ ok: false, error: 'Kein Zugriff.' }, 403);
      const day = Number(b.day ?? openUntil());
      if (!(day >= 1 && day <= 24)) return reply({ ok: true, done: true, note: 'Heute kein Türchen.' });
      const url = Deno.env.get('SUPABASE_URL')!;
      const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
      let list: { email: string; name: string }[];
      if (b.only) list = [{ email: String(b.only).toLowerCase(), name: '' }]; // Testmail an eine Adresse
      else {
        list = await allUsers(admin);
        for (const a of (Deno.env.get('ADMIN_EMAILS') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)) if (!list.some((u) => u.email === a)) list.push({ email: a, name: '' });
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
            await client.send({ from: `Raetslio <${gmail}>`, to: u.email, subject: subj(`Tuerchen ${day} ist offen: Dein Weihnachtsraetsel bei Raetslio`), content: mailText(u.name, day, link), html: mailHtml(u.name, day, link) });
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
