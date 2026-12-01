-- Einmalig im Supabase SQL Editor ausführen.
-- Überträgt die Anzeigenamen, die Nutzer auf der Website schon eingetragen haben (public.user_data, Schlüssel 'profile'),
-- ins Auth-Konto und ÜBERSCHREIBT dabei vorhandene Namen (z. B. aus dem Google-/Gmail-Konto):
-- display_name, name und full_name werden alle auf den Website-Namen gesetzt. Übrige Felder bleiben unverändert.
-- Mehrfaches Ausführen schadet nicht.
update auth.users u
set raw_user_meta_data = coalesce(u.raw_user_meta_data, '{}'::jsonb)
  || jsonb_build_object(
       'display_name', n.nm,
       'name', n.nm,
       'full_name', n.nm)
from (
  select d.user_id, left(btrim(regexp_replace(d.v->>'name', '\s+', ' ', 'g')), 40) as nm
  from public.user_data d
  where d.k = 'profile' and btrim(coalesce(d.v->>'name', '')) <> ''
) n
where n.user_id = u.id;

-- Kontrolle: zeigt E-Mail und die drei Namensfelder
select email,
       raw_user_meta_data->>'display_name' as display_name,
       raw_user_meta_data->>'name' as name,
       raw_user_meta_data->>'full_name' as full_name
from auth.users
where raw_user_meta_data ? 'display_name'
order by email;
