// Supabase Edge Function: support-chat (KI-Support "Pünktchen" im Hilfe-Bereich).
// Nutzt Google AI Studio (Secret GEMINI_API_KEY, wie suchsel-woerter). Modelle: SUPPORT_MODEL (Komma-getrennt), sonst
// GEMINI_MODEL, sonst "gemini-3.5-flash-lite,gemma-4-26b-a4b-it": das erste ist die Wahl, die weiteren springen bei Fehlern ein.
// Kann die KI nicht weiterhelfen, setzt sie weiterleiten=true. Die App schickt dann dieselbe Nachricht wie das Support-Formular (Funktion support).
// Tageslimits gegen Missbrauch (Tabelle support_chat_usage, supabase/support_chat.sql): je angemeldetem Nutzer, je Gerät/Netz ohne Anmeldung und insgesamt.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { REGELN, WISSEN } from './wissen.ts';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const reply = (b: unknown) => new Response(JSON.stringify(b), { headers: { ...CORS, 'Content-Type': 'application/json' } });
const LIM_USER = 60, LIM_ANON = 25, LIM_ALL = 900;

async function sha(t: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: u, error: ue } = await asUser.auth.getUser();
    const authed = !ue && !!u?.user?.id;

    const body = await req.json().catch(() => ({}));
    const raw = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
    const msgs = raw.map((m: any) => ({ role: m?.role === 'assistant' ? 'model' : 'user', text: String(m?.content ?? '').trim().slice(0, 1000) })).filter((m: any) => m.text);
    if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return reply({ ok: false, error: 'Bitte schreibe eine Nachricht.' });

    const key = Deno.env.get('GEMINI_API_KEY');
    if (!key) return reply({ ok: false, error: 'Der KI-Support ist noch nicht eingerichtet. Du kannst dem Support direkt schreiben.' });

    // Tageslimits
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const day = new Date().toISOString().slice(0, 10);
    const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unbekannt';
    const who = authed ? 'u:' + u.user!.id : 'ip:' + await sha(ip);
    for (const [k, lim] of [[who, authed ? LIM_USER : LIM_ANON], ['alle', LIM_ALL]] as [string, number][]) {
      const { data: row } = await admin.from('support_chat_usage').select('n').eq('k', k).eq('day', day).maybeSingle();
      const n = Number(row?.n ?? 0);
      if (n >= lim) return reply({ ok: false, error: k === 'alle' ? 'Der KI-Support ist heute stark ausgelastet. Bitte schreibe dem Support direkt oder versuche es morgen erneut.' : 'Du hast heute viele Nachrichten geschrieben. Bitte schreibe dem Support direkt oder versuche es morgen erneut.' });
      await admin.from('support_chat_usage').upsert({ k, day, n: n + 1 });
    }

    const models = (Deno.env.get('SUPPORT_MODEL') || Deno.env.get('GEMINI_MODEL') || 'gemini-3.5-flash-lite,gemma-4-26b-a4b-it').split(',').map((m) => m.trim()).filter(Boolean);
    // Regeln und Wissen stehen im ersten Beitrag (funktioniert bei Gemini und Gemma gleich).
    const contents = [{ role: 'user', parts: [{ text: REGELN + '\n\nWISSEN:\n' + WISSEN + '\n\nAb jetzt beginnt das Gespräch mit dem Nutzer.' }] }, { role: 'model', parts: [{ text: '{"antwort":"Verstanden.","weiterleiten":false,"zusammenfassung":""}' }] },
      ...msgs.map((m: any) => ({ role: m.role, parts: [{ text: m.text }] }))];
    let text = '', lastStatus = 0;
    for (const model of models) {
      try {
        const x = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST', signal: AbortSignal.timeout(25000),
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ contents, generationConfig: { temperature: 0.3, maxOutputTokens: 700, thinkingConfig: { thinkingLevel: 'minimal' }, ...(model.startsWith('gemini') ? { responseMimeType: 'application/json' } : {}) } }),
        });
        if (!x.ok) { lastStatus = x.status; console.error('support-chat', model, x.status, (await x.text()).slice(0, 300)); continue; }
        const j = await x.json();
        text = String((j.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join(' '));
        if (text.trim()) break;
      } catch (e) { console.error('support-chat', model, (e as Error).message); }
    }
    if (!text.trim()) return reply({ ok: false, error: lastStatus === 429 || lastStatus === 503 ? 'Die KI ist gerade ausgelastet. Bitte versuche es gleich noch einmal oder schreibe dem Support direkt.' : 'Die KI hat nicht geantwortet. Bitte versuche es erneut oder schreibe dem Support direkt.' });

    let antwort = '', weiter = false, zus = '';
    const a = text.indexOf('{'), b = text.lastIndexOf('}');
    try {
      const o = JSON.parse(text.slice(a, b + 1));
      antwort = String(o.antwort ?? '').trim(); weiter = o.weiterleiten === true; zus = String(o.zusammenfassung ?? '').trim();
    } catch {
      // Keine saubere JSON-Antwort: Text trotzdem verwenden (ohne Code-Zäune), statt unnötig an den Support zu leiten.
      const m = text.match(/"antwort"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      antwort = (m ? m[1].replace(/\\n/g, '\n').replace(/\\"/g, '"') : text.replace(/```(?:json)?/g, '').replace(/[{}]/g, '').trim());
      weiter = /"weiterleiten"\s*:\s*true/.test(text);
    }
    if (!antwort) { antwort = 'Da bin ich nicht sicher. Ich schreibe dem Support, damit er dir weiterhilft.'; weiter = true; }
    return reply({ ok: true, antwort: antwort.slice(0, 1500), weiterleiten: weiter, zusammenfassung: zus.slice(0, 400) });
  } catch (e) {
    console.error(e);
    return reply({ ok: false, error: 'Das hat nicht geklappt. Bitte versuche es erneut.' });
  }
});
