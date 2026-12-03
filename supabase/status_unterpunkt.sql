-- Einmal ausführen: Unterpunkt (z. B. Passkey) bei Statusmeldungen
alter table public.status_incidents add column if not exists part text;
