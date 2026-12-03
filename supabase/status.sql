-- Statusseite: einmal im Supabase SQL-Editor ausführen. RLS an, absichtlich KEINE Richtlinien: nur die Edge Function "status" (Service-Key) kommt an die Daten.
create table if not exists public.status_checks (id bigserial primary key, ts timestamptz not null default now(), comp text not null, ok boolean not null, ms int, err text);
create index if not exists status_checks_ts on public.status_checks (ts);
create table if not exists public.status_state (comp text primary key, ok boolean not null default true, fails int not null default 0, ms int, avg_ms int, since timestamptz not null default now(), err text, alerted_at timestamptz);
create table if not exists public.status_daily (day date not null, comp text not null, total int not null default 0, ok int not null default 0, ms_sum bigint not null default 0, primary key (day, comp));
create table if not exists public.status_incidents (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('incident','maintenance')),
  title text not null, impact text not null default 'minor',   -- minor | major | maintenance
  status text not null,                                         -- investigating | identified | monitoring | resolved | scheduled | in_progress | completed | cancelled
  comps text[] not null default '{}', start_at timestamptz not null default now(), end_at timestamptz,
  auto boolean not null default false, comp text, updates jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(), resolved_at timestamptz, part text);
create table if not exists public.status_subs (email text primary key, verified boolean not null default false, code text, code_exp timestamptz, code_sent timestamptz, tries int not null default 0, token text not null default encode(gen_random_bytes(16),'hex'), created_at timestamptz not null default now());
alter table public.status_checks enable row level security; alter table public.status_state enable row level security; alter table public.status_daily enable row level security; alter table public.status_incidents enable row level security; alter table public.status_subs enable row level security;

-- Rechte für die Edge Function (ohne diese: "permission denied for table ...")
grant usage on schema public to service_role;
grant all on public.status_checks, public.status_state, public.status_daily, public.status_incidents, public.status_subs to service_role;
grant usage, select on all sequences in schema public to service_role;
