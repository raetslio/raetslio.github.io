-- Einmal ausführen (Umstellung auf die neuen Bereiche: Website, Anmeldung, Support, E-Mail-Versand, Rätsel, Synchronisierung, ATO)
delete from public.status_state where comp in ('spiele','db','mail');
delete from public.status_daily where comp in ('spiele','db','mail');
delete from public.status_checks where comp in ('spiele','db','mail');
update public.status_incidents set comps = array_replace(array_replace(comps,'spiele','raetsel'),'db','sync') where comps && array['spiele','db'];
