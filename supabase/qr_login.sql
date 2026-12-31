-- Anmeldung mit QR-Code (Funktion "twofa"). Einmal im SQL-Editor ausführen (mehrfach ausführbar). Vorher twofa.sql.
create table if not exists public.rs_qr_user (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null default false
);
create table if not exists public.rs_qr_codes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  code_hash  text not null unique,
  status     text not null default 'pending',   -- pending | used | void
  session_id uuid,                              -- Sitzung, die durch diesen Code entstanden ist
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists rs_qr_codes_user on public.rs_qr_codes (user_id, status);
-- Nur die Edge Function (Service-Key) kommt dran; absichtlich keine Richtlinien
alter table public.rs_qr_user enable row level security;
alter table public.rs_qr_codes enable row level security;
revoke all on table public.rs_qr_user, public.rs_qr_codes from anon, authenticated;
grant all on table public.rs_qr_user, public.rs_qr_codes to service_role;
