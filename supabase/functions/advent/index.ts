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

const PUZZLES: any[] = [{"type": "rl", "title": "Rätslio", "prompt": "Zeichne einen Weg von S nach Z. Dein Zwilling auf der rechten Seite läuft gleichzeitig mit, aber seitenverkehrt: Gehst du nach links, geht er nach rechts. Beide Wege dürfen kein Hindernis (×) treffen, sich nicht kreuzen und nicht über sich selbst laufen. Ziehe mit dem Finger vom Start aus.", "n": 5, "w": 10, "h": 5, "wall": [[1, 1, 0, 1, 0, 0, 0, 1, 1, 1], [0, 0, 1, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 1, 0, 0, 0, 0], [1, 1, 0, 1, 1, 1, 1, 0, 1, 0], [0, 0, 0, 0, 1, 1, 0, 0, 0, 0]], "s1": [0, 4], "g1": [4, 0], "s2": [0, 5], "g2": [4, 9], "solution": [4, 14, 13, 23, 22, 32, 42, 41, 40]}, {"type": "sudoku", "title": "Mini-Sudoku", "prompt": "Fülle das 4×4-Gitter: In jeder Zeile, Spalte und jedem 2×2-Feld steht jede Zahl von 1 bis 4 genau einmal.", "given": [0, 0, 1, 2, 1, 0, 3, 0, 0, 3, 2, 0, 0, 0, 0, 3], "solution": [3, 4, 1, 2, 1, 2, 3, 4, 4, 3, 2, 1, 2, 1, 4, 3]}, {"type": "mauer", "title": "Zahlenmauer", "prompt": "Jeder Stein ist die Summe der zwei Steine direkt darunter. Finde die leeren Zahlen.", "rows": [[54], [29, 25], [17, 12, 13], [9, 8, 4, 9]], "show": [[1], [0, 0], [1, 0, 1], [1, 0, 0, 0]]}, {"type": "suchsel", "title": "Weihnachts-Suchsel", "prompt": "Finde alle Wörter: Ziehe mit dem Finger über die Buchstaben (waagerecht, senkrecht oder diagonal, auch rückwärts).", "grid": ["KEDESTERNG", "ENAOENGELI", "SCHNEELWEH", "HREEDGIKKG", "AKZGENMNSL", "EEUNLUNMLE", "TRKGGOENBZ", "LZNDERCNHA", "DEITGLAKNM", "MHWZOESDET"], "words": ["KERZE", "STERN", "ENGEL", "SCHNEE", "KUGEL", "GLOCKE"]}, {"type": "binoxxo", "title": "Binoxxo", "prompt": "Fülle das Gitter mit X und O: Pro Zeile und Spalte gleich viele X und O, und nie mehr als zwei gleiche direkt nebeneinander oder untereinander.", "given": [-1, -1, 1, -1, 0, 1, -1, 1, 0, -1, 1, 1, -1, -1, 1, -1, -1, 0, -1, -1, 0, 1, -1, 1, 1, -1, -1, 0, 1, 0, 1, 0, -1, 1, -1, 0], "solution": [0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 0]}, {"type": "magic", "title": "Magisches Quadrat", "prompt": "Trage die Zahlen 1 bis 9 so ein, dass jede Zeile, jede Spalte und beide Diagonalen die Summe 15 ergeben. Jede Zahl kommt genau einmal vor.", "given": [0, 1, 0, 7, 0, 3, 0, 0, 0]}, {"type": "rl", "title": "Rätslio", "prompt": "Zeichne einen Weg von S nach Z. Dein Zwilling auf der rechten Seite läuft gleichzeitig mit, aber seitenverkehrt: Gehst du nach links, geht er nach rechts. Beide Wege dürfen kein Hindernis (×) treffen, sich nicht kreuzen und nicht über sich selbst laufen. Ziehe mit dem Finger vom Start aus.", "n": 5, "w": 10, "h": 5, "wall": [[0, 0, 0, 0, 0, 0, 0, 0, 1, 0], [0, 0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 1, 1, 1], [0, 0, 0, 0, 1, 1, 0, 0, 0, 0], [0, 1, 0, 1, 0, 1, 1, 0, 1, 0]], "s1": [1, 1], "g1": [4, 2], "s2": [1, 8], "g2": [4, 7], "solution": [11, 12, 2, 3, 4, 14, 24, 23, 33, 32, 42]}, {"type": "sudoku", "title": "Mini-Sudoku", "prompt": "Fülle das 4×4-Gitter: In jeder Zeile, Spalte und jedem 2×2-Feld steht jede Zahl von 1 bis 4 genau einmal.", "given": [0, 0, 0, 0, 1, 4, 0, 3, 4, 1, 0, 0, 3, 0, 4, 0], "solution": [2, 3, 1, 4, 1, 4, 2, 3, 4, 1, 3, 2, 3, 2, 4, 1]}, {"type": "mauer", "title": "Zahlenmauer", "prompt": "Jeder Stein ist die Summe der zwei Steine direkt darunter. Finde die leeren Zahlen.", "rows": [[32], [20, 12], [10, 10, 2], [1, 9, 1, 1]], "show": [[1], [0, 0], [1, 0, 1], [1, 0, 0, 0]]}, {"type": "suchsel", "title": "Weihnachts-Suchsel", "prompt": "Finde alle Wörter: Ziehe mit dem Finger über die Buchstaben (waagerecht, senkrecht oder diagonal, auch rückwärts).", "grid": ["NIESLSKMTG", "SCHLITTENN", "UMBTUIMTKI", "GIHNREUNHK", "EOOHEFEGEO", "ZIZDNETZEL", "GHRMTLZLKA", "HELEIEEHLU", "BTLLEWNSRS", "NDLWRNMNKA"], "words": ["NIKOLAUS", "RENTIER", "SCHLITTEN", "MUETZE", "STIEFEL"]}, {"type": "binoxxo", "title": "Binoxxo", "prompt": "Fülle das Gitter mit X und O: Pro Zeile und Spalte gleich viele X und O, und nie mehr als zwei gleiche direkt nebeneinander oder untereinander.", "given": [0, -1, 1, -1, -1, -1, 0, 1, 1, 0, -1, 1, -1, 0, -1, -1, -1, 0, 0, -1, -1, 1, 0, -1, -1, -1, -1, -1, 1, -1, 1, -1, -1, 1, -1, 0], "solution": [0, 0, 1, 0, 1, 1, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 0]}, {"type": "magic", "title": "Magisches Quadrat", "prompt": "Trage die Zahlen 1 bis 9 so ein, dass jede Zeile, jede Spalte und beide Diagonalen die Summe 15 ergeben. Jede Zahl kommt genau einmal vor.", "given": [8, 3, 0, 0, 0, 0, 0, 7, 0]}, {"type": "rl", "title": "Rätslio", "prompt": "Zeichne einen Weg von S nach Z. Dein Zwilling auf der rechten Seite läuft gleichzeitig mit, aber seitenverkehrt: Gehst du nach links, geht er nach rechts. Beide Wege dürfen kein Hindernis (×) treffen, sich nicht kreuzen und nicht über sich selbst laufen. Ziehe mit dem Finger vom Start aus.", "n": 6, "w": 12, "h": 6, "wall": [[1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], [0, 1, 0, 1, 1, 0, 0, 0, 1, 0, 0, 0], [0, 0, 0, 0, 0, 1, 1, 0, 1, 0, 0, 0], [0, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1]], "s1": [3, 3], "g1": [0, 1], "s2": [3, 8], "g2": [0, 10], "solution": [39, 51, 63, 62, 61, 49, 48, 36, 24, 25, 26, 14, 2, 1]}, {"type": "sudoku", "title": "Mini-Sudoku", "prompt": "Fülle das 4×4-Gitter: In jeder Zeile, Spalte und jedem 2×2-Feld steht jede Zahl von 1 bis 4 genau einmal.", "given": [0, 0, 0, 0, 4, 0, 2, 0, 3, 4, 0, 2, 2, 0, 4, 0], "solution": [1, 2, 3, 4, 4, 3, 2, 1, 3, 4, 1, 2, 2, 1, 4, 3]}, {"type": "mauer", "title": "Zahlenmauer", "prompt": "Jeder Stein ist die Summe der zwei Steine direkt darunter. Finde die leeren Zahlen.", "rows": [[43], [23, 20], [12, 11, 9], [3, 9, 2, 7]], "show": [[1], [0, 0], [1, 0, 1], [1, 0, 0, 0]]}, {"type": "suchsel", "title": "Weihnachts-Suchsel", "prompt": "Finde alle Wörter: Ziehe mit dem Finger über die Buchstaben (waagerecht, senkrecht oder diagonal, auch rückwärts).", "grid": ["LESTOLLENE", "NERNSLZSTH", "BZBMLRGDNO", "ETIKAZMMAN", "PERMUNMSNE", "TUELTCDLIR", "EUNTDOHESE", "NHWSLKEELM", "BTMMCIKLNN", "HENZWHLNOL"], "words": ["LEBKUCHEN", "STOLLEN", "ZIMT", "PUNSCH", "MANDELN", "ANIS"]}, {"type": "binoxxo", "title": "Binoxxo", "prompt": "Fülle das Gitter mit X und O: Pro Zeile und Spalte gleich viele X und O, und nie mehr als zwei gleiche direkt nebeneinander oder untereinander.", "given": [-1, -1, -1, 1, -1, 1, 0, -1, 0, -1, -1, 0, -1, -1, -1, -1, 1, -1, -1, 1, 1, 0, -1, -1, -1, -1, -1, 1, 1, 0, 1, 0, 1, 0, -1, -1], "solution": [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1]}, {"type": "magic", "title": "Magisches Quadrat", "prompt": "Trage die Zahlen 1 bis 9 so ein, dass jede Zeile, jede Spalte und beide Diagonalen die Summe 15 ergeben. Jede Zahl kommt genau einmal vor.", "given": [4, 9, 0, 3, 0, 7, 0, 0, 0]}, {"type": "rl", "title": "Rätslio", "prompt": "Zeichne einen Weg von S nach Z. Dein Zwilling auf der rechten Seite läuft gleichzeitig mit, aber seitenverkehrt: Gehst du nach links, geht er nach rechts. Beide Wege dürfen kein Hindernis (×) treffen, sich nicht kreuzen und nicht über sich selbst laufen. Ziehe mit dem Finger vom Start aus.", "n": 6, "w": 12, "h": 6, "wall": [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 1, 1], [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]], "s1": [0, 3], "g1": [5, 3], "s2": [0, 8], "g2": [5, 8], "solution": [3, 4, 16, 28, 29, 41, 53, 65, 64, 63]}, {"type": "sudoku", "title": "Mini-Sudoku", "prompt": "Fülle das 4×4-Gitter: In jeder Zeile, Spalte und jedem 2×2-Feld steht jede Zahl von 1 bis 4 genau einmal.", "given": [0, 0, 1, 0, 2, 0, 4, 3, 0, 2, 0, 0, 4, 3, 0, 0], "solution": [3, 4, 1, 2, 2, 1, 4, 3, 1, 2, 3, 4, 4, 3, 2, 1]}, {"type": "mauer", "title": "Zahlenmauer", "prompt": "Jeder Stein ist die Summe der zwei Steine direkt darunter. Finde die leeren Zahlen.", "rows": [[33], [13, 20], [4, 9, 11], [2, 2, 7, 4]], "show": [[1], [0, 0], [1, 0, 1], [1, 0, 0, 0]]}, {"type": "rl", "title": "Rätslio", "prompt": "Zeichne einen Weg von S nach Z. Dein Zwilling auf der rechten Seite läuft gleichzeitig mit, aber seitenverkehrt: Gehst du nach links, geht er nach rechts. Beide Wege dürfen kein Hindernis (×) treffen, sich nicht kreuzen und nicht über sich selbst laufen. Ziehe mit dem Finger vom Start aus.", "n": 8, "w": 16, "h": 8, "wall": [[0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0], [1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1], [0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0]], "s1": [0, 4], "g1": [5, 7], "s2": [0, 11], "g2": [5, 8], "solution": [4, 5, 21, 37, 36, 35, 51, 67, 83, 84, 85, 69, 70, 71, 87]}, {"type": "binoxxo", "title": "Binoxxo", "prompt": "Fülle das Gitter mit X und O: Pro Zeile und Spalte gleich viele X und O, und nie mehr als zwei gleiche direkt nebeneinander oder untereinander.", "given": [-1, -1, -1, -1, -1, -1, 1, -1, 0, -1, 1, -1, -1, -1, 1, 1, -1, -1, -1, 1, -1, -1, 1, -1, -1, -1, 1, -1, -1, 1, 1, -1, 1, 1, -1, 0], "solution": [0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 1, 1, 0, 0]}, {"type": "rl", "title": "Rätslio", "prompt": "Zeichne einen Weg von S nach Z. Dein Zwilling auf der rechten Seite läuft gleichzeitig mit, aber seitenverkehrt: Gehst du nach links, geht er nach rechts. Beide Wege dürfen kein Hindernis (×) treffen, sich nicht kreuzen und nicht über sich selbst laufen. Ziehe mit dem Finger vom Start aus.", "n": 12, "w": 24, "h": 12, "wall": [[0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0], [0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0], [0, 0, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0], [0, 1, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1, 0], [0, 0, 0, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 0, 0, 0], [0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1], [0, 0, 0, 0, 0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0], [0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1], [0, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 1, 1, 0, 0, 0, 1, 0, 0, 1, 0], [0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0], [0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0]], "s1": [1, 4], "g1": [9, 0], "s2": [1, 19], "g2": [9, 23], "solution": [28, 29, 30, 6, 7, 8, 9, 10, 11, 35, 59, 58, 82, 81, 105, 129, 128, 127, 126, 125, 101, 77, 76, 75, 51, 50, 49, 48, 72, 96, 97, 121, 145, 146, 170, 171, 172, 173, 197, 198, 199, 175, 176, 177, 178, 179, 203, 227, 226, 225, 224, 248, 247, 246, 270, 269, 268, 244, 220, 219, 218, 217, 216], "wish": "Du hast alle 24 Türchen geöffnet. Danke fürs Miträtseln in der Adventszeit. Frohe Weihnachten, Zeit zum Durchatmen und einen guten Start ins neue Jahr.", "sign": "Frohe Weihnachten!"}];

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
    <td align="center" valign="middle" style="width:104px;height:104px;border-radius:24px;background:${tileBg};background-image:linear-gradient(155deg,${fin ? '#e9d49a,#b0883b 60%,#8a6a2a' : '#4d6e84,#2f4757'});text-align:center;border:3px solid ${fin ? '#f6ecd0' : '#e9d9ae'}">
      <div style="width:64px;height:64px;line-height:64px;margin:0 auto;border-radius:32px;background:${fin ? '#2f4757' : '#fbf3dc'};color:${fin ? '#f6e6b8' : '#2f4757'};font-size:34px;font-weight:800;font-family:${F};border:3px solid ${fin ? '#f6ecd0' : gold}">${day}</div>
    </td></tr></table>`;
  const title = `Türchen ${day} ist geöffnet`;
  const lead = fin
    ? 'heute ist Heiligabend, und hinter dem 24. Türchen wartet ein besonders großes und schweres Rätslio. Öffne das goldene Türchen und knacke es.'
    : 'hier kommt dein heutiges Rätslio?-Adventskalender Türchen.';
  const left = 24 - day;
  const sub = fin ? 'Heute ist Heiligabend' : `Noch ${left} ${left === 1 ? 'Türchen' : 'Türchen'} bis Heiligabend`;
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Rätslio Adventskalender</title></head>
<body style="margin:0;padding:0;background:#eef1f0">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${fin ? 'Heiligabend: Dein goldenes Türchen ist offen.' : `Türchen ${day} ist offen: Dein Weihnachtsrätsel für heute.`}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f0"><tr><td align="center" style="padding:32px 14px 28px;font-family:${F}">
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 6px"><tr>
    <td style="font-size:42px;line-height:1;font-weight:800;color:${slate};padding-right:10px;letter-spacing:-1px;font-family:${F}">Rätslio</td>
    <td><img src="${SITE}/icons/rl-180.png" width="48" height="48" alt="?" style="display:block;border-radius:12px"></td>
  </tr></table>
  <div style="height:18px;font-size:0;line-height:0">&nbsp;</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:26px;overflow:hidden;border:1px solid #dde2df">
    <tr><td style="font-size:0;line-height:0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${band}</tr></table></td></tr>
    <tr><td style="padding:32px 34px 30px">
      ${tile}
      <div style="text-align:center;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${fin ? '#8a6a2a' : '#8f6324'};font-weight:700;margin:0 0 10px">Adventskalender ${YEAR}</div>
      <h1 style="margin:0 0 6px;font-size:28px;line-height:1.25;color:${ink};text-align:center">${title}</h1>
      <p style="margin:0 0 24px;font-size:15px;line-height:1.5;color:${muted};text-align:center">${sub}</p>
      <p style="margin:0 0 12px;font-size:17px;line-height:1.65;color:#3f4a53">${hello}</p>
      <p style="margin:0 0 ${day === 1 ? 16 : 26}px;font-size:17px;line-height:1.65;color:#3f4a53">${lead}</p>${day === 1 ? `<p style="margin:0 0 26px;font-size:15px;line-height:1.65;color:#5c6468;background:#f4eedf;border-radius:12px;padding:14px 16px">Du bekommst diese Mail, weil du ein Konto bei Rätslio? hast. Bis Heiligabend wird dir jeden Morgen ein neues Adventskalender Türchen mit einem kleinen Weihnachtsrätsel gesendet. Tippe auf den Knopf, öffne das Türchen und löse das Rätsel. Es gibt 24 Türchen, und hinter dem letzten wartet ein Rätsel. Spätere Türchen bleiben bis zu ihrem Tag geheim. Wenn du keine Mails mehr möchtest, kannst du dich ganz unten abmelden.</p>` : ''}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="border-radius:16px;background:${fin ? gold : slate}">
        <a href="${link}" style="display:block;color:#ffffff;text-decoration:none;font-size:19px;font-weight:700;padding:17px 24px;border-radius:16px;text-align:center;font-family:${F}">${fin ? '★ Goldenes Türchen öffnen' : `Türchen ${day} öffnen`}</a>
      </td></tr></table>
      <table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:26px auto 0"><tr>${dots}</tr></table>
      <div style="border-top:1px solid #dde2df;margin:26px 0 16px"></div>
      <p style="margin:0;font-size:14px;line-height:1.6;color:#7b8590;text-align:center">Der Link gehört nur dir und führt direkt zu diesem Türchen. Spätere Türchen bleiben noch geheim.</p>
      <p style="margin:12px 0 0;font-size:16px;line-height:1.6;color:#7b8590;text-align:center">Frohe Weihnachtszeit!</p>
      <p style="margin:14px 0 0;font-size:13px;line-height:1.6;color:#8a929a;text-align:center">Du möchtest keine Adventsmails mehr? <a href="${unsub}" style="color:#5c6468;text-decoration:underline">Hier abmelden</a></p>
    </td></tr>
  </table>
  <p style="margin:22px 0 0;font-size:14px;color:#8a929a">Rätslio? &middot; <a href="${SITE}/" style="color:#8a929a">raetslio.github.io</a></p>
</td></tr></table></body></html>`;
}
function mailText(name: string, day: number, link: string, unsub: string) {
  return `${name ? `Hallo ${name},` : 'Hallo,'}\n\nhier kommt dein heutiges Rätslio?-Adventskalender Türchen:\n\n${day === 1 ? 'Du bekommst diese Mail, weil du ein Konto bei Rätslio? hast. Bis Heiligabend wird dir jeden Morgen ein neues Adventskalender Türchen mit einem kleinen Weihnachtsrätsel gesendet. Tippe auf den Knopf, öffne das Türchen und löse das Rätsel. Es gibt 24 Türchen, und hinter dem letzten wartet ein Rätsel. Spätere Türchen bleiben bis zu ihrem Tag geheim. Wenn du keine Mails mehr möchtest, kannst du dich ganz unten abmelden.\n\n' : ''}${link}\n\nFrohe Weihnachtszeit!\n\nKeine Adventsmails mehr? Hier abmelden: ${unsub}`;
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
      out.push({ email: x.email.toLowerCase(), name: String(md.display_name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40), id: x.id, off: md.advent_optout === true });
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
      return reply({ ok: true, day, open: openUntil(), puzzle: PUZZLES[day - 1] });
    }

    if (b.action === 'unsub') {
      const tk = String(b.t ?? ''), i = tk.lastIndexOf('.');
      let email = '';
      try { email = unb64u(tk.slice(0, i)).toLowerCase(); } catch (_e) { return reply({ ok: false, error: 'invalid' }); }
      if (i < 1 || tk.slice(i + 1) !== (await unsubSig(email))) return reply({ ok: false, error: 'invalid' });
      const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
      const off = b.undo !== true;
      let hit = false;
      for (let page = 1; page <= 50; page++) {
        const { data, error: le } = await admin.auth.admin.listUsers({ page, perPage: 200 });
        if (le) return reply({ ok: false, error: 'Fehler.' }, 500);
        const us = data?.users ?? [];
        const u = us.find((x: any) => (x.email ?? '').toLowerCase() === email);
        if (u) {
          const { error: ue } = await admin.auth.admin.updateUserById(u.id, { user_metadata: { ...(u.user_metadata ?? {}), advent_optout: off } });
          if (ue) return reply({ ok: false, error: 'Fehler.' }, 500);
          hit = true; break;
        }
        if (us.length < 200) break;
      }
      if (!hit) return reply({ ok: false, error: 'invalid' });
      return reply({ ok: true, off });
    }

    if (b.action === 'send') {
      if (req.headers.get('x-advent-secret') !== secret) return reply({ ok: false, error: 'Kein Zugriff.' }, 403);
      const day = Number(b.day ?? openUntil());
      if (!(day >= 1 && day <= 24)) return reply({ ok: true, done: true, note: 'Heute kein Türchen.' });
      const url = Deno.env.get('SUPABASE_URL')!;
      const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
      let list: { email: string; name: string; id?: string; off?: boolean }[]; const offSet = new Set<string>();
      if (b.only) { // Testmail an eine Adresse (Name aus dem passenden Konto, falls vorhanden)
        const em = String(b.only).toLowerCase();
        const acc = (await allUsers(admin)).find((u) => u.email === em);
        list = [{ email: em, name: '', id: acc?.id }];
      }
      else {
        const all = await allUsers(admin); all.forEach((u) => { if (u.off) offSet.add(u.email); }); list = all.filter((u) => !u.off);
        for (const a of (Deno.env.get('ADMIN_EMAILS') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)) if (!offSet.has(a) && !list.some((u) => u.email === a)) list.push({ email: a, name: '' });
      }
      const offset = Number(b.offset ?? 0), limit = Math.min(Number(b.limit ?? 40), 80);
      const part = list.slice(offset, offset + limit);
      // Anzeigename: der auf der Website gewählte (Auth-Feld display_name; Ersatz: Tabelle user_data, Schlüssel 'profile')
      const ids = part.map((u) => u.id).filter(Boolean) as string[];
      if (ids.length) {
        const { data: prof } = await admin.from('user_data').select('user_id,v').eq('k', 'profile').in('user_id', ids);
        const nm = new Map<string, string>((prof ?? []).map((r: any) => [r.user_id, String(r?.v?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)]));
        for (const u of part) if (u.id && !u.name) u.name = nm.get(u.id) ?? '';
      }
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
