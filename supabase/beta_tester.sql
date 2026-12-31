-- Einmalig im Supabase SQL Editor ausführen: Beta-Tester (mehrfaches Ausführen schadet nicht).
-- Beta-Tester sehen die Beta unter /beta/ (mit BETA-Leiste), können aber nichts veröffentlichen, planen, löschen oder umstellen und sind KEINE Admins.
-- Row Level Security ist an, es gibt absichtlich KEINE Richtlinien: Nur die Edge Functions beta und support-admin (Service-Key) kommen an die Tabelle.
create table if not exists public.beta_tester (
  email      text primary key,
  added_by   text,
  created_at timestamptz not null default now()
);
alter table public.beta_tester enable row level security;
revoke all on table public.beta_tester from anon, authenticated;
grant all on table public.beta_tester to service_role;
