-- Einmal im Supabase SQL-Editor ausführen: anonyme Nutzungsstatistik (keine Nutzer-ID, keine E-Mail, keine IP-Adresse).
create table if not exists public.stats_events (
  id bigint generated always as identity primary key,
  ts timestamptz not null default now(),
  sess text,            -- zufällige Sitzungs-ID, nur im Arbeitsspeicher der Seite, nirgends gespeichert
  ev text not null,     -- Art des Ereignisses (ses, pv, ps, pd, pl, st, sv, er)
  v text,               -- Version der Website
  p jsonb not null default '{}'::jsonb
);
create index if not exists stats_events_ts_idx on public.stats_events (ts desc);
create index if not exists stats_events_ev_idx on public.stats_events (ev, ts desc);
alter table public.stats_events enable row level security;
revoke all on table public.stats_events from anon, authenticated;
grant usage on schema public to service_role;
grant all on table public.stats_events to service_role;
grant usage, select on all sequences in schema public to service_role;
