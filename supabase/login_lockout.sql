-- Sperre pro Konto nach Fehlversuchen (Supabase "Password verification attempt"-Hook)
-- Ablauf: Dieses Skript im Supabase SQL Editor ausführen. Danach im Dashboard:
--   Authentication -> Hooks -> "Password Verification Attempt" -> Typ "Postgres" -> Funktion
--   public.hook_password_verification_attempt wählen -> speichern.
-- Regel: 5 falsche Passwörter innerhalb von 15 Minuten -> 15 Minuten Sperre für die Passwort-Anmeldung dieses Kontos.
-- Passkey, Google, GitHub und Code per E-Mail sind davon nicht betroffen (so bleibt das Konto für dich erreichbar).
-- Hinweis: Der Hook ist je nach Supabase-Tarif nicht überall verfügbar. Fehlt er im Dashboard, greift weiterhin die Sperre im Browser.

create table if not exists public.login_failures (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  failures     int not null default 0,
  last_failure timestamptz,
  locked_until timestamptz
);
alter table public.login_failures enable row level security;
revoke all on table public.login_failures from anon, authenticated, public;
grant all on table public.login_failures to supabase_auth_admin;

create or replace function public.hook_password_verification_attempt(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid   uuid    := (event->>'user_id')::uuid;
  ok    boolean := coalesce((event->>'valid')::boolean, false);
  r     public.login_failures;
  n     int;
begin
  select * into r from public.login_failures where user_id = uid;

  if r.locked_until is not null and r.locked_until > now() then
    return jsonb_build_object(
      'decision', 'reject',
      'message', 'Zu viele Fehlversuche. Bitte warte ' || ceil(extract(epoch from (r.locked_until - now())) / 60)::int ||
                 ' Minuten oder melde dich mit Passkey, Google oder einem Code per E-Mail an.',
      'should_logout_user', false);
  end if;

  if ok then
    delete from public.login_failures where user_id = uid;
    return jsonb_build_object('decision', 'continue');
  end if;

  n := case when r.last_failure is null or r.last_failure < now() - interval '15 minutes' then 1 else r.failures + 1 end;
  insert into public.login_failures (user_id, failures, last_failure, locked_until)
  values (uid, case when n >= 5 then 0 else n end, now(), case when n >= 5 then now() + interval '15 minutes' end)
  on conflict (user_id) do update
    set failures = excluded.failures, last_failure = excluded.last_failure, locked_until = excluded.locked_until;
  return jsonb_build_object('decision', 'continue');
end;
$$;

grant execute on function public.hook_password_verification_attempt(jsonb) to supabase_auth_admin;
revoke execute on function public.hook_password_verification_attempt(jsonb) from authenticated, anon, public;
