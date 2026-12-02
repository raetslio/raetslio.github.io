-- Konto-Sicherung (Seite /recovery/, Funktion "recovery" + Admin-Bereich "Sicherungen"). Im Supabase SQL-Editor einmal ausführen.
-- Beim Löschen eines Kontos (durch den Nutzer oder den Admin) wird eine Komplett-Sicherung gespeichert und nach 100 Tagen automatisch entfernt.
-- Row Level Security ist an, es gibt absichtlich KEINE Richtlinien: nur die Edge Functions (Service-Key) kommen an die Tabelle.
create table if not exists public.account_backups (
  id            text primary key,                 -- zufällige ID, steht im Link  /recovery/ID-xxxxxxxx
  user_id       uuid,                             -- altes Konto (existiert nach dem Löschen nicht mehr)
  email         text,
  name          text,
  user_metadata jsonb not null default '{}'::jsonb,
  data          jsonb not null default '[]'::jsonb, -- alle Zeilen aus user_data
  by_who        text not null default 'user',     -- 'user' (selbst gelöscht) oder 'admin'
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null default (now() + interval '100 days'),
  request       jsonb                             -- Wunsch des Nutzers: {email, pw_enc, message, at}; das Passwort ist verschlüsselt
);
create index if not exists account_backups_exp_idx on public.account_backups (expires_at);
alter table public.account_backups enable row level security;
revoke all on table public.account_backups from anon, authenticated;
grant all on table public.account_backups to service_role;

-- Alle Daten eines Kontos als JSON holen / in ein (neues) Konto einspielen. Nur für service_role.
create or replace function public.recovery_snapshot(p_user uuid) returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) from public.user_data d where d.user_id = p_user;
$$;
create or replace function public.recovery_restore(p_to uuid, p_rows jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into public.user_data (user_id, k, v, updated_at)
    select p_to, r.k, r.v, coalesce(r.updated_at, now())
    from jsonb_populate_recordset(null::public.user_data, p_rows) as r;
  get diagnostics n = row_count;
  return n;
end $$;
-- Ist die E-Mail-Adresse schon ein Konto?
create or replace function public.recovery_email_taken(p_email text) returns boolean
language sql security definer set search_path = '' as $$
  select exists (select 1 from auth.users where lower(email) = lower(p_email));
$$;
revoke all on function public.recovery_snapshot(uuid), public.recovery_restore(uuid, jsonb), public.recovery_email_taken(text) from public, anon, authenticated;
grant execute on function public.recovery_snapshot(uuid), public.recovery_restore(uuid, jsonb), public.recovery_email_taken(text) to service_role;
