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

-- Hat das Konto ein Passwort? (für die Abfrage bei Aktivieren/Deaktivieren/Erneuern; nur die Edge Function darf das fragen)
create or replace function public.mfa_has_password(uid uuid) returns boolean
language sql security definer set search_path = auth, public as
$$ select coalesce((select encrypted_password is not null and encrypted_password <> '' from auth.users where id = uid), false) $$;
revoke all on function public.mfa_has_password(uuid) from public, anon, authenticated;
grant execute on function public.mfa_has_password(uuid) to service_role;

-- Anlegen eines Authenticators NUR nach bestätigtem Passwort/E-Mail-Code (Aktion "verify" der Edge Function).
-- Die Datenbank lehnt sonst jedes Einfügen in auth.mfa_factors ab, auch bei direktem Aufruf der Supabase-API.
create table if not exists public.mfa_enroll_ok (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  until_at timestamptz not null
);
alter table public.mfa_enroll_ok enable row level security;
revoke all on table public.mfa_enroll_ok from anon, authenticated;
grant all on table public.mfa_enroll_ok to service_role;

create or replace function public.mfa_enroll_guard() returns trigger
language plpgsql security definer set search_path = public, auth as
$$
begin
  if exists (select 1 from public.mfa_enroll_ok where user_id = new.user_id and until_at > now()) then
    delete from public.mfa_enroll_ok where user_id = new.user_id; -- Freigabe gilt nur einmal
    return new;
  end if;
  raise exception 'Bitte zuerst Passwort oder E-Mail-Code bestätigen.' using errcode = '42501';
end
$$;
revoke all on function public.mfa_enroll_guard() from public, anon, authenticated;

drop trigger if exists mfa_enroll_guard on auth.mfa_factors;
create trigger mfa_enroll_guard before insert on auth.mfa_factors
  for each row execute function public.mfa_enroll_guard();
