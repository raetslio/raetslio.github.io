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
