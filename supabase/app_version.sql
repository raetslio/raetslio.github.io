-- Einmal im Supabase SQL-Editor ausführen: speichert die aktuelle Website-Version (eine Zeile) für die Update-Prüfung.
create table if not exists public.app_version (id int primary key default 1 check (id = 1), version text not null, updated_at timestamptz not null default now());
alter table public.app_version enable row level security;
insert into public.app_version (id, version) values (1, '4.7.0') on conflict (id) do nothing;
