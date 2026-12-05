-- Einmal im Supabase SQL-Editor ausführen (nach push.sql): Push-Mitteilungen auch für Nutzer.
alter table public.push_subs add column if not exists user_id uuid;
create index if not exists push_subs_user_id_idx on public.push_subs (user_id);
