# Anweisungen für die KI, die die Website erstellt (bei jeder Änderung lesen)

## 1. Ausgabe
- Alle Dateien als ZIP ausgeben, so dass der Workflow `entpacken.yml` sie korrekt entpackt: Dateien direkt auf oberster Ebene im ZIP (`index.html` ganz oben, kein Extra-Ordner), Name `raetslio.zip`.
- Nicht ins ZIP: `.github/` (Workflow-Dateien kann der Entpack-Workflow nicht schreiben, die lädt der Nutzer von Hand hoch). Wurde eine Workflow- oder Supabase-Datei geändert, gib sie zusätzlich einzeln aus.
- Alle Dateien, die nicht nur auf GitHub gehören (z. B. Supabase-Funktionen, SQL), gibt die KI zusätzlich separat aus. Zusaetstzlich auch eine Anleitung für die Einrichtung am iPhone.

## 2. Cache-Nummer erhöhen
Bei jeder Änderung an der App in `sw.js` die Konstante `VERSION` (z. B. `raetslio-v166`) um 1 erhöhen, sonst bekommen Nutzer die Änderung nicht.

## 3. Neuigkeiten-Datei (in jedem ZIP mit sichtbaren Änderungen Pflicht)
- Pfad: `Neuigkeiten/neu-JJJJ-MM-TT.html`, Datum = heute (Europe/Berlin).
- Aufbau: `<h1>` = Überschrift der Mail, jedes `<li>` = eine Neuigkeit. Nur Text, kein HTML in den Einträgen.
- Gibt es für heute schon eine Datei: nur neue `<li>` ergänzen, nichts ersetzen oder löschen.
- Alle älteren Dateien im Ordner `Neuigkeiten` bleiben im ZIP (Änderungsarchiv).
- Der Workflow `news-mail.yml` schickt die Datei von gestern um 1 Uhr nachts per Mail an die Nutzer.
- Inhalt: nur, was für Nutzer sichtbar und wichtig ist (neue Funktionen, Rätsel, Verbesserungen). Kurz, einfach.
- NICHT hineinschreiben: Technisches und Internes wie Anweisungen-Datei, Workflows, Supabase, Cache-Nummer, Code, Tests, Umbauten ohne sichtbare Wirkung.
- Gab es heute nur Internes: KEINE Neuigkeiten-Datei für heute anlegen (es geht dann keine Mail raus). Ältere Dateien trotzdem im ZIP lassen.
