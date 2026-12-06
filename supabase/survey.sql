-- Einmalig im Supabase SQL Editor ausführen: Umfrage /survey/ (Reihenfolge der Karten, Wünsche zum Aufbau).
-- Row Level Security an, absichtlich KEINE Richtlinien: Nur die Edge Function "survey" (Service-Key) kommt an die Tabelle.
create table if not exists public.survey_responses (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  answers    jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.survey_responses enable row level security;
revoke all on table public.survey_responses from anon, authenticated;
grant all on table public.survey_responses to service_role;
