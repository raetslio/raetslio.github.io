-- Notfall-Code gegen Konto-Übernahme (Account Takeover, Seite /ato/). Im Supabase SQL-Editor einmal ausführen.
-- Gespeichert wird nur der Hash des Codes (der Code allein findet das Konto). Row Level Security ist an, es gibt absichtlich KEINE Richtlinien:
-- nur die Edge Function "ato" (Service-Key) kommt an die Tabelle.
create table if not exists public.ato_codes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,  -- Konto löschen => Codes weg
  code_hash   text not null,
  created_at  timestamptz not null default now(),
  valid_until timestamptz                                                 -- NULL = gilt unbegrenzt, sonst nur bis dahin
);
create index if not exists ato_codes_user_idx on public.ato_codes (user_id);
create unique index if not exists ato_codes_hash_idx on public.ato_codes (code_hash);
alter table public.ato_codes enable row level security;
revoke all on table public.ato_codes from anon, authenticated;
grant all on table public.ato_codes to service_role;

-- Beendet alle Sitzungen eines Kontos (für "Auf allen Geräten abmelden" ohne Anmeldung). Nur für service_role.
create or replace function public.ato_logout_all(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.refresh_tokens where user_id = p_user::text;
  delete from auth.sessions where user_id = p_user;
end $$;
revoke all on function public.ato_logout_all(uuid) from public, anon, authenticated;
grant execute on function public.ato_logout_all(uuid) to service_role;

-- Daten eines Kontos in ein anderes kopieren bzw. löschen (für /ato/). SECURITY DEFINER: laufen mit den Rechten des Besitzers,
-- brauchen also keine Tabellenrechte für service_role. Nur service_role darf sie aufrufen.
create or replace function public.ato_copy_data(p_from uuid, p_to uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into public.user_data (user_id, k, v, updated_at)
    select p_to, k, v, updated_at from public.user_data where user_id = p_from;
  get diagnostics n = row_count;
  return n;
end $$;
create or replace function public.ato_delete_data(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.user_data where user_id = p_user;
end $$;
revoke all on function public.ato_copy_data(uuid, uuid), public.ato_delete_data(uuid) from public, anon, authenticated;
grant execute on function public.ato_copy_data(uuid, uuid), public.ato_delete_data(uuid) to service_role;

-- NEU: Geräte (Sitzungen) anzeigen und einzeln abmelden, Support-Tickets mit Prüfvermerk. Nur für service_role.
-- Voraussetzung: supabase/support_tickets.sql wurde schon ausgeführt.
alter table public.support_tickets add column if not exists ato jsonb;  -- vom Server gesetzter Vermerk (Nutzer kann ihn nicht beeinflussen)

create or replace function public.ato_sessions(p_user uuid) returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id, 'created_at', s.created_at,
    'active_at', coalesce(to_jsonb(s)->>'refreshed_at', s.updated_at::text),
    'ua', to_jsonb(s)->>'user_agent', 'ip', to_jsonb(s)->>'ip') order by s.created_at desc), '[]'::jsonb)
  from auth.sessions s where s.user_id = p_user;
$$;
create or replace function public.ato_logout_session(p_user uuid, p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.refresh_tokens where session_id = p_session and user_id = p_user::text;
  delete from auth.sessions where id = p_session and user_id = p_user;
end $$;
revoke all on function public.ato_sessions(uuid), public.ato_logout_session(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ato_sessions(uuid), public.ato_logout_session(uuid, uuid) to service_role;
