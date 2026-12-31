-- Einmal im Supabase SQL-Editor ausführen: entfernt die Tabellen des früheren eigenen Status-Systems (Version 27.0.0).
-- Danach Edge Function "status" in Supabase löschen und das Geheimnis STATUS_ADMIN_MAIL (falls gesetzt) entfernen.
drop table if exists public.status_checks, public.status_state, public.status_daily, public.status_incidents, public.status_subs cascade;
