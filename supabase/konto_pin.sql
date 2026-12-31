-- PIN für den Kontowechsel. Einmal im SQL Editor ausführen (mehrfach ausführen ist unschädlich).
create table if not exists public.konto_pin (
  user_id uuid primary key references auth.users(id) on delete cascade,
  salt text not null, hash text not null, fails int not null default 0, updated_at timestamptz not null default now()
);
create table if not exists public.konto_pin_lock (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  secret text not null, created_at timestamptz not null default now()
);
-- Nur die Funktion (Service-Rolle) darf zugreifen.
alter table public.konto_pin enable row level security;
alter table public.konto_pin_lock enable row level security;
revoke all on public.konto_pin, public.konto_pin_lock from anon, authenticated;
grant select, insert, update, delete on public.konto_pin, public.konto_pin_lock to service_role;
-- Versuch zählen, bevor geprüft wird: gleichzeitige Anfragen können die Sperre nicht umgehen.
create or replace function public.konto_pin_try(uid uuid) returns table (salt text, hash text, fails int)
language sql security definer set search_path = '' as $$
  update public.konto_pin p set fails = p.fails + 1 where p.user_id = uid and p.fails < 5 returning p.salt, p.hash, p.fails;
$$;
revoke all on function public.konto_pin_try(uuid) from public, anon, authenticated;
grant execute on function public.konto_pin_try(uuid) to service_role;
