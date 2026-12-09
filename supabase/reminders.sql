-- Einmal im Supabase SQL-Editor ausführen (nach push.sql und user_push.sql): Tägliche Erinnerungen als Mitteilung.
create table if not exists public.reminders (
  user_id uuid primary key,
  enabled boolean not null default false,
  times text[] not null default '{}',
  message text not null default '',
  tz text not null default 'Europe/Berlin',
  last_key text,
  updated_at timestamptz not null default now()
);
alter table public.reminders enable row level security;
revoke all on public.reminders from anon, authenticated;
grant all on public.reminders to service_role;

-- Jede Minute die Funktion "push" (Aktion "tick") aufrufen.
-- Vorher unter Database > Extensions "pg_cron" und "pg_net" aktivieren.
-- DEIN_REMINDER_SECRET durch einen selbst gewählten langen Zufallswert ersetzen und denselben Wert in Supabase
-- (Edge Functions > Secrets) als REMINDER_SECRET speichern.
select cron.schedule('raetslio-erinnerungen', '* * * * *', $$
  select net.http_post(
    url := 'https://dnhjzlnbuqmyqgjxxygx.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-reminder-secret', 'DEIN_REMINDER_SECRET'),
    body := '{"action":"tick"}'::jsonb
  );
$$);
