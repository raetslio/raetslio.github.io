-- Einmalig im Supabase SQL Editor ausführen.
-- Überträgt die Anzeigenamen, die Nutzer auf der Website schon eingetragen haben (public.user_data, Schlüssel 'profile'),
-- in das Auth-Feld display_name. Andere Felder im Auth-Konto bleiben unverändert. Mehrfaches Ausführen schadet nicht.
update auth.users u
set raw_user_meta_data = coalesce(u.raw_user_meta_data, '{}'::jsonb)
  || jsonb_build_object('display_name', left(btrim(regexp_replace(d.v->>'name', '\s+', ' ', 'g')), 40))
from public.user_data d
where d.user_id = u.id
  and d.k = 'profile'
  and btrim(coalesce(d.v->>'name', '')) <> '';

-- Kontrolle: zeigt E-Mail und übertragenen Namen
select email, raw_user_meta_data->>'display_name' as display_name
from auth.users
where raw_user_meta_data ? 'display_name'
order by email;
