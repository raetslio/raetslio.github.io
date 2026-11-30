-- Sperre auf Zeit: Tabelle + automatischer Aufruf alle 5 Minuten (im Supabase SQL-Editor einmal ausführen).
-- VORHER ersetzen: DEIN_PROJEKT (Projekt-ID, z. B. abcdxyz) und DEIN_CRON_GEHEIMNIS (langer Zufallstext, derselbe wie im Secret CRON_SECRET).
create table if not exists public.account_unlocks (
  user_id     uuid primary key,
  unlock_at   timestamptz not null,
  days        int not null,
  unlock_text text,                       -- eigener Text der Entsperr-Mail; leer = Standardtext
  attempts    int not null default 0
);
alter table public.account_unlocks enable row level security;
revoke all on table public.account_unlocks from anon, authenticated;
grant all on table public.account_unlocks to service_role;

create extension if not exists pg_net;
create extension if not exists pg_cron;

select cron.unschedule('entsperren') where exists (select 1 from cron.job where jobname = 'entsperren');
select cron.schedule('entsperren', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://DEIN_PROJEKT.supabase.co/functions/v1/support-admin',
    headers := '{"Content-Type":"application/json","x-cron-secret":"DEIN_CRON_GEHEIMNIS"}'::jsonb,
    body := '{}'::jsonb
  );
$$);
