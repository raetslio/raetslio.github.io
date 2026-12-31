# Anweisungen für die KI, die die Website erstellt (bei jeder Änderung lesen)

## 0. Prompt und Anweisungen befolgen (Pflicht, gilt für jede Nachricht mit Änderung)
- Vor der Arbeit den Prompt des Nutzers und diese Datei (**aus dem Versionen-Ordner**, `versions/<Zielversion>.zip`) vollständig lesen, nicht nur Ausschnitte oder Suchtreffer.
- Widerspricht der Prompt dieser Datei gilt der Prompt.
- Vor dem Antworten jeden Punkt aus Prompt und Anweisungen einzeln prüfen.
- Nur wenn **alles** wirklich befolgt wurde, endet die Nachricht mit: „Ich bestätige, dass ich deinen Prompt und Anweisungen.md (aus dem Versionen Ordner) vollständig und ausführlich gelesen habe und sie komplett befolgt habe. Ich habe […] getan.“ Bei […] konkret aufzählen, was getan wurde.
- Fehlt etwas oder wurde etwas nicht geprüft, diesen Satz **nicht** schreiben, sondern offen nennen, was fehlt und warum.

## 1. Ausgabe und Beta-Ablauf (WICHTIG: nichts geht mehr direkt live)
**So läuft es:**
1. Die KI gibt wie bisher `raetslio.zip` aus. Der Nutzer lädt sie ins Repo hoch.
2. Der Workflow `entpacken.yml` ("ZIP entpacken") entpackt sie NICHT in den Hauptordner, sondern speichert sie als `staging.zip` und baut daraus die **Beta-Seite** unter `/beta/` (`https://raetslio.github.io/beta/`). Das Skript `.github/scripts/beta-build.py` schreibt dabei alle absoluten Pfade (`/css/…`, `/js/…`, `/sudoku/` usw.) auf `/beta/…` um und fügt `beta-guard.js` ein. Eine neue ZIP überschreibt die vorherige Beta.
3. Die Beta sehen nur angemeldete **Oberadmins** (Funktion `beta` prüft `SUPER_ADMIN_EMAILS`). Alle anderen werden zu `/login/` bzw. `/` geleitet. Oben sitzt eine BETA-Leiste mit **Deploy** und **Verwerfen**.
4. Klick auf **Deploy** startet über die Funktion `beta` den Workflow `beta-deploy.yml` ("Beta veröffentlichen"): `staging.zip` wird in den Hauptordner entpackt (alte App-Dateien werden vorher entfernt wie früher), `beta/` und `staging.zip` werden gelöscht. Live nach ca. 1 bis 2 Minuten. **Verwerfen** löscht nur Beta und `staging.zip`.
5. Die Beta-Seite hat einen eigenen Service Worker (`/beta/sw.js`, Cache-Name mit Präfix `beta-`); der Live-Service-Worker ignoriert `/beta/`.

**Pflichten der KI:**
- **Am Ende jeder Nachricht mit Änderung den Beta-Link nennen:** nur „Zum Testen: https://raetslio.github.io/beta/“, ohne Zusätze (nichts zu Oberadmin oder Deploy).
- Weiter absolute Pfade schreiben (`/css/x.css`). Pfade NICHT per Code zusammensetzen (z. B. `'/' + name + '/'`): Das Umschreiben findet nur feste Texte. Neue Seiten oder Ordner auf oberster Ebene funktionieren automatisch.
- Beta und Live teilen sich dieselbe Datenbank. SQL-Änderungen wirken sofort (Nutzer führt sie vor dem Testen aus). Edge-Funktionen sind schon in der Beta testbar: Nach „ZIP entpacken“ läuft automatisch `beta-funktionen.yml` („Beta-Funktionen deployen“). `beta` und `twofa` werden unter ihrem Namen deployt, `support-admin`, `support-chat` und `mfa-recovery` als Kopien `beta-…` (die Beta ruft laut `beta-build.py` `beta-support-admin` und `beta-support-chat` auf). Alle übrigen Funktionen werden erst beim Veröffentlichen deployt; betrifft eine Änderung eine davon, das in der Nachricht deutlich sagen. Vor Aussagen zum Ablauf die Workflows in `.github/workflows` (Repo-ZIP) prüfen.

**ZIP-Format:**
- Dateien direkt auf oberster Ebene im ZIP (`index.html` ganz oben, kein Extra-Ordner), Name `raetslio.zip`.
- Nicht ins ZIP: `.github/` (inkl. `.github/scripts` und `.github/beta`). Workflow-Dateien kann der Workflow nicht schreiben, die lädt der Nutzer von Hand hoch. Wurde etwas in `.github/` geändert, gib die Dateien zusätzlich einzeln aus.
- Supabase-Edge-Funktionen (`supabase/functions/...`) liegen im ZIP; `deploy-functions.yml` deployt neue/geänderte Funktionen automatisch nach dem Deploy. Ob mit oder ohne JWT-Prüfung, steht in `supabase/config.toml` (`[functions.NAME]` mit `verify_jwt = true/false`; ohne Eintrag = true). Bei jeder neuen Funktion dort den Eintrag ergänzen.
- Alle anderen Dateien, die nicht nur auf GitHub gehören (z. B. SQL, `gmail-inbound.gs`), gibt die KI weiterhin zusätzlich separat aus, dazu eine Anleitung für die Einrichtung am iPhone.

## 2. Cache-Nummer erhöhen
Bei jeder Änderung an der App in `sw.js` die Konstante `VERSION` (z. B. `raetslio-v166`) um 1 erhöhen, sonst bekommen Nutzer die Änderung nicht.

## 2a. Versionsnummer (Pflicht bei jeder Cache-Erhöhung)
- **Ausnahme:** Solange 27.0.0 in der Beta entwickelt wird (Deploy am 01.01.2027), bleibt die Version **27.0.0**; nur die Cache-Nummer steigt. Keine 27.0.1 anlegen.
- Die Version steht in `js/version.js` (`window.RS_VERSION`) und erscheint klein unter „Abmelden“ in den Einstellungen. Format: `Haupt.Funktion.Fix`, z. B. `4.4.14`.
- Stellen: 1 = großer Umbau der ganzen Seite (selten). 2 = neue Funktion, Rätselart oder Seite sowie sichtbare Verbesserungen bei Design, Texten oder Bedienung. 3 = Fehlerbehebung, Kleinigkeit oder rein Technisches.
- Wird eine Stelle erhöht, kommen alle Stellen rechts davon auf 0 (aus 4.4.14 wird bei einer neuen Funktion 4.5.0). Jede Erhöhung der Cache-Nummer in `sw.js` erhöht auch die Version, mindestens um die letzte Stelle.
- Die Version steht außerdem im Archiv-Eintrag der Änderung („Version X.X.X“).
- **Am Ende jeder Nachricht, in der etwas geändert wurde, nennt die KI die neue Version:** „Neue Version: X.X.X (Cache vNNN)“.

## 3. Entfallen ab Version 27.0.0
- Es gibt **keine Neuigkeitenmails** und **keine FAQ** mehr. Nichts davon anlegen, ändern oder wieder einbauen.
- In der Chat-Nachricht **nicht** erwähnen: kein „Neuigkeiten: keine Änderung“, kein Hinweis zur FAQ und nichts Ähnliches.

## 4. Änderungen dokumentieren (bei jeder Änderung Pflicht)
- Ordner `Aenderungen` (bewusst mit „ae“, damit der Name nicht mehr kaputtgehen kann), Datei `Archiv.md`: Jede Änderung an der Website bekommt einen Eintrag mit Datum (JJJJ-MM-TT, Europe/Berlin), Titel und Erklärung (was, warum, welche Dateien).
- Neuester Eintrag steht oben in der Tabelle. Nichts löschen oder umschreiben, nur ergänzen. Mehrere Änderungen am selben Tag: je ein eigener Eintrag.
- Im Archiv steht ALLES: sichtbare Änderungen genauso wie Internes (Cache-Nummer, Supabase, Workflows, Umbauten ohne sichtbare Wirkung).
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


## Routen
- Nach Änderungen an Titeln oder Routen `python3 tools/build-routes.py` ausführen.


## Lösen (/loesen) – Hinweise
- Druckfenster: Blatt 1 bekommt unten QR-Code (schwarz #000000), Kurzcode, Anleitungstext und Ablaufdatum (`js/print/solution-link.js`); im Rätselheft ist der Block ebenfalls komplett schwarz (`js/heft/heft-loesung.js`); der Überdruck ist entfernt. Beim Drucken/PNG-Speichern werden die kompakten Rätseldaten (wie im Druckverlauf, `hvSnapshot`) über die Funktion `loesung_speichern` abgelegt, die Seite /loesen zeichnet das Lösungsblatt daraus (`hvSheet`) (`supabase/loesungen.sql`, einmal im SQL-Editor ausführen, keine Edge-Funktion). Abruf öffentlich über `loesung_holen`. QR-Codes und Kurzcodes gelten 12 Monate; abgelaufene Zeilen werden beim nächsten Speichern gelöscht.
- Seite: `js/loesen.js` (Kamera mit `js/vendor/jsQR.js`, lokal), Link `/loesen/ID-xxxx-xxxx` wird von `404.html` (liegt nur im Hauptordner, GitHub Pages nutzt nur diese) nach `/loesen/?id=…` geleitet (auch `/beta/loesen/ID-…` → `/beta/loesen/?id=…`); der QR-Code enthält immer den Hauptordner-Link (auch bei Blättern, die in der Beta gedruckt werden, damit sie nach dem Deploy funktionieren) und lässt sich erst nach dem Deploy mit der Kamera testen und ist ohne Anmeldung offen. Kurzcode-Eingabe nur angemeldet.
- Pünktchens Wissen: Abschnitt „Lösungen per QR-Code“ in `supabase/functions/support-chat/wissen.ts` bei Änderungen mitpflegen.
- Druck- und Spielverlauf: Einträge älter als 12 Monate (`HIST_MAX_AGE` in `js/core/constants.js`) werden beim Laden, Speichern und Zusammenführen entfernt.

## Anmeldung mit Claude (Test, nur Geräte mit Marker) – Hinweise
- Eingebaut in `js/account-src/` (01-kern: Marker und Fehlerrückkehr, 02-profil: Konto → Anmeldemethoden, 03-oberflaeche: Knopf, 05-api: `RSAUTH.claude()`), Hilfen in `js/account-utils.js` (`sha256`, Anbieter „Claude“). Danach `python3 tools/build-account.py`.
- Anmeldung läuft über den Supabase-Anbieter **Custom Provider `custom:claude`** (OIDC, Aussteller `https://identity.anthropic.com/users`, Scopes `openid email profile`). Keine Edge Function. Das Client-Secret liegt nur in Supabase, nie im Projekt.
- Der Knopf „Mit Claude fortfahren“ und die Zeile in „Anmeldemethoden“ erscheinen nur, wenn auf dem Gerät `rs_claude_dev=1` gesetzt ist. Marker setzen: `/?claude=<Code>` (Code als SHA-256 in `CLAUDE_HASH` in `01-kern.js`, nicht im Klartext; das `&` im Code geht auch als `%26`), ausschalten: `/?claude=aus`. Der Code wird sofort aus der Adresszeile entfernt.
- Der Marker ist nur ein Versteck. Der eigentliche Schutz ist die Testnutzer-Liste der OAuth-App in der Claude Console (bis zu 10 Konten). Andere Konten werden von Anthropic abgelehnt, Rätslio zeigt dann eine verständliche Meldung.
- Soll sich der Code ändern: neuen SHA-256 des Codes in `CLAUDE_HASH` eintragen.

## Statuspage (Pflicht bei jeder Änderung)
- Prüfen, ob ein **wichtiger** Fehler, eine Störung (auch noch ungeklärt oder ungelöst) oder eine **geplante**, noch nicht vergangene Wartung vorliegt. Kleinigkeiten nicht melden. Falls ja, `statuspage/vorfaelle.json` im ZIP ergänzen.
- Vorher `statuspage/archiv.json` lesen (nur in der Repo-ZIP; fehlt sie, den Nutzer darum bitten). Bestehende Vorfälle unter **derselben `id`** ändern statt neu anlegen, alte Einträge nicht löschen (Ausnahme: in Statuspage gelöschte, Liste `geloescht` in `archiv.json`). Von Hand angelegte Vorfälle (Liste `alle`) über `atlassianId` verknüpfen.
- `archiv.json` schreibt nur der Workflow. **Nie ins ZIP packen.**
- Felder: `id` (fest, z. B. `2027-01-05-abmelden`), `art` (`fehler`/`wartung`), `titel`, `status` (`investigating`, `identified`, `monitoring`, `resolved`; Wartung `scheduled`), `auswirkung` (`minor`/`major`/`critical`), `bereiche` (Namen genau wie in `archiv.json`), `bereichStatus` (`degraded_performance`/`partial_outage`/`major_outage`), `beschreibung`, `betroffen` (Version), `nurBeta`, `behoben`; Wartung zusätzlich `start`, `ende` (ISO mit Zeitzone; unbekannt → Nutzer fragen).
- Die Angabe, wo ein Fehler vorhanden war (`betroffen`, `nurBeta`), muss stimmen und wird **nie nachträglich geändert**. Die Versions- und Korrektursätze hängt das Skript selbst an, nicht in `beschreibung` schreiben. Bei `behoben: true` wird der Vorfall gelöst.
- Nur-Beta-Fehler: `nurBeta: true`; das Skript markiert den Bereich „Beta“, die anderen bleiben funktionsfähig.
- Abonnenten werden immer benachrichtigt, deshalb keine unnötigen Textänderungen an Einträgen.
- Bereiche (Stand 24.12.2026, maßgeblich ist `archiv.json`): Rätslio (das Rätsel), Sudoku, Binoxxo, Zahlenmauer, Labyrinth, Magisches Quadrat, Suchsel, Hitori, Escape (= alle Rätsel); Synchronisierung; Login mit Email & Passwort, Login mit Passkey, Login mit QR-Code, Login mit Google, Login mit GitHub, Login mit Claude, 2FA; Rätselheft; Lösen; Verläufe; Support; Sonstiges; BETA.
- Immer genau die wirklich betroffenen Bereiche wählen; „Sonstiges“ nur, wenn nichts passt. `test: true` nur für ausdrücklich gewünschte Tests (keine Versionssätze, keine Benachrichtigung).
- Vorfall auf Wunsch des Nutzers löschen: Eintrag durch `{"id": "…", "loeschen": true}` ersetzen.
- Gelöste Vorfälle lassen sich in Statuspage nicht mehr ändern: Ihre Einträge nicht bearbeiten (nur löschen); Neues als neuen Vorfall anlegen.
