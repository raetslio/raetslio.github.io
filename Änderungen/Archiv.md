# Änderungsarchiv

Neueste Änderung oben. Format je Eintrag: Datum, Titel, Erklärung.

| Datum | Titel | Erklärung |
|---|---|---|
| 2026-12-05 | Wöchentliche Backup-Mail | Neuer Workflow `.github/workflows/backup-mail.yml` (nur auf GitHub, nicht im ZIP): sonntags 4 Uhr Mail mit `raetslio-backup-DATUM.zip` (alle Dateien inkl. supabase, direkt als `raetslio.zip` hochladbar) und `github-workflows-DATUM.zip` (Ordner `.github`). Liest nur das Repo, ändert nichts an Repo oder Supabase. Braucht die Repo-Geheimnisse `BACKUP_SMTP_USER`, `BACKUP_SMTP_PASSWORD`, `BACKUP_EMAIL`. |
| 2026-12-05 | Änderungsarchiv eingeführt | Neuer Ordner `Änderungen` mit `LIES-MICH.txt` und dieser Datei. `Anweisungen.md` verlangt jetzt bei jeder Änderung einen Eintrag hier. |
| 2026-12-05 | Neuigkeiten-Mail überarbeitet | `Neuigkeiten/neu-2026-11-30-2026-12-06.html` auf die vom Nutzer abgestimmte Fassung gebracht: sechs Abschnitte, Design-Abschnitt als „Kleine Änderungen am Aussehen“ bescheidener formuliert, ohne Feedback-Satz und ohne Satz zum Einblenden der Inhalte. |
| 2026-12-05 | Suchsel-KI mit Ausweichmodell | `supabase/functions/suchsel-woerter/index.ts`: Standard ist jetzt erst `gemini-3.5-flash-lite`, bei Überlastung oder Fehler `gemma-4-26b-a4b-it`. Über `GEMINI_MODEL` (Komma-getrennt) änderbar. Jeder Versuch bricht nach 20 s ab. Grund: Gemma war langsam und oft ausgelastet. Muss in Supabase neu deployt werden. |
| 2026-12-05 | Untere Leiste ohne Schatten, mit Hintergrundfarbe | `css/polish.css`: Schatten der Leiste entfernt (Safari-Leiste darunter schnitt ihn hart ab). Stattdessen im hellen Modus leichtes Grau (`#e4e6e8`), im dunklen etwas heller als die Seite (`#2b3035`). Keine Umrandung. |
| 2026-12-05 | Option „Kräftigere Farben“ | Konto → Design → Bedienung. `js/account-src/04-sync.js` (Schalter), `js/sidebar.js` (Klasse `rs-vivid`), `css/polish.css` (Farben). Schrift richtig schwarz bzw. weiß, Akzentfarben kräftiger, keine Rahmen. Pro Gerät gespeichert. `js/account.js` neu gebaut. |
| 2026-12-05 | Barrierefreiheit versucht und wieder entfernt | Schalter „Größere Schrift“, „Mehr Kontrast“, „Bedienung per Tastatur“ waren kurz eingebaut und wurden auf Wunsch komplett wieder entfernt (Code, CSS, Neuigkeiten-Text). |
| 2026-12-05 | `polish.css` in allen Hauptseiten eingebunden | Die Datei fehlte in 15 Seiten (u. a. sudoku, start, konto, heft), weil der Einbau Seiten mit `heft-polish.css` übersprungen hatte. Dadurch griffen Feinschliff, Animationen und die Korrekturen dort nicht. |
| 2026-12-05 | Druckvorschau ohne runde Ecken unten | `css/polish.css`: Auf dem Handy (bis 700 px) hat das Fenster der Druckvorschau unten gerade Ecken. |
| 2026-12-05 | Auswahlleisten: Wischen deutlicher und zuverlässiger | `css/start.css`: Leisten mit Wischer (`.segmented.rs-lq`) haben `touch-action: none`, keinen Schatten am gewählten Eintrag und beim Drüberfahren (ohne Loslassen) einen getönten, fetten, größeren Eintrag mit Rahmen (hell und dunkel). |
| 2026-12-05 | Vergrößerung beim Wischen über die untere Leiste repariert | `css/redesign.css`: zwei Regeln gelöscht, die die Vergrößerung der Symbole (`.rs-am-hover`) auf 1,08 begrenzten bzw. die Textvergrößerung aufhoben. `css/polish.css`: Regel entfernt, die dasselbe überschrieb. |
| 2026-12-05 | Feinschliff und neue Animationen für alle Seiten | Neue Datei `css/polish.css`, eingebunden in alle Unterseiten (auch answer, ato, advent, hist, inaktiv, status): weichere Schatten, sanfte Schaltflächen-Reaktion, gestaffeltes Einblenden von Inhalten, Pop bei Fenstern. Bei „Bewegung reduzieren“ (System oder Konto) komplett abgeschaltet. Cache-Liste in `sw.js` ergänzt. |
| 2026-12-05 | Weniger leerer Platz unter den Rätseln | `css/start.css`: unterer Abstand der Seitenhülle von 64 px auf 16 px (`var(--space-sm)`) gesenkt, Platz für die Leiste bleibt eingerechnet. Behebt zu weites Scrollen. |
| 2026-12-05 | Cache-Nummer | `sw.js` `VERSION` bei jeder dieser Änderungen erhöht (von `raetslio-v195` auf `raetslio-v212`). |
