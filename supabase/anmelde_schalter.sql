-- Einmalig im Supabase SQL Editor ausführen (mehrfaches Ausführen schadet nicht).
-- Sichtbarkeit von Anmeldemethoden. Lesen darf jeder, ändern nur die Funktion support-admin (Oberadmin).
create table if not exists public.login_flags (name text primary key, aktiv boolean not null default false);
alter table public.login_flags enable row level security;
drop policy if exists login_flags_lesen on public.login_flags;
create policy login_flags_lesen on public.login_flags for select to anon, authenticated using (true);
grant select on public.login_flags to anon, authenticated;
grant all on public.login_flags to service_role;
insert into public.login_flags (name, aktiv) values ('github', false) on conflict (name) do nothing;
