-- Einmal im Supabase SQL-Editor ausführen: Push-Benachrichtigungen für die Admin-App.
-- RLS an, KEINE Richtlinien: nur die Edge Function "push" (Service-Key) kommt an die Daten.
create table if not exists public.push_subs (endpoint text primary key, p256dh text not null, auth text not null, admin_email text, ua text, created_at timestamptz not null default now());
create table if not exists public.push_config (id int primary key check (id = 1), pub text not null, jwk jsonb not null, created_at timestamptz not null default now());
alter table public.push_subs enable row level security; alter table public.push_config enable row level security;
revoke all on public.push_subs, public.push_config from anon, authenticated;
grant usage on schema public to service_role;
grant all on public.push_subs, public.push_config to service_role;
