# Rätslio? – Projektübersicht

Rätslio? ist eine statische Web-App (GitHub Pages, `https://raetslio.github.io/`) mit Sudoku, Suchsel, Binoxxo, Labyrinth, Hitori, Zahlenmauer, Magischem Quadrat, einer Startseite und einem Rätselheft mit PDF-Export. Sie braucht **keinen Build-Schritt** für den Betrieb: Dateien auf einen Webserver legen, fertig. Wegen der absoluten Pfade (`/sudoku/`, `/css/…`), der Anmeldepflicht und des Service Workers läuft sie nur über einen Webserver (`https://` oder `localhost`), nicht per Doppelklick auf eine Datei.

## Seitenaufbau

Die App besteht aus **einer gemeinsamen Oberfläche `app-body.html`** (Markup und Skript-Reihenfolge, wird von jeder Seite per Skript eingebunden) und **einer Kopf-Vorlage `sudoku/index.html`** (Meta, Stile, Lade-Skript). Aus ihr erzeugt `python3 tools/build-routes.py` (Aufruf im Hauptordner) für jede Unterseite einen Ordner mit eigener `index.html`, eigenem Titel und eigener Beschreibung:

- Startseite: `/start/` (Kacheln der Rätselarten, Profil, Zähler für angefangene Rätsel, Verläufe und Hefte)
- Rätselarten: `/sudoku/`, `/suchsel/`, `/binoxxo/`, `/labyrinth/`, `/hitori/`, `/zahlenmauer/`, `/magisches-quadrat/`
- Rätselheft und Verläufe: `/heft/`, `/spiele/` (Spielverlauf), `/verlauf/` (Druckverlauf)
- Support: `/support/` (Formular, auch ohne Anmeldung nutzbar; dort mit E-Mail-Feld; nicht in der Sitemap, per `robots.txt` gesperrt)
- Konto: `/login/`, `/einstellungen/` (beide nicht indexierbar)
- Notfall: `/ato/` (Account Takeover, eigenständige Seite ohne `app-body.html`, ohne Anmeldung, nicht indexierbar; siehe „Notfall-Code“)
- Admin-Protokoll: `/hist/` (nur Admin, nicht indexierbar, eigenständige Seite ohne `app-body.html`)
- Support-Antworten: `/answer/` (Liste aller Nachrichten) und `/answer/<ID>/` (nur für den Admin, alle anderen werden zu Rätslio? weitergeleitet, eigenständige Seite ohne `app-body.html`, nicht indexierbar; siehe „Support“)

Das Skript schreibt auch `sitemap.xml` neu. Nach jeder Änderung an `sudoku/index.html` muss das Skript laufen, damit alle Unterseiten gleich bleiben. **Achtung:** `/start/` steht nicht in `ROUTES` und wird vom Skript nicht erzeugt. `start/index.html` ist eine Kopie von `sudoku/index.html` mit eigenem Titel, eigener Beschreibung, `canonical` und `og:`-Tags; Änderungen am Kopf müssen dort von Hand nachgezogen werden. Die `index.html` im Hauptordner leitet nur auf `/start/` weiter, `404.html` leitet unbekannte Adressen um.

`tools/ui-sidebar.py` war eine einmalige Umstellung auf das Seitenmenü und die Rätsel-Einstellungen (läuft idempotent auf `sudoku/index.html`).

## Ordner

| Ordner / Datei | Inhalt |
| --- | --- |
| `app-body.html` | Gemeinsame Oberfläche: Seitenmenü, Spielbereiche, Fenster, Reihenfolge der Skripte |
| `sudoku/index.html` | Kopf-Vorlage für alle Unterseiten (nur Meta-Daten unterscheiden sich) |
| `start/index.html` | Startseite, von Hand gepflegte Kopie der Kopf-Vorlage (siehe oben) |
| `answer/index.html` | Admin-Seite zum Beantworten von Support-Nachrichten |
| `survey/index.html` | Umfrage zur Reihenfolge der Karten und Vorlieben (Admin kann Ergebnisse herunterladen) |
| `hist/index.html` | Admin-Protokoll (nur Admin, wie `/answer/`): Tabelle aller Admin-Aktionen mit Suche, Filter, CSV, änderbaren Notizen und eigenen Einträgen |
| `supabase/admin_log.sql` | Tabellen `admin_log` (Protokoll, mit Volltext und AID) und `admins` (Admins mit AID; Oberadmin = Geheimnis `SUPER_ADMIN_EMAILS`, sieht auf `/answer/` den Bereich „Admins“) (einmalig im Supabase-SQL-Editor ausführen) |
| `css/` | Aussehen, nach Themen aufgeteilt (siehe unten) |
| `fonts/` | Selbst ausgelieferte Schriften (Outfit, Hanken Grotesk als `.woff2`, siehe `fonts/LIES-MICH.txt`). Kein Abruf bei Google. |
| `js/` | Programmcode, nach Rätselarten und Funktionen aufgeteilt |
| `icons/` | Logo (SVG), App-Symbole, Favicon |
| `tools/` | Hilfsskripte (`build-routes.py`, `build-account.py`, `ui-sidebar.py`) |
| `tests/` | Automatische Tests (`node --test`) |
| `supabase/functions/invite-user/` | Edge Function: Einladung per E-Mail (max. 5 pro Nutzer und Tag) |
| `supabase/functions/support/` | Edge Function: Support-Nachricht aus dem Konto, Mail an dich, Ticket in `support_tickets` |
| `supabase/functions/inbound-mail/` | Edge Function: Mails an Mail.raetslio@gmail.com als Ticket auf `/answer/` eintragen und Mail an iCloud schicken |
| `supabase/gmail-inbound.gs` | Google-Apps-Script im Gmail-Konto: gibt neue Mails an `inbound-mail` weiter |
| `supabase/functions/support-admin/` | Edge Function: Ticket laden und Antwort als Mail senden (nur Admin) |
| `ato/index.html` | Notfall-Seite: mit dem 30-stelligen Code abmelden, Konto löschen, Daten in neues Konto kopieren |
| `supabase/functions/ato/` | Edge Function: Notfall-Code verwalten (Konto > Sicherheit) und Notfall-Aktionen von `/ato/` |
| `supabase/ato.sql` | Tabelle `ato_codes` und Funktion `ato_logout_all` (einmalig im Supabase-SQL-Editor ausführen) |
| `supabase/support_tickets.sql` | Tabelle `support_tickets` (einmalig im Supabase-SQL-Editor ausführen) |
| `manifest.webmanifest` | Angaben für die Installation als Web-App (Start: `/start/`) |
| `sw.js` | Service Worker für die Offline-Nutzung (muss im Hauptordner liegen) |
| `Neuigkeiten/` | Änderungsarchiv: pro Tag `neu-JJJJ-MM-TT.html` (`<h1>` + `<li>`-Liste). Muss in jedem ZIP liegen; mehrere Änderungen am Tag werden ergänzt |
| `.github/workflows/news-mail.yml` | Verschickt um 1 Uhr die Neuigkeiten von gestern (Test: Datum und Adresse eingebbar) |
| `supabase/functions/news/` | Edge Function: sendet die Neuigkeiten-Mail (Deploy ohne JWT-Prüfung, Geheimnis `ADVENT_SECRET`) |
| `.github/workflows/entpacken.yml` | Entpackt eine hochgeladene `raetslio.zip` ins Repo (siehe „Aktualisieren“) |
| `.github/workflows/tests.yml` | Führt bei jedem Push und Pull-Request die Tests aus |

## Stile (`css/`)

Reihenfolge in der Seite:

`fonts.css` (Schriften) → `tokens.css` (Farben, Schriften, Abstände, Dunkelmodus) → `base.css` (Grundlagen, Kopfzeile) → `components.css` (Schaltflächen, Panels, Formulare) → `board.css` (Spielfelder) → `modals.css` (Fenster, Druckansicht) → `extensions.css` (Binoxxo, Labyrinth, neue Rätselarten, Heft, Verläufe, Animationen, Dunkelmodus-Feinschliff) → `heft-polish.css` (Rätselheft: Seitenverwaltung, Vorschau, iPhone, Druck) → `sidebar.css` (Seitenmenü und Kopfzeile) → `start.css` → `redesign.css` (zuletzt geladene Gestaltungsschicht: Flächen, Schaltflächen, Spielfelder, Fenster; nur `@media screen`, Druck/PDF bleiben unberührt)

## Programmcode (`js/`)

Die Dateien werden **in genau dieser Reihenfolge** geladen (steht so in `sudoku/index.html`). Sie teilen sich einen gemeinsamen Bereich: Funktionen und Variablen einer Datei sind in den folgenden Dateien sichtbar.

1. `host-fallback.js` – Speicher-Schnittstelle (im Kopf der Seite)
2. **Grund-App:** `core/constants.js` · `core/persistence.js` · `core/theme-mode.js` · `core/instructions.js` · `puzzles/sudoku.js` · `puzzles/wortsuche.js` · `print/print-modal.js` · `core/init.js`
3. **Erweiterungen** (strikter Modus): `common.js` · `puzzles/binoxxo-logic.js` · `puzzles/labyrinth-logic.js` · `puzzles/binoxxo-online.js` · `puzzles/labyrinth-online.js` · `heft/*` (`heft-data`, `heft-texts`, `svg-helpers`, `heft-build`, `heft-ui`, `heft-polish`) · `print/print-extra.js` · `puzzles/sudoku-notes.js` · `print/pdf-export.js` · `history/*` (`print-history`, `play-history`, `share`, `extras`) · `puzzles/new-puzzles-*.js` (Logik, Online, Druck, Register für Hitori, Zahlenmauer, Magisches Quadrat) · `puzzles/raetslio-logic.js` · `puzzles/raetslio-online.js` (Rätslio, noch vor dem Register) · `modes-init.js`
4. `sidebar.js` – Seitenmenü: öffnen/schließen, Wischgesten, Tastatur
5. `pwa.js` – meldet den Service Worker an
6. Supabase-Bibliothek (von jsdelivr) → `account.js` – Konto, Anmeldung, Synchronisierung

Jede Datei beginnt mit einem Kopf, der erklärt, wofür sie da ist.

## Rätselheft

`js/heft/` enthält das Heft: `heft-data.js` (Rätsel erzeugen und verwalten), `heft-texts.js` (Anleitungen, Einleitung), `svg-helpers.js`, `heft-build.js` (Seiten, Titelseite, Inhaltsverzeichnis) und `heft-ui.js` (Bedienoberfläche, Export). `heft-polish.js` ergänzt das Verschieben von Rätseln per Ziehen (Maus und Finger) oder Tastatur (Alt + Pfeil, Pos1, Ende), eine Ladeanzeige der Vorschau und die Bedienung der Vorschau per Tastatur. Formate: A4 oder A5 (als Broschüre, vier Seiten pro A4-Blatt).

## Anmeldepflicht

Alle Rätselseiten sind nur mit Konto nutzbar. Ohne Anmeldung leitet ein kleines Skript im Kopf jeder Seite (und `js/account.js`) auf `/login/` um; nach der Anmeldung geht es zur ursprünglichen Seite zurück (`?next=`). Abschalten: in `js/account.js` `GATE = false` setzen (und den Block „Anmeldepflicht (Teil 1)“ im Kopf von `sudoku/index.html` entfernen, danach `build-routes.py` ausführen). In Supabase muss `https://raetslio.github.io/login/` unter *Authentication → URL Configuration → Redirect URLs* erlaubt sein.

„Mein Konto“ ist die eigene Seite `/einstellungen/`; Passkey- und Passwort-Einrichtung erscheinen als Fenster. Die Datenbank-Tabellen und Berechtigungen (Row Level Security) müssen in Supabase eingerichtet sein; die Einladungsfunktion wird mit `supabase functions deploy invite-user` bereitgestellt.

## Support

Nutzer schreiben über `/support/` an den Support, angemeldet oder ohne Anmeldung (ohne Anmeldung ist `/support/` die einzige offene Seite, ohne Menü und Leiste; das Formular fragt dann nach der E-Mail-Adresse, die in der Mail als „nicht bestätigt“ steht; Schutz: verstecktes Feld, höchstens 3 Nachrichten je E-Mail und Tag, höchstens 30 anonyme Nachrichten pro Tag) (Aufruf `sb.functions.invoke('support')` in `js/account-src/05-api.js`). Die Funktion `support` prüft die Anmeldung (falls vorhanden), legt ein Ticket mit zufälliger Answer-ID in `support_tickets` an (angemeldet: höchstens 5 Nachrichten pro Nutzer und Tag, höchstens 4000 Zeichen), und schickt dir per Gmail eine Mail mit dem Link `https://raetslio.github.io/answer/<ID>/`. Dort antwortest du: `answer/index.html` ruft `support-admin` auf, das nur für die in `ADMIN_EMAILS` (Standard: `SUPPORT_TO` bzw. `GMAIL_USER`) eingetragenen Konten arbeitet, das Ticket lädt und die Antwort als HTML-Mail an den Nutzer sendet. Der Nutzer erfährt die ID nie. Die Tabelle hat Row Level Security ohne Richtlinien: nur die Edge Functions (Service-Key) kommen an die Daten.

**Nutzerverwaltung (nur Admin):** `/answer/#nutzer` (Reiter „Nutzer“ auf der Answer-Seite) zeigt alle Konten mit Suche, Registrierung und letzter Aktivität. Je Nutzer: **Nachricht schreiben** (eigene Mail ohne vorherige Support-Anfrage; Absender „Raetslio“, Betreff frei wählbar, im Text steht nirgends „Support“ oder „Antwort“, die Nachricht des Nutzers wird nicht zitiert), **Sperren / Entsperren** (`ban_duration`, der Nutzer kann sich nicht mehr anmelden; eine laufende Sitzung endet spätestens mit dem Zugriffstoken, ca. 1 Stunde) und **Konto löschen** (unwiderruflich, Bestätigung durch Eintippen der E-Mail-Adresse, löscht auch `user_data`). Beim Sperren, Entsperren und Löschen bekommt der Nutzer automatisch eine Mail, mit deinem Grund (optional) oder dem neutralen Text „Wir haben dein Konto gesperrt/gelöscht. Bei Fragen melde dich beim Support.“ (auch beim Entsperren geht eine Mail raus). **Sperre auf Zeit:** beim Sperren optional Tage (1–3650) angeben; Tabelle `account_unlocks` + `pg_cron` (`supabase/account_unlocks.sql`) rufen alle 5 Minuten `support-admin` mit `x-cron-secret` (Secret `CRON_SECRET`) auf, das fällige Konten entsperrt und die Entsperr-Mail sendet (eigener Text oder „Grund: die x Tage, in denen das Konto gesperrt war, sind vorbei.“). Alle Bestätigungen und Eingaben laufen direkt auf der Seite, keine Geräte-Popups. Admin-Konten (`ADMIN_EMAILS`) lassen sich nicht sperren oder löschen. Technik: Aktionen `users`, `block`, `unblock`, `delete_user`, `message` in `support-admin`; jede Aktion prüft zuerst die Admin-Berechtigung.

**Antworten per E-Mail:** Wer auf eine Rätslio?-Mail antwortet oder sonst an `Mail.raetslio@gmail.com` schreibt, landet automatisch auf `/answer/` (Thema „E-Mail-Antwort“, Betreff steht oben in der Nachricht) und du bekommst eine Mail an `Mail.raetslio@icloud.com` mit dem Link zum Antworten. Technik: Ein Apps-Script im Gmail-Konto (`supabase/gmail-inbound.gs`, Minuten-Trigger) ruft die Funktion `inbound-mail` mit dem Geheimnis `INBOUND_SECRET` auf. Automatische Mails (Rückläufer, no-reply, Auto-Antworten, eigene Mails) werden übersprungen, die Answer-ID wird per HMAC aus der Gmail-Nachrichten-ID gebildet (keine Doppelten), höchstens 10 Mails je Absender und 100 pro Tag. Diese Tickets zählen nicht gegen die Limits des Support-Formulars. Einrichtung: Kopf der beiden Dateien, Deploy mit `supabase functions deploy inbound-mail --no-verify-jwt`.

Einrichten: `supabase/support_tickets.sql` im SQL-Editor ausführen, Geheimnisse setzen (`GMAIL_USER`, `GMAIL_APP_PASSWORD`, optional `SUPPORT_TO`, `ADMIN_EMAILS`, Einzelheiten im Kopf der Funktionsdateien) und mit `supabase functions deploy support` sowie `supabase functions deploy support-admin` bereitstellen.

## Notfall-Code (Konto-Übernahme)

Unter *Konto > Sicherheit* kann man einen **30-stelligen Notfall-Code** erstellen (Quelle: `js/account-src/05b-ato.js`, Block `#acct-atobox`). Erstellen, Erneuern und Deaktivieren verlangen das Passwort; die Edge Function `ato` prüft es serverseitig (Anmeldung mit Wegwerf-Sitzung, Turnstile-Token wird durchgereicht). Nur für Konten mit E-Mail/Passwort.

Mit **dem Code allein** (ohne Konto-ID, E-Mail und Passwort) geht es auf `/ato/`: 1. auf allen Geräten abmelden (`ato_logout_all` löscht Sitzungen und Refresh-Tokens), 2. neues Konto mit neuer E-Mail und neuem Passwort erstellen, `user_data` wird kopiert (das alte Konto bleibt bestehen), 3. Konto löschen (mit Rückfrage, ob vorher Schritt 2 gemacht werden soll).

- Gespeichert wird nur `SHA-256(code:ATO_PEPPER)` in `ato_codes`; der Code wird einmal angezeigt. 30 Zeichen aus 32 = 150 Bit. Falsche Eingaben werden 0,9 s verzögert, eine Sperre gibt es bewusst nicht (ein Angreifer könnte sonst den Besitzer aussperren).
- **Neuer Code:** alle bisher unbegrenzten Codes bekommen `valid_until = jetzt + 30 Tage`, der neue gilt unbegrenzt. **Deaktivieren:** alle unbegrenzten Codes laufen in 30 Tagen aus. Ein neuer Code reaktiviert. Abgelaufene Codes werden beim Laden des Status gelöscht.
- Konto löschen entfernt die Codes (`on delete cascade`).
- Es werden nie E-Mails verschickt (weder beim Erstellen, Erneuern, Deaktivieren noch auf `/ato/`).
- Das neue Konto wird mit bestätigter E-Mail angelegt (`email_confirm: true`, Flags `pw_set`, `prof_done`), die Adresse wird deshalb auf `/ato/` zweimal abgefragt.
- Bereits ausgestellte Zugriffstoken (JWT) laufen erst nach ihrer Gültigkeit ab (Supabase-Standard 1 Stunde); ein Abmelden von `/ato/` ist deshalb nicht in derselben Sekunde wirksam.

Einrichten: `supabase/ato.sql` im SQL-Editor ausführen, `supabase functions deploy ato --no-verify-jwt` (optional `supabase secrets set ATO_PEPPER=...`).

## Raster-Zoom

Sudoku und Suchsel haben einen eigenen Regler. Alle anderen Rätselarten (Binoxxo, Labyrinth, Hitori, Magisches Quadrat, Zahlenmauer, Rätslio) bekommen ihn oben über dem Spielfeld von `js/rs-zoom.js` (60–200 %, Wert je Rätselart in `localStorage` unter `rs_zoom_<Art>`, Doppelklick auf die Anzeige setzt 100 % zurück).

## Rätslio (eigene Rätselart des Hauses)

Rätslio ist ein eigenes Rätsel von uns („Zwillingsweg“): Das Feld besteht aus zwei gespiegelten Hälften (2n × n Felder). Man zeichnet links einen Weg von S nach Z, ein Zwilling läuft gleichzeitig denselben Weg auf der rechten Hälfte (von S′ nach Z′) mit vertauschten Richtungen (rechts ↔ links, oben/unten gleich). Beide dürfen kein Hindernis berühren, das Feld nicht verlassen und sich nicht kreuzen (kein gemeinsames Feld, die Mittellinie ist deshalb tabu), und kein Weg läuft über sich selbst. Die Hindernisse beider Hälften sind verschieden; nutzbar ist ein Feld nur, wenn es links frei **und** das gespiegelte Feld rechts frei ist.

- **Logik** (`js/puzzles/raetslio-logic.js`): `rlCreate` erzeugt zuerst einen Weg ohne Abkürzungen, nimmt dann so lange weitere nutzbare Felder dazu, wie die Lösung eindeutig bleibt (`rlSolve` zählt Wege bis 2; je höher die Stufe, desto mehr nutzbare Felder), und verteilt die Hindernisse der übrigen Felder zufällig auf links, rechts oder beide. `rlAnalyze` prüft einen Weg nach den Regeln.
- **Online** (`raetslio-online.js`): SVG-Spielfeld, Weg per Ziehen oder Pfeiltasten, Rücktaste und „Schritt zurück“. **Nur online:** Rätslio gibt es bewusst nicht im Heft und nicht im Druck; der Eintrag `raetslio` in `NXT` dient nur dem Spielverlauf und dem Teilen, der Druckknopf ist in dieser Ansicht ausgeblendet. Größen 5 bis 18 je Hälfte, vier Stufen bis „Experte“ (dort sind so viele Felder nutzbar, wie die Eindeutigkeit zulässt).
- Eindeutigkeit wird in `tests/puzzles.test.js` mit einem eigenen Zähler für alle Größen (5, 8 und 12 je Hälfte) und Stufen geprüft.
- Ein Vorläufer mit genau dieser Regel-Kombination wurde bei der Einführung nicht gefunden (ähnlich sind nur Spiegel-Labyrinthe aus Computerspielen). Rätslio ist als Hausrätsel an erster Stelle im Menü, auf der Startseite und in der unteren Leiste.

## Neue Rätselart hinzufügen (Kurzfassung)

1. Logik und Spielzustand: neue Datei in `js/puzzles/` anlegen.
2. Zeichnen für den Druck und Eintrag im Register `NXT` (siehe `puzzles/new-puzzles-registry.js`) – damit funktionieren Heft, Druckfenster, Druckverlauf und Spielverlauf.
3. Tab und Ansicht in `sudoku/index.html` ergänzen, die neue Datei in die Skript-Liste in `app-body.html` eintragen, die Seite in `ROUTES` von `tools/build-routes.py` aufnehmen und das Skript ausführen.
4. Datei in `sw.js` unter `APP_FILES` aufnehmen und die Versionsnummer erhöhen.

## Aktualisieren über GitHub

`raetslio.zip` im Hauptordner des Repos hochladen (oder den Workflow „ZIP entpacken“ von Hand starten). Der Workflow `entpacken.yml` startet nur, wenn sich `raetslio.zip` ändert, und arbeitet so:

1. Er prüft, dass die ZIP-Datei heil ist und `index.html` auf **oberster Ebene** im ZIP liegt (nicht in einem Unterordner, wie bei einem GitHub-Download). Sonst bricht er mit einer Fehlermeldung ab.
2. Er löscht `css/`, `js/`, `icons/` sowie `index.html`, `sw.js`, `manifest.webmanifest`, `README.md`, `logo.svg` und `logo-icon.svg`.
3. Er entpackt das ZIP darüber (vorhandene Dateien werden überschrieben) und löscht das ZIP.
4. Er committet und pusht die Änderungen als `github-actions[bot]`.

**Wichtig:** Dateien, die nicht in der obigen Liste stehen (Unterseiten wie `sudoku/`, `start/`, `answer/`, `tools/`, `tests/`, `supabase/`, `app-body.html`, `404.html`, `sitemap.xml` …), werden nur überschrieben, aber nicht gelöscht. Entfernte Dateien dort bleiben im Repo und müssen von Hand gelöscht werden. Weil die README bei jedem Update ersetzt wird, muss eine README-Änderung immer **im ZIP** stehen, eine Änderung nur im Repo geht beim nächsten Update verloren.

## Untere Leiste

- **Eine Leiste für Handy-Bildschirme (bis 640 px):** `#rs-appnav` mit **Start, Rätslio, Konto, Mehr** (Sudoku steht weiterhin im Menü und auf der Startseite). „Mehr“ öffnet `#rs-appmore` mit **Abmelden, Support** und dem Umschalter **Hell / Dunkel / Gerät**.
- **Im Browser:** klassisch, volle Breite am unteren Rand.
- **Als Web-App auf dem iPhone** (zum Home-Bildschirm hinzugefügt, `display-mode: standalone`): schwebend, abgerundet, als Glas. Welche Optik gilt, entscheidet nur `css/start.css`. Man kann mit dem Finger über die Leiste wischen: Der Eintrag unter dem Finger wird beim Loslassen geöffnet. Logik in `js/app-menu.js`.
- **Support-Seite `/support/`:** eigene Ansicht `#view-support` (Modus `support` in `js/modes-init.js`, Route in `tools/build-routes.py`), im Seitenmenü ganz unten unter „Konto“. Versand über `RSAUTH.supportPost` (aus `js/account-src/05-api.js`) und die Edge Function `support`. Der Modus wird nie als „zuletzt geöffnet“ gespeichert. In „Mein Konto“ steht nur noch ein Link zur Support-Seite.

## Ladezustand und Fehlerfälle

- **Anmeldeprüfung:** Ist eine gespeicherte Anmeldung vorhanden, bleibt der Inhalt bis zur Prüfung verborgen. Dabei zeigt die Seite Logo und Ladering (Klasse `rs-gating`, Stile im Kopf-Skript). Antwortet der Dienst nicht, wird die Seite nach spätestens 5 Sekunden freigegeben.
- **Totalausfall:** Lässt sich `app-body.html` nicht laden, erscheint eine gestaltete Fehlerseite mit „Neu laden“ und, falls die App schon zwischengespeichert ist, „Offline weiterspielen“.
- **Ohne JavaScript:** Ein `<noscript>`-Hinweis erklärt, dass JavaScript nötig ist.
- Diese drei Bausteine stehen im Kopf von `sudoku/index.html` (und von Hand in `start/index.html` und `konto/index.html`); die übrigen Seiten erzeugt `build-routes.py`.

## Hinweise

- Offline-Nutzung und Installation als App funktionieren nur über `https://` (oder `localhost`).
- Nach jeder Änderung an der App in `sw.js` die Zahl bei `VERSION` erhöhen (aktuell `raetslio-v139`), sonst bleibt der alte Zwischenspeicher aktiv.

## Leitlinie

Änderungen halten sich klein und nutzen vorhandene Mechanismen (Spielverlauf, Einstellungen, Routen) statt neue Parallelstrukturen. Ein Rätsel soll in möglichst wenigen Tippen startbar sein; „Neues Rätsel“ steht immer vor den Einstellungen.

## Konto-Skript und Tests

- Gelöschte Hefte merkt sich die Synchronisierung in der Löschliste `heftdel` (Zeile in `user_data`, lokal `rs_hdel_<Konto-ID>`, `js/account-src/04-sync.js`): Alle Geräte entfernen diese Hefte und laden sie nie wieder hoch.
- `js/account.js` wird **nicht von Hand bearbeitet**. Quelle sind die Teile in `js/account-src/` (Kern, Profil, Oberfläche, Sync, API, Start). Nach einer Änderung `python3 tools/build-account.py` ausführen.
- Rein rechnende Hilfsfunktionen (Fehlertexte, Icons, Daten-Zusammenfassung) stehen in `js/account-utils.js`.
- Automatische Tests: `node --test "tests/*.test.js"` im Hauptordner (Node 18 oder neuer, keine Abhängigkeiten). Sie prüfen die Hilfsfunktionen, die Meta-Daten aller Seiten, die Skript-Reihenfolge, den Offline-Cache, die Sitemap und ob `js/account.js` aktuell gebaut ist.
- `.github/workflows/tests.yml` führt die Tests und die Prüfung `python3 tools/build-account.py --check` bei jedem Push und Pull-Request automatisch auf GitHub aus.

## Eindeutigkeit der Rätsel

- Jeder Generator erzeugt nur Rätsel mit **genau einer Lösung** (Rätslio, Sudoku, Binoxxo, Hitori, Magisches Quadrat, Zahlenmauer; das Labyrinth ist ein Baum ohne Schleifen, beim Suchsel wird jedes Wort nur einmal im Gitter zugelassen und doppelte Fundstellen zählen trotzdem).
- Zusätzlich prüft die Seite eine fertig ausgefüllte Lösung **nach den Regeln** und nicht nur gegen die gespeicherte Lösung (Sudoku: `sudokuRulesOk`, Binoxxo: `bxValidFull`; Hitori, Magisches Quadrat und Zahlenmauer prüfen ohnehin nach Regeln). Eine regelkonforme Lösung wird deshalb nie als falsch bezeichnet.
- `tests/puzzles.test.js` erzeugt Rätsel mit dem echten Generator und zählt die Lösungen mit eigenen, unabhängigen Lösern nach.

### Gedruckte Arbeitsblätter und Hefte

Der Druck verwendet dieselben Generatoren wie der Bildschirm, ein gedrucktes Rätsel hat also immer genau eine Lösung (Sudoku bis 55×55, siehe `tests/puzzles-druck.test.js`).

- **Suchsel:** Jedes aufgelistete Wort steht genau einmal im Gitter. Lässt sich ein Doppelfund nicht durch andere Füllbuchstaben beseitigen (Wort steckt in einem anderen, z. B. ROSE in ROSEN, oder zu viele kurze Wörter), wird das kürzeste betroffene Wort aus dem Rätsel genommen und als „nicht eindeutig platzierbar“ gemeldet (Hinweis am Bildschirm und im Heft).
- **Zahlenmauer:** Eindeutig innerhalb der positiven ganzen Zahlen. Das steht auf dem Bildschirm und auf dem Arbeitsblatt.

## Passkey beim Anmelden

Auf Geräten, auf denen ein Passkey eingerichtet oder benutzt wurde (Merker `rs_pk_dev` in `localStorage`), öffnet die Anmeldeseite die Passkey-Abfrage (Face ID / Fingerabdruck) sofort, sobald das Captcha gelöst ist (`autoPasskey` in `js/account-src/06-start.js`). Nicht nach „Abmelden“ (Merker `rs_no_autopk` in `sessionStorage`), nur einmal je Seitenaufruf; bei Abbruch bleibt die normale Anmeldung. Nach Änderungen `python3 tools/build-account.py` ausführen.

## Adventskalender 2026
`/advent/` (Seite, wird nur über `/advent-ID-<ID>/` aus der Mail geöffnet; `404.html` leitet um) und die Edge Function `supabase/functions/advent/` (liefert Rätsel erst ab dem jeweiligen Tag, verschickt täglich um 1 Uhr die Mail an alle nicht gesperrten Konten inkl. Admins). Zeitplan: `.github/workflows/advent-mail.yml`. Geheimnis: `ADVENT_SECRET` (Supabase und GitHub).

Hinweis: Türchen 1–23 sind Sudoku, Zahlenmauer, Binoxxo, Magisches Quadrat und zwei Suchsel (Rätseltypen, die es auch auf Rätslio gibt); Türchen 24 ist das Finale.


**Passwort-Regeln:** mindestens 8 Zeichen mit Groß- und Kleinbuchstaben und Zahl (in Supabase unter Authentication → Passwords aktiviert; `pwRule` in `js/account-src/05-api.js` prüft vorab mit deutscher Meldung).

**Anmelde-Sperre:** Nach 5 falschen Passwörtern innerhalb von 15 Minuten ist die Passwort-Anmeldung für diese E-Mail 15 Minuten gesperrt. Das greift sofort und wirkt geräteweit (Zähler pro E-Mail in Supabase, `supabase/login_lockout_email.sql`; im Browser zusätzlich als Rückfall).

## Zwei-Faktor-Anmeldung (TOTP) und Wiederherstellungscodes

- Konto > Anmeldung: „Zwei-Faktor-Anmeldung“ einrichten (QR-Code, 6-stelliger Code). Teil `js/account-src/05c-mfa.js`; nach Änderungen `python3 tools/build-account.py`.
- Wer einen Authenticator hat, muss ihn nach jeder Anmeldeart bestätigen (Sitzungsstufe aal2, Einstieg über `loggedIn` in `04-sync.js`). Die Datenbank erzwingt das zusätzlich (`supabase/rls_pruefen.sql`, Richtlinie `user_data_mfa`).
- Aktivieren, Deaktivieren und Erneuern der Wiederherstellungscodes verlangen das Passwort (serverseitig in `mfa-recovery` geprüft; Aktionen `verify`, `create`, `disable`; das Anlegen des Authenticators erzwingt zusätzlich ein Datenbank-Trigger auf `auth.mfa_factors` mit Freigabe aus `verify`, siehe `supabase/mfa.sql`). Die Funktion erkennt über `mfa_has_password` (in `supabase/mfa.sql`), ob das Konto ein Passwort hat, und fragt dann Passwort oder E-Mail-Code ab. Wer kein Passwort hat, bestätigt stattdessen mit einem Code per E-Mail (`mailsend`; die E-Mail-Vorlage „Magic Link“ muss `{{ .Token }}` enthalten).
- Wiederherstellungscodes: 10 Einmalcodes, Funktion `mfa-recovery` (`supabase functions deploy mfa-recovery`) und `supabase/mfa.sql`. Ein eingelöster Code entfernt den Authenticator, sodass er neu eingerichtet werden kann.
- Row Level Security: `supabase/rls_pruefen.sql` einschalten/prüfen (jede Tabelle RLS an, `user_data` nur eigene Zeilen).
