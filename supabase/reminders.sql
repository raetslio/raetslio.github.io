-- ===== TEIL 1: Tabellen. Zuerst NUR diesen Teil ausführen (enthält auch push.sql und user_push.sql, mehrfaches Ausführen ist unbedenklich). =====
create table if not exists public.push_subs (endpoint text primary key, p256dh text not null, auth text not null, admin_email text, ua text, created_at timestamptz not null default now());
create table if not exists public.push_config (id int primary key check (id = 1), pub text not null, jwk jsonb not null, created_at timestamptz not null default now());
alter table public.push_subs add column if not exists user_id uuid;
create index if not exists push_subs_user_id_idx on public.push_subs (user_id);
alter table public.push_subs enable row level security; alter table public.push_config enable row level security;
revoke all on public.push_subs, public.push_config from anon, authenticated;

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
grant usage on schema public to service_role;
grant all on public.push_subs, public.push_config, public.reminders to service_role;

-- ===== TEIL 2: Zeitplan. Danach, in einem zweiten Lauf, nur diesen Teil ausführen. =====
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
