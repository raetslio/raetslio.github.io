-- Geräteweite Sperre pro E-Mail: 5 falsche Passwörter innerhalb von 15 Minuten -> 15 Minuten Sperre.
-- Einmal im Supabase SQL Editor ausführen. Funktioniert ohne den Hook (login_lockout.sql) und in jedem Tarif.
-- Die Sperre betrifft nur die Passwort-Anmeldung der App; Passkey, Google, GitHub und Code per E-Mail bleiben möglich.

create table if not exists public.login_lock_email (
  email        text primary key,
  failures     int not null default 0,
  last_failure timestamptz,
  locked_until timestamptz
);
alter table public.login_lock_email enable row level security;
revoke all on table public.login_lock_email from anon, authenticated, public;

create or replace function public.login_lock_wait(p_email text)
returns int language sql security definer set search_path = public as $$
  select coalesce((select ceil(extract(epoch from (locked_until - now())) / 60)::int
    from public.login_lock_email where email = lower(p_email) and locked_until > now()), 0);
$$;

create or replace function public.login_lock_fail(p_email text)
returns int language plpgsql security definer set search_path = public as $$
declare r public.login_lock_email; n int; e text := lower(p_email);
begin
  if e is null or length(e) < 3 or length(e) > 254 then return 0; end if;
  select * into r from public.login_lock_email where email = e;
  if r.locked_until is not null and r.locked_until > now() then return public.login_lock_wait(e); end if;
  n := case when r.last_failure is null or r.last_failure < now() - interval '15 minutes' then 1 else r.failures + 1 end;
  insert into public.login_lock_email (email, failures, last_failure, locked_until)
  values (e, case when n >= 5 then 0 else n end, now(), case when n >= 5 then now() + interval '15 minutes' end)
  on conflict (email) do update
    set failures = excluded.failures, last_failure = excluded.last_failure, locked_until = excluded.locked_until;
  return public.login_lock_wait(e);
end $$;

-- Zurücksetzen nur, wenn man gerade mit genau dieser E-Mail angemeldet ist (sonst könnte jeder den Zähler fremder Konten löschen)
create or replace function public.login_lock_clear(p_email text)
returns void language sql security definer set search_path = public as $$
  delete from public.login_lock_email where email = lower(p_email) and lower(coalesce(auth.jwt() ->> 'email', '')) = lower(p_email);
$$;

grant execute on function public.login_lock_wait(text), public.login_lock_fail(text), public.login_lock_clear(text) to anon, authenticated;
