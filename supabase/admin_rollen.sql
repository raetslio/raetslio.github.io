-- Einmalig im Supabase SQL Editor ausführen: Rollen für Admins (mehrfaches Ausführen schadet nicht).
-- 'admin' = voller Admin (wie bisher), 'support' = darf nur Support-Nachrichten lesen und beantworten (kein Löschen, keine Sicherheitsnachrichten wie Konto-Notfall).
alter table public.admins add column if not exists role text not null default 'admin';
alter table public.admins drop constraint if exists admins_role_check;
alter table public.admins add constraint admins_role_check check (role in ('admin', 'support'));
