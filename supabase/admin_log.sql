-- Einmalig im Supabase SQL Editor ausführen: Protokoll der Admin-Aktionen (Seite /hist/).
-- Row Level Security ist an, es gibt absichtlich KEINE Richtlinien: Nur die Edge Function support-admin (Service-Key) kommt an die Tabelle.
create table if not exists public.admin_log (
  id           bigint generated always as identity primary key,
  at           timestamptz not null default now(),
  admin_email  text,
  action       text not null,
  target_id    uuid,
  target_email text,
  details      text,
  note         text,
  manual       boolean not null default false
);
create index if not exists admin_log_at_idx on public.admin_log (at desc);
alter table public.admin_log enable row level security;
revoke all on table public.admin_log from anon, authenticated;
grant all on table public.admin_log to service_role;

-- Erweiterung: Admin-ID (AID) und Volltext der Nachrichten im Protokoll (mehrfaches Ausführen schadet nicht)
alter table public.admin_log add column if not exists admin_aid text;
alter table public.admin_log add column if not exists content text;

-- Admins mit AID. Oberadmin(e) legst du in Supabase fest (Geheimnis SUPER_ADMIN_EMAILS); weitere Admins fügt der Oberadmin auf /answer/ hinzu.
create table if not exists public.admins (
  email      text primary key,
  aid        text not null unique,
  added_by   text,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on table public.admins from anon, authenticated;
grant all on table public.admins to service_role;
