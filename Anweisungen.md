# Anweisungen für die KI, die die Website erstellt (bei jeder Änderung lesen)

## 1. Ausgabe
- Alle Dateien als ZIP ausgeben, so dass der Workflow `entpacken.yml` sie korrekt entpackt: Dateien direkt auf oberster Ebene im ZIP (`index.html` ganz oben, kein Extra-Ordner), Name `raetslio.zip`.
- Nicht ins ZIP: `.github/` (Workflow-Dateien kann der Entpack-Workflow nicht schreiben, die lädt der Nutzer von Hand hoch). Wurde eine Workflow-Datei oder eine Supabase-Datei außer den Edge-Funktionen (z. B. SQL) geändert, gib sie zusätzlich einzeln aus.
- Supabase-Edge-Funktionen (`supabase/functions/...`) werden NICHT mehr separat ausgegeben: Sie liegen im ZIP und der Workflow `deploy-functions.yml` deployt neue/geänderte Funktionen automatisch. Ob sie mit oder ohne JWT-Prüfung laufen, steht in `supabase/config.toml` (`[functions.NAME]` mit `verify_jwt = true/false`; ohne Eintrag = true). Bei jeder neuen Funktion dort den Eintrag ergänzen.
- Alle anderen Dateien, die nicht nur auf GitHub gehören (z. B. SQL, `gmail-inbound.gs`), gibt die KI weiterhin zusätzlich separat aus. Zusätzlich auch eine Anleitung für die Einrichtung am iPhone.

## 2. Cache-Nummer erhöhen
Bei jeder Änderung an der App in `sw.js` die Konstante `VERSION` (z. B. `raetslio-v166`) um 1 erhöhen, sonst bekommen Nutzer die Änderung nicht.

## 3. Neuigkeiten-Datei (in jedem ZIP mit sichtbaren Änderungen Pflicht)
- Es geht nur noch EINE Neuigkeiten-Mail pro Woche raus (montags 1 Uhr, für die Woche davor Montag bis Sonntag).
- Pfad: `Neuigkeiten/neu-ANFANGSDATUM-ENDDATUM.html` (JJJJ-MM-TT), Anfang = Montag, Ende = Sonntag der Woche, in der heute (Europe/Berlin) liegt. Beispiel: `neu-2026-11-30-2026-12-06.html`.
- Aufbau: `<h1>` = Überschrift der Mail, `<h2>` = Zwischenüberschrift je Thema, `<p>` = Absatz. Keine Stichpunkte (`<li>`): ausführlicher Fließtext mit Absätzen, der erklärt, was neu ist, wozu es gut ist und wie man es benutzt. Nur Text, kein HTML in den Absätzen (Zeilenumbruch mit `<br>` ist erlaubt).
- Gibt es für diese Woche schon eine Datei: nur neue `<h2>`/`<p>` unten ergänzen, nichts ersetzen oder löschen.
- Alle älteren Dateien im Ordner `Neuigkeiten` bleiben im ZIP (Änderungsarchiv), auch die alten Tages-Dateien `neu-JJJJ-MM-TT.html`.
- Der Workflow `news-mail.yml` schickt die Datei der letzten Woche montags um 1 Uhr nachts per Mail an die Nutzer. Die Supabase-Funktion `news` baut die Mail daraus.
- Inhalt: nur, was für Nutzer sichtbar und wichtig ist (neue Funktionen, Rätsel, Verbesserungen).
- NICHT hineinschreiben: Technisches und Internes wie Anweisungen-Datei, Workflows, Supabase, Cache-Nummer, Code, Tests, Umbauten ohne sichtbare Wirkung.
- Gab es diese Woche nur Internes: KEINE Neuigkeiten-Datei anlegen (es geht dann keine Mail raus). Ältere Dateien trotzdem im ZIP lassen.

## 4. Änderungen dokumentieren (bei jeder Änderung Pflicht)
- Ordner `Änderungen`, Datei `Archiv.md`: Jede Änderung an der Website bekommt einen Eintrag mit Datum (JJJJ-MM-TT, Europe/Berlin), Titel und Erklärung (was, warum, welche Dateien).
- Neuester Eintrag steht oben in der Tabelle. Nichts löschen oder umschreiben, nur ergänzen. Mehrere Änderungen am selben Tag: je ein eigener Eintrag.
- Im Archiv steht ALLES: sichtbare Änderungen genauso wie Internes (Cache-Nummer, Supabase, Workflows, Umbauten ohne sichtbare Wirkung). Das ist der Unterschied zur Neuigkeiten-Datei.
- Der Ordner `Änderungen` (mit `LIES-MICH.txt` und `Archiv.md`) bleibt immer vollständig im ZIP.
- **Kaputte Ordnernamen:** GitHub oder das Entpacken des ZIPs zerstört Umlaute in Namen (woran es genau liegt, ist nicht sicher) (aus `Änderungen` wird z. B. `#U00c4nderungen`). Kommt ein Ordner oder eine Datei so an, wird der kaputte Umlaut wieder in den richtigen Umlaut zurückverwandelt, nicht durch ae/oe/ue ersetzt: `#U00c4` = Ä, `#U00e4` = ä, `#U00d6` = Ö, `#U00f6` = ö, `#U00dc` = Ü, `#U00fc` = ü, `#U00df` = ß (also `#U00c4nderungen` wird wieder `Änderungen`). Vorher prüfen, ob schon ein richtig benannter Ordner existiert, und dann den Inhalt zusammenführen statt zwei Ordner zu haben. Heißt der Ordner oder die Datei schon richtig (z. B. `Änderungen`), ist nichts zu tun.
