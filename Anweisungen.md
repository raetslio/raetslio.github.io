# Anweisungen für die KI, die die Website erstellt (bei jeder Änderung lesen)

## 1. Ausgabe und Beta-Ablauf (WICHTIG: nichts geht mehr direkt live)
**So läuft es:**
1. Die KI gibt wie bisher `raetslio.zip` aus. Der Nutzer lädt sie ins Repo hoch.
2. Der Workflow `entpacken.yml` ("ZIP entpacken") entpackt sie NICHT in den Hauptordner, sondern speichert sie als `staging.zip` und baut daraus die **Beta-Seite** unter `/beta/` (`https://raetslio.github.io/beta/`). Das Skript `.github/scripts/beta-build.py` schreibt dabei alle absoluten Pfade (`/css/…`, `/js/…`, `/sudoku/` usw.) auf `/beta/…` um und fügt `beta-guard.js` ein. Eine neue ZIP überschreibt die vorherige Beta.
3. Die Beta sehen nur angemeldete **Oberadmins** (Funktion `beta` prüft `SUPER_ADMIN_EMAILS`). Alle anderen werden zu `/login/` bzw. `/` geleitet. Oben sitzt eine BETA-Leiste mit **Deploy** und **Verwerfen**.
4. Klick auf **Deploy** startet über die Funktion `beta` den Workflow `beta-deploy.yml` ("Beta veröffentlichen"): `staging.zip` wird in den Hauptordner entpackt (alte App-Dateien werden vorher entfernt wie früher), `beta/` und `staging.zip` werden gelöscht. Live nach ca. 1 bis 2 Minuten. **Verwerfen** löscht nur Beta und `staging.zip`.
5. Die Beta-Seite hat einen eigenen Service Worker (`/beta/sw.js`, Cache-Name mit Präfix `beta-`); der Live-Service-Worker ignoriert `/beta/`.

**Pflichten der KI:**
- **Am Ende jeder Nachricht mit Änderung den Beta-Link nennen:** „Zum Testen: https://raetslio.github.io/beta/ (nur als Oberadmin angemeldet). Gefällt es dir, klicke oben auf Deploy.“
- Weiter absolute Pfade schreiben (`/css/x.css`). Pfade NICHT per Code zusammensetzen (z. B. `'/' + name + '/'`): Das Umschreiben findet nur feste Texte. Neue Seiten oder Ordner auf oberster Ebene funktionieren automatisch.
- Beta und Live teilen sich dieselbe Datenbank und dieselben Edge-Funktionen. SQL-Änderungen wirken sofort (Nutzer führt sie vor dem Testen aus). Edge-Funktionen im ZIP werden erst nach **Deploy** deployt. Braucht eine Beta-Änderung eine neue Funktionsversion, kann sie vorher nicht getestet werden: Das der KI-Nachricht deutlich hinzufügen.
- Neuigkeiten-Datei und Mail: Die Datei kommt erst mit Deploy in den Hauptordner und ist erst dann für die Montags-Mail relevant.

**ZIP-Format:**
- Dateien direkt auf oberster Ebene im ZIP (`index.html` ganz oben, kein Extra-Ordner), Name `raetslio.zip`.
- Nicht ins ZIP: `.github/` (inkl. `.github/scripts` und `.github/beta`). Workflow-Dateien kann der Workflow nicht schreiben, die lädt der Nutzer von Hand hoch. Wurde etwas in `.github/` geändert, gib die Dateien zusätzlich einzeln aus.
- Supabase-Edge-Funktionen (`supabase/functions/...`) liegen im ZIP; `deploy-functions.yml` deployt neue/geänderte Funktionen automatisch nach dem Deploy. Ob mit oder ohne JWT-Prüfung, steht in `supabase/config.toml` (`[functions.NAME]` mit `verify_jwt = true/false`; ohne Eintrag = true). Bei jeder neuen Funktion dort den Eintrag ergänzen.
- Alle anderen Dateien, die nicht nur auf GitHub gehören (z. B. SQL, `gmail-inbound.gs`), gibt die KI weiterhin zusätzlich separat aus, dazu eine Anleitung für die Einrichtung am iPhone.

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


## FAQ pflegen (Hilfe-Seite)

- Die Hilfe-Seite (`/support/`, Menüpunkt „Hilfe“) hat links den Tab FAQ und rechts den Tab Support. Die FAQ steht als `<details class="faq-item">` in `app-body.html` (Bereich `#faq-list`, gegliedert mit `<h3 class="faq-cat">`), die Suche und die Tabs in `js/app-menu.js`.
- **Pflicht bei neuen Funktionen:** Wenn eine neue Funktion, Rätselart, Anmeldeart oder Einstellung für Nutzer Fragen aufwerfen könnte, ergänzt die KI dazu einen FAQ-Eintrag (Frage und Antwort, passende Kategorie). Ändert sich eine Funktion, werden die betroffenen Einträge angepasst. Im Archiv und in der Chat-Nachricht nennt die KI den neuen oder geänderten FAQ-Eintrag. Ist keiner nötig, sagt sie das kurz.
- Routen: Nach Änderungen an Titeln oder Routen `python3 tools/build-routes.py` ausführen und danach prüfen, dass `sitemap.xml` weiterhin `/geschichten/` enthält.
