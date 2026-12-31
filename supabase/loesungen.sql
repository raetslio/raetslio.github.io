-- Lösungen zu Rätselblättern (/loesen). Im SQL-Editor von Supabase ausführen (auch wenn die ältere Fassung schon lief: wird umgestellt).
-- Gespeichert werden nur kompakte Rätseldaten (wenige KB), nicht mehr das fertige Blatt als SVG. Das Lösungsblatt zeichnet der Browser.
-- Einträge (QR-Code und Kurzcode) gelten 12 Monate, danach werden sie gelöscht.
-- Nur SQL, keine Edge-Funktion: Zugriff ausschließlich über die zwei Funktionen unten (Tabelle selbst ist gesperrt).
create table if not exists public.loesungen (
  id text primary key check (id ~ '^[2-9A-HJ-NP-Za-km-z]{8}$'),
  daten jsonb,
  ablauf date not null,
  expires_at timestamptz not null,
  owner uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
-- Umstellung von der älteren Fassung (SVG-Blätter): alte Einträge verwerfen, Spalte tauschen
alter table public.loesungen add column if not exists daten jsonb;
alter table public.loesungen drop column if exists svgs;
delete from public.loesungen where daten is null;
alter table public.loesungen alter column daten set not null;

alter table public.loesungen enable row level security;  -- keine Policies: kein direkter Zugriff
revoke all on public.loesungen from anon, authenticated;
create index if not exists loesungen_expires_idx on public.loesungen (expires_at);

drop function if exists public.loesung_speichern(text, text[], date);
drop function if exists public.loesung_holen(text);

-- Speichern: nur angemeldet. Löscht dabei alle abgelaufenen Blätter (so wird auch ohne pg_cron aufgeräumt).
create or replace function public.loesung_speichern(p_id text, p_daten jsonb, p_ablauf date)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'nicht angemeldet'; end if;
  if p_id !~ '^[2-9A-HJ-NP-Za-km-z]{8}$' then raise exception 'ungültige ID'; end if;
  if p_daten is null or jsonb_typeof(p_daten) <> 'object' or length(p_daten::text) > 3000000 then raise exception 'ungültige Daten'; end if;
  if p_ablauf < current_date - 1 or p_ablauf > current_date + 368 then raise exception 'ungültiges Ablaufdatum'; end if;
  if (select count(*) from public.loesungen where owner = uid and created_at > now() - interval '1 hour') > 120 then raise exception 'zu viele Blätter'; end if;
  delete from public.loesungen where expires_at <= now();
  insert into public.loesungen (id, daten, ablauf, expires_at, owner)
  values (p_id, p_daten, p_ablauf, ((p_ablauf + 1)::timestamp at time zone 'Europe/Berlin'), uid)
  on conflict (id) do update set daten = excluded.daten, ablauf = excluded.ablauf, expires_at = excluded.expires_at
    where public.loesungen.owner = uid;
end $$;

-- Abrufen: öffentlich (QR-Code ohne Anmeldung). Abgelaufen oder unbekannt: leeres Ergebnis (kein Unterschied).
create or replace function public.loesung_holen(p_id text)
returns table (daten jsonb, ablauf date) language sql stable security definer set search_path = public as $$
  select l.daten, l.ablauf from public.loesungen l where l.id = p_id and l.expires_at > now();
$$;

revoke all on function public.loesung_speichern(text, jsonb, date) from public, anon;
grant execute on function public.loesung_speichern(text, jsonb, date) to authenticated;
grant execute on function public.loesung_holen(text) to anon, authenticated;

-- Optional (wenn pg_cron aktiviert ist): täglich Abgelaufenes löschen
-- select cron.schedule('loesungen-aufraeumen', '17 3 * * *', $$delete from public.loesungen where expires_at <= now()$$);
