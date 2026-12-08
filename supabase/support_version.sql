-- Einmal im Supabase SQL-Editor ausführen: speichert die App-Version zu jeder Support-Nachricht.
alter table public.support_tickets add column if not exists app_version text;
