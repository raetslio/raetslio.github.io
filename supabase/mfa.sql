-- Wiederherstellungscodes für die Zwei-Faktor-Anmeldung (Funktion "mfa-recovery").
-- Row Level Security ist an und es gibt absichtlich KEINE Richtlinien: Nur die Edge Function (Service-Key) kommt an die Tabelle.
create table if not exists public.mfa_recovery (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  salt         text not null,
  hashes       text[] not null default '{}',
  fails        int not null default 0,
  locked_until timestamptz,
  created_at   timestamptz not null default now()
);
alter table public.mfa_recovery enable row level security;
revoke all on table public.mfa_recovery from anon, authenticated;
grant all on table public.mfa_recovery to service_role;
