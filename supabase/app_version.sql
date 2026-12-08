-- Einmal im Supabase SQL-Editor ausführen: speichert die aktuelle Website-Version (eine Zeile) für die Update-Prüfung.
create table if not exists public.app_version (id int primary key default 1 check (id = 1), version text not null, updated_at timestamptz not null default now());
alter table public.app_version enable row level security;
insert into public.app_version (id, version) values (1, '4.7.0') on conflict (id) do nothing;
-- Rechte wie bei den anderen Tabellen: nur die Edge-Funktion (service_role) darf zugreifen.
revoke all on table public.app_version from anon, authenticated;
grant usage on schema public to service_role;
grant all on table public.app_version to service_role;
