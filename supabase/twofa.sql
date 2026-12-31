-- Zwei-Faktor-Anmeldung, Teil 2: Code per E-Mail als Zweitfaktor (Funktion "twofa").
-- Im SQL-Editor von Supabase ausführen (mehrfach ausführbar). Reihenfolge egal; vorher mfa.sql und rls_pruefen.sql, falls noch nicht geschehen.
--
-- So wird es erzwungen (nicht umgehbar): Für E-Mail-Code und Gerätebestätigung legt die Funktion "twofa" einen internen, nur dem
-- Server bekannten Authenticator-Faktor an (Name "rs-server-2fa"). Erst wenn der Server den E-Mail-Code oder die Gerätebestätigung
-- geprüft hat, hebt er damit die Sitzung auf Stufe aal2. Dadurch verlangen Supabase selbst (Passwort ändern, Faktoren löschen ...),
-- die Datenbank (mfa_ok) und alle Edge-Funktionen dieselbe Stufe wie bei der Authenticator-App.

-- Einstellungen je Konto (nur die Edge Function mit Service-Key kommt dran; absichtlich KEINE Richtlinien)
create table if not exists public.rs_2fa (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email_on   boolean not null default false,
  srv_factor uuid,   -- interner Faktor (Supabase-Faktor-ID)
  srv_secret text,   -- Geheimnis des internen Faktors, verschlüsselt (AES-GCM)
  updated_at timestamptz not null default now()
);
alter table public.rs_2fa enable row level security;
revoke all on table public.rs_2fa from anon, authenticated;
grant all on table public.rs_2fa to service_role;

-- Offene Anfragen: E-Mail-Codes (nur Hash)
create table if not exists public.rs_2fa_chal (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  session_id  uuid,                              -- Sitzung, die den zweiten Faktor braucht (nur sie kann ihn einlösen)
  kind        text not null check (kind in ('email')),
  code_hash   text,
  salt        text,
  status      text not null default 'pending',   -- pending | approved | denied | used | void
  fails       int not null default 0,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);
create index if not exists rs_2fa_chal_user on public.rs_2fa_chal (user_id, kind, created_at desc);
alter table public.rs_2fa_chal enable row level security;
revoke all on table public.rs_2fa_chal from anon, authenticated;
grant all on table public.rs_2fa_chal to service_role;

-- Die Datenbank erzwingt den zweiten Faktor: Wer Authenticator oder E-Mail-Code aktiv hat, kommt nur mit aal2 an seine Daten.
-- (ersetzt die Funktion aus rls_pruefen.sql; die Richtlinie user_data_mfa nutzt sie weiter)
create or replace function public.mfa_ok() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      or (not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
          and not exists (select 1 from public.rs_2fa t where t.user_id = auth.uid() and t.email_on));
$$;
revoke all on function public.mfa_ok() from public, anon;
grant execute on function public.mfa_ok() to authenticated;

-- Falls eine frühere Fassung dieser Datei schon ausgeführt wurde (mit Gerätebestätigung): unschädlich, die alten Spalten/Funktion werden nicht mehr benutzt.
drop function if exists public.rs_2fa_others(uuid, uuid);
