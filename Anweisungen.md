# Anweisungen für die KI, die die Website erstellt (bei jeder Änderung lesen)

## 1. Ausgabe
- Alle Dateien als ZIP ausgeben, so dass der Workflow `entpacken.yml` sie korrekt entpackt: Dateien direkt auf oberster Ebene im ZIP (`index.html` ganz oben, kein Extra-Ordner), Name `raetslio.zip`.
- Nicht ins ZIP: `.github/` (Workflow-Dateien kann der Entpack-Workflow nicht schreiben, die lädt der Nutzer von Hand hoch). Wurde eine Workflow-Datei oder eine Supabase-Datei außer den Edge-Funktionen (z. B. SQL) geändert, gib sie zusätzlich einzeln aus.
- Supabase-Edge-Funktionen (`supabase/functions/...`) werden NICHT mehr separat ausgegeben: Sie liegen im ZIP und der Workflow `deploy-functions.yml` deployt neue/geänderte Funktionen automatisch. Ob sie mit oder ohne JWT-Prüfung laufen, steht in `supabase/config.toml` (`[functions.NAME]` mit `verify_jwt = true/false`; ohne Eintrag = true). Bei jeder neuen Funktion dort den Eintrag ergänzen.
- Alle anderen Dateien, die nicht nur auf GitHub gehören (z. B. SQL, `gmail-inbound.gs`), gibt die KI weiterhin zusätzlich separat aus. Zusätzlich auch eine Anleitung für die Einrichtung am iPhone.

## 2. Cache-Nummer erhöhen
Bei jeder Änderung an der App in `sw.js` die Konstante `VERSION` (z. B. `raetslio-v166`) um 1 erhöhen, sonst bekommen Nutzer die Änderung nicht.

## 2a. Versionsnummer (Pflicht bei jeder Cache-Erhöhung)
- Die Version steht in `js/version.js` (`window.RS_VERSION`) und erscheint klein unter „Abmelden“ in den Einstellungen. Format: `Haupt.Funktion.Fix`, z. B. `4.4.14`.
- Stellen: 1 = großer Umbau der ganzen Seite (selten). 2 = neue Funktion, Rätselart oder Seite sowie sichtbare Verbesserungen bei Design, Texten oder Bedienung. 3 = Fehlerbehebung, Kleinigkeit oder rein Technisches.
- Wird eine Stelle erhöht, kommen alle Stellen rechts davon auf 0 (aus 4.4.14 wird bei einer neuen Funktion 4.5.0). Jede Erhöhung der Cache-Nummer in `sw.js` erhöht auch die Version, mindestens um die letzte Stelle.
- Die Version steht außerdem im Archiv-Eintrag der Änderung („Version X.X.X“).
- **Am Ende jeder Nachricht, in der etwas geändert wurde, nennt die KI die neue Version:** „Neue Version: X.X.X (Cache vNNN)“.

## 3. Neuigkeiten-Datei (in jedem ZIP mit sichtbaren Änderungen Pflicht)
- Es geht nur noch EINE Neuigkeiten-Mail pro Woche raus (montags 1 Uhr, für die Woche davor Montag bis Sonntag).
- Pfad: `Neuigkeiten/neu-ANFANGSDATUM-ENDDATUM.html` (JJJJ-MM-TT), Anfang = Montag, Ende = Sonntag der Woche, in der heute (Europe/Berlin) liegt. Beispiel: `neu-2026-11-30-2026-12-06.html`.
- Aufbau: `<h1>` = Überschrift der Mail, `<h2>` = Zwischenüberschrift je Thema, `<p>` = Absatz. Keine Stichpunkte (`<li>`): ausführlicher Fließtext mit Absätzen, der erklärt, was neu ist, wozu es gut ist und wie man es benutzt. Nur Text, kein HTML in den Absätzen (Zeilenumbruch mit `<br>` ist erlaubt).
- Gibt es für diese Woche schon eine Datei: nur neue `<h2>`/`<p>` unten ergänzen, nichts ersetzen oder löschen.
- Alle älteren Dateien im Ordner `Neuigkeiten` bleiben im ZIP (Änderungsarchiv), auch die alten Tages-Dateien `neu-JJJJ-MM-TT.html`.
- Der Workflow `news-mail.yml` schickt die Datei der letzten Woche montags um 1 Uhr nachts per Mail an die Nutzer. Die Supabase-Funktion `news` baut die Mail daraus.
- Inhalt: nur, was für Nutzer sichtbar und wichtig ist (neue Funktionen, Rätsel, Verbesserungen).
- **Pflicht in der Chat-Nachricht:** Wurde an der Neuigkeiten-Mail etwas geändert (neuer Eintrag, geänderter Text, entfernter Absatz, neue Datei), zeigt die KI den betroffenen Eintrag (`<h2>` mit Text) vollständig in ihrer Nachricht an, nicht nur den Hinweis, dass es einen gibt. Bei einer neuen Wochendatei zeigt sie alle neuen Einträge. Wurde nichts an der Mail geändert, sagt sie das kurz („Neuigkeiten: keine Änderung“).
- NICHT hineinschreiben: Technisches und Internes wie Anweisungen-Datei, Workflows, Supabase, Cache-Nummer, Code, Tests, Umbauten ohne sichtbare Wirkung.
- Gab es diese Woche nur Internes: KEINE Neuigkeiten-Datei anlegen (es geht dann keine Mail raus). Ältere Dateien trotzdem im ZIP lassen.

## 4. Änderungen dokumentieren (bei jeder Änderung Pflicht)
- Ordner `Aenderungen` (bewusst mit „ae“, damit der Name nicht mehr kaputtgehen kann), Datei `Archiv.md`: Jede Änderung an der Website bekommt einen Eintrag mit Datum (JJJJ-MM-TT, Europe/Berlin), Titel und Erklärung (was, warum, welche Dateien).
- Neuester Eintrag steht oben in der Tabelle. Nichts löschen oder umschreiben, nur ergänzen. Mehrere Änderungen am selben Tag: je ein eigener Eintrag.
- Im Archiv steht ALLES: sichtbare Änderungen genauso wie Internes (Cache-Nummer, Supabase, Workflows, Umbauten ohne sichtbare Wirkung). Das ist der Unterschied zur Neuigkeiten-Datei.
- Der Ordner `Aenderungen` (mit `LIES-MICH.txt` und `Archiv.md`) bleibt immer vollständig im ZIP.
- **Kaputte Ordnernamen:** Der Ordner heißt absichtlich `Aenderungen`, weil Umlaute in Namen beim Hochladen/Entpacken kaputtgehen können (aus `Ä` wird `#U00c4`). Kommt trotzdem ein Ordner `#U00c4nderungen` an, dessen Inhalt in `Aenderungen` zusammenführen und den kaputten Ordner nicht ins ZIP legen. Für andere Namen gilt: `#U00c4` = Ä, `#U00e4` = ä, `#U00d6` = Ö, `#U00f6` = ö, `#U00dc` = Ü, `#U00fc` = ü, `#U00df` = ß; zurückverwandeln, vorher prüfen, ob schon ein richtig benannter Eintrag existiert, und dann zusammenführen.


## Update-Hinweis (schlafendes Pünktchen) – Pflicht bei jeder neuen Version

- Jede Erhöhung der Versionsnummer in `js/version.js` muss in Supabase eingetragen werden, sonst erkennen offene Seiten das Update nicht. Das macht der Workflow `.github/workflows/publish-version.yml` automatisch (wartet 2 Minuten, ruft die Funktion `version` auf). Die KI ändert dafür nichts, muss aber immer `js/version.js` und `sw.js` gemeinsam erhöhen.
- Einmalig nötig (schon erledigt, wenn die Funktion läuft): `supabase/app_version.sql` im SQL-Editor ausführen und die Funktion `version` deployen. Die KI erinnert daran, wenn es noch fehlt, und liefert die SQL-Datei separat.
- Die Prüfung steht in `js/update-check.js`, die Optik in `css/polish.css` (`#rs-sleep`). Nur Versionen, die höher sind als die der offenen Seite, lösen den Hinweis aus.


## Statistik (anonym) – Hinweise

- Sammler: `js/stats.js`, Speicher: Tabelle `stats_events` (`supabase/stats.sql`, einmal im SQL-Editor ausführen), Funktion `stats`, Anzeige: Admin-Seite `/answer/#statistik` (Tab „Statistik"), ZIP-Download dort.
- Datenschutz-Regeln, nicht ändern: keine Nutzer-ID, keine E-Mail, keine IP, keine Texte aus Eingabefeldern, nichts im `localStorage`/`sessionStorage`/Cookie für die Statistik. Die Sitzungs-ID bleibt im Arbeitsspeicher. Aufbewahrung 90 Tage.
- Die Statistik ist auf Wunsch des Betreibers nicht abschaltbar. Die Datenschutzerklärung muss sie nennen (Hinweis der KI, wenn sie fehlt).
- Neue Messpunkte: nur Ereignisse aus der Liste in `supabase/functions/stats/index.ts` (`EVENTS`, `KEYS`) sind erlaubt; neue Arten dort und in `js/stats.js` ergänzen.
