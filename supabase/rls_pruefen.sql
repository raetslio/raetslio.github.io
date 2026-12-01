-- Row Level Security: prüfen und ausbessern. Im SQL-Editor von Supabase ausführen (mehrfach ausführbar).

-- 1) Bei jeder Tabelle im Schema public RLS einschalten (ohne Richtlinie = für Nutzer gesperrt, nur Service-Key kommt dran)
do $$ declare t record; begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity loop
    execute format('alter table public.%I enable row level security', t.relname);
    raise notice 'RLS eingeschaltet: %', t.relname;
  end loop;
end $$;

-- 2) user_data (die einzige Tabelle, die die App direkt anspricht): jeder sieht und ändert nur seine eigenen Zeilen
alter table public.user_data enable row level security;
alter table public.user_data force row level security;
do $$ declare p record; begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'user_data' loop
    execute format('drop policy %I on public.user_data', p.policyname);
  end loop;
end $$;
revoke all on table public.user_data from anon;
grant select, insert, update, delete on table public.user_data to authenticated;
create policy user_data_select on public.user_data for select to authenticated using ((select auth.uid()) = user_id);
create policy user_data_insert on public.user_data for insert to authenticated with check ((select auth.uid()) = user_id);
create policy user_data_update on public.user_data for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy user_data_delete on public.user_data for delete to authenticated using ((select auth.uid()) = user_id);

-- 3) Zweiter Faktor wird auch von der Datenbank erzwungen: Wer einen Authenticator eingerichtet hat, kommt nur mit einer
--    Sitzung der Stufe aal2 an seine Daten (strenge "restrictive"-Richtlinie, gilt zusätzlich zu den obigen).
create or replace function public.mfa_ok() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;
revoke all on function public.mfa_ok() from public, anon;
grant execute on function public.mfa_ok() to authenticated;
create policy user_data_mfa on public.user_data as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok());

-- 4) Kontrolle: alles muss "true" sein; user_data hat 5 Richtlinien
select c.relname as tabelle, c.relrowsecurity as rls_an,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as richtlinien
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r','p') order by 1;
