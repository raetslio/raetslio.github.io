-- Mails an Nutzer (sofort und geplant). Einmal im Supabase SQL-Editor ausführen. Nichts ersetzen.
-- Voraussetzung: account_unlocks.sql wurde schon ausgeführt (der Aufruf übernimmt von dort Adresse und CRON-Geheimnis).
create table if not exists public.mail_jobs (
  id        uuid primary key default gen_random_uuid(),
  send_at   timestamptz not null,
  subject   text not null default '',
  body      text not null default '',
  html      text,
  mode      text not null,
  pending   jsonb,                      -- noch offene Empfänger; leer (null) = alle, wird beim Versand ermittelt
  total     int not null default 0,
  sent      int not null default 0,
  failed    jsonb not null default '[]',
  status    text not null default 'pending',
  locked_at timestamptz,
  aid       text
);
alter table public.mail_jobs enable row level security;
revoke all on table public.mail_jobs from anon, authenticated;
grant all on table public.mail_jobs to service_role;

-- jede Minute: fällige Mails senden (Live- und Beta-Funktion; doppelt gesendet wird nichts)
do $do$
declare c text;
begin
  select command into c from cron.job where jobname = 'entsperren';
  if c is null then raise exception 'Bitte zuerst account_unlocks.sql ausführen.'; end if;
  perform cron.schedule('geplante-mails', '* * * * *', c || E'\n' || replace(c, '/functions/v1/support-admin', '/functions/v1/beta-support-admin'));
end
$do$;
