# StageDeck

Präsentationssoftware für Gottesdienste und Veranstaltungen. Sie vereint Ideen aus ProPresenter und OBS:

- **Ereignisse / Abläufe:** Lieder, Bibelstellen, Noten, Bilder, Videos, Textfolien, Szenen und Abschnitte per Drag & Drop anordnen
- **Liederverwaltung:** Strophen, Refrain, Bridge und Reihenfolge. Gespeichert als **OpenLyrics** (.xml), kompatibel mit OpenLP, FreeShow u. a. Import aus TXT (eigene Vorlage, auch mehrere Lieder pro Datei), OpenLyrics und SongBeamer (.sng).
- **Bibelstellen:** z. B. `Joh 3,16-18` eintippen; die Verse werden eingefügt (Lutherbibel 1912 ist dabei, weitere Übersetzungen als Zefania-XML importierbar). Vorlage „Bibelstelle“ mit zwei Feldern: Verstext und Bibelstelle.
- **Noten:** Noten-PDF als Lied oder ganzes Notenbuch importieren. Die Notenzeilen werden automatisch erkannt; es werden so viele Zeilen gezeigt, wie lesbar passen, und bei „Weiter“ rollen die Noten um eine Zeile weiter.
- **Einzelne Ausgaben für OBS/NDI:** Liedtext, Bibelstelle, Noten, Folien und Countdown je als eigener Link bzw. eigene NDI-Quelle
- **Countdown:** mit eigenem OBS-Link, läuft unabhängig von der normalen Ausgabe
- **Nextcloud:** Bibliothek im Nextcloud-Sync-Ordner ablegen oder direkt per WebDAV verbinden
- **Präsentationsmodus:** Ausgabe auf frei wählbarem Bildschirm, optional eine **Bühnenansicht** mit Notizen, nächster Folie, Uhr und Nachrichten auf einem weiteren Bildschirm
- **Szenen (wie OBS):** Ebenen aus Bild, Video, Farbe, Text, Webseite und Kamera, dazu die Inhaltsebene mit eigenem Textstil (z. B. Bauchbinde)
- **OBS-Ausgabe:** als Browserquelle, auch transparent
- **Fernsteuerung:** Stream Deck (eigenes Plugin für die Elgato-Software oder Bitfocus Companion), globale Tastenkürzel und HTTP-API. Funktioniert auch, wenn ein anderes Programm im Vordergrund ist.

---

## Download

Die aktuelle Version gibt es auf der Release-Seite, ohne GitHub-Konto:
**https://github.com/lellotheduck/Presenter-Pro/releases/latest**

| System | Datei |
|---|---|
| macOS (Apple Silicon, M1–M4) | `StageDeck-Mac.dmg` |
| Windows 10/11 (64 Bit) | `StageDeck-Windows-Setup.exe` |
| Stream-Deck-Plugin | `StageDeck.streamDeckPlugin` |

Prüfsummen: `SHA256SUMS.txt`. Kurzanleitung: [ANLEITUNG.md](ANLEITUNG.md).

## Lizenz und rechtliche Hinweise

StageDeck © 2026 Leonell Dück, veröffentlicht unter der [MIT-Lizenz](LICENSE).
Software anderer Hersteller: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) · [Datenschutz](DATENSCHUTZ.md) · [Rechtliche Hinweise](RECHTLICHES.md) · [Änderungen](CHANGELOG.md)

## Installation unter Windows

Von der [Release-Seite](https://github.com/lellotheduck/Presenter-Pro/releases/latest) `StageDeck-Windows-Setup.exe` herunterladen und starten.
Windows zeigt eventuell „Der Computer wurde durch Windows geschützt“ an, weil die App nicht signiert ist. Dann auf **Weitere Informationen → Trotzdem ausführen** klicken.

## Installation (Mac mit Apple Silicon M1–M4)

1. Von der [Release-Seite](https://github.com/lellotheduck/Presenter-Pro/releases/latest) die Datei `StageDeck-Mac.dmg` herunterladen.
2. DMG öffnen und StageDeck in den Programme-Ordner ziehen.
3. **Erster Start:** Die App ist nicht bei Apple beglaubigt, dafür wäre ein kostenpflichtiges Entwicklerkonto nötig. macOS meldet deshalb „StageDeck nicht geöffnet“.
   - Auf **Fertig** klicken, dann **Systemeinstellungen → Datenschutz & Sicherheit** öffnen, ganz nach unten scrollen und bei „StageDeck wurde blockiert“ auf **Dennoch öffnen** klicken.
   - Oder einmal im Terminal:
     ```bash
     xattr -cr /Applications/StageDeck.app
     ```

## Erste Schritte

1. **Einstellungen → Bibliothek:** Ordner wählen, z. B. `~/Nextcloud/StageDeck`. Lieder, Ereignisse und Szenen liegen dort als Dateien und werden von der Nextcloud-App synchronisiert.
2. **Lieder:** Lieder anlegen oder importieren. Abschnitte mit `[Strophe 1]`, `[Refrain]` usw. markieren; eine Leerzeile beginnt eine neue Folie. Speichern mit ⌘S.
3. **Ablauf:** Mit ＋ ein Ereignis anlegen (z. B. „Gottesdienst 06.12.“) und Elemente hinzufügen. Notizen pro Element eintragen.
4. **Präsentieren** (oben rechts): Bildschirm für Beamer und optional für die Bühnenansicht wählen.
5. Auf eine Folie klicken, um sie live zu schalten. Weiter mit → / Leertaste / Stream Deck.

### Tastatur im Steuerfenster

| Taste | Funktion |
|---|---|
| → ↓ Leertaste Bild↓ | Weiter |
| ← ↑ Bild↑ | Zurück |
| B oder . | Schwarzbild |
| C | Text aus/ein |
| M | Medien/Hintergründe aus/ein |
| Esc | Alles leeren |

### Globale Tastenkürzel (auch in anderen Programmen)

Standard: `Ctrl+Alt+→` weiter, `Ctrl+Alt+←` zurück, `Ctrl+Alt+↓/↑` nächstes/voriges Element, `Ctrl+Alt+B` schwarz, `Ctrl+Alt+C` Text aus, `Ctrl+Alt+X` leeren. Unter *Einstellungen* änderbar.

## Betriebsart: eigenständig oder über OBS

Unter *Einstellungen → Betriebsart*:

**🖥 Eigenständig (ohne OBS):** StageDeck steuert Beamer und Bildschirme selbst. Im Live-Bereich wählst du mit den **Szenen-Knöpfen** (oder Tasten 1–9), was zu sehen ist: Vollbild, Bibelstelle, Bauchbinde, Countdown, Noten … Elemente mit eigener Szene im Ablauf (z. B. Bibelstellen) schalten automatisch um.

**🎬 Über OBS steuern:** StageDeck liefert jeden Baustein einzeln, und OBS entscheidet, was gesendet wird. Dazu wählst du, wo OBS läuft:
- **OBS auf diesem Mac:** Browserquellen mit `http://127.0.0.1:5055/obs/…`
- **OBS auf anderem Rechner:** Browserquellen mit der Netzwerk-Adresse dieses Macs. Die Freigabe im Netzwerk wird automatisch eingeschaltet.
- **Über NDI:** Jeder Baustein wird als NDI-Quelle „StageDeck – …“ gesendet und automatisch eingeschaltet.

Oben erscheint dann statt „Szenen“ der Bereich **🎬 OBS-Ausgaben** mit allen Links bzw. NDI-Namen, Layout, Transparenz und einer Anleitung. Rot markiert ist, welcher Baustein gerade live ist. Auch im Live-Bereich siehst du, welche Bausteine gerade Inhalt liefern. Der Ton geht per Dante über die *Dante Virtual Soundcard* (siehe *Einstellungen → Ton*).

## Aufbau der App

Oben links steht **▶ Ablauf & Live**: dein Monitor zum Präsentieren, mit Ablauf, Folien und Live-Vorschau.
Mit etwas Abstand folgen die Bereiche zum Pflegen: **♪ Lieder**, **𝄞 Noten**, **▦ Szenen**, **⏱ Countdown**. Rechts sind **⚙︎ Einstellungen** und **Präsentieren**.

## 📷 Kamera: 3 Positionen und Foto → OBS

Für eine **Netzwerk-Kamera (PTZ)**, die per IP gesteuert wird:
- **3 Knöpfe** fahren die Kamera in die 3 gespeicherten Positionen **Kanzel**, **Chor** und **Alles** (Preset 1, 2, 3 in der Kamera).
- **„📸 Foto → OBS“** nimmt ein Standbild auf und gibt es an OBS weiter. Dafür gibt es zwei Wege, beide sind gleichzeitig aktiv:
  1. **Bilddatei (empfohlen, am robustesten):** Jedes gesendete Foto wird als feste Datei gespeichert, voreingestellt `Dokumente/StageDeck OBS/aktuell.jpg`. In OBS: **Quellen → ＋ → Bild** → diese Datei wählen. OBS lädt das Bild automatisch neu, sobald sich die Datei ändert (nach spätestens ca. 1 Sekunde). Die Datei wird in einem Schritt ausgetauscht, OBS sieht also nie ein halbes Bild. Der Ordner ist wählbar, z. B. ein freigegebener Netzwerkordner, falls OBS später auf einem anderen Rechner läuft.
  2. **Browserquelle:** `http://127.0.0.1:5055/obs/foto` (1920 × 1080). Neue Fotos erscheinen sofort mit Überblendung. Auf einem anderen Rechner verwendest du die Netzwerk-Adresse. Auf Wunsch geht es auch per NDI.
- **„👁 Live-Kontrolle“** zeigt das Live-Bild der Kamera kurz im Vollbild. Esc, ein Klick oder erneutes Drücken schließt es wieder.
- Szenen und Stream steuerst du in OBS. Die Kamera wird bewusst **nicht per Tastenkürzel** gesteuert.

**Bedienen:**
- **Kamera-Fenster** (🗗 Kamera oben rechts): klein und immer im Vordergrund, auch über OBS
- **Stream Deck:** Tasten „Kamera-Position“ (in den Tasten-Einstellungen 1 – Kanzel, 2 – Chor oder 3 – Alles wählen; die Taste zeigt den Namen). Das funktioniert immer, auch wenn das Kamera-Fenster minimiert, geschlossen oder im Hintergrund ist, „Foto aufnehmen → OBS“, „Kamera Live-Kontrolle“, „Foto ein/aus“
- Web-Befehle, z. B. für Companion: `/api/kamera/position/1` … `/3`, `/api/foto`, `/api/kamera/live`, `/api/foto/aus`

**Einrichten:** Bereich *📷 Kamera-Foto → Kamera → Netzwerk-Kamera*:
- Adresse, Benutzername und Passwort. Das Passwort wird verschlüsselt gespeichert.
- **Steuerung:**
  - **ONVIF**: die meisten IP-Kameras. Positionen und Standbild werden automatisch gefunden.
  - **VISCA over IP**: Sony, PTZOptics, Lumens, BirdDog …
  - **HTTP-Befehle**: eigene Adressen je Position
- Die **3 Positionen**: Name und Nummer der in der Kamera gespeicherten Position. Die Positionen selbst speicherst du einmal in der Kamera, über ihre Weboberfläche oder Fernbedienung.
- **Foto-Quelle:**
  - **Automatisch**: RTSP-Stream in voller Auflösung, sonst ONVIF
  - RTSP
  - ONVIF
  - eigene Standbild-Adresse
- optional eine MJPEG-Adresse für die Live-Kontrolle
- **„Verbindung testen“** zeigt die in der Kamera gespeicherten Positionen an.

**Chameye 4K PTZ (z. B. CH420):** Knopf **„Chameye 4K PTZ“** drücken, dann nur noch IP-Adresse und Passwort eintragen (Werkseinstellung admin/admin – bitte ändern). Folgendes wird eingestellt:
- Positionen: **VISCA over IP**, Port 52381. Alternativ VISCA UDP 1259 oder TCP 5678.
- Foto: aus dem **RTSP-Hauptstream** `rtsp://<IP>:554/1` in voller 4K-Auflösung. FFmpeg ist in der App enthalten. Klappt RTSP nicht, kommt das Bild über ONVIF, Port 2000.
- Live-Kontrolle: flüssig aus dem kleineren Zweitstream `…/2`
- Falls in der Weboberfläche der Kamera „RTSP-Authentifizierung“ aktiv ist, werden Benutzername und Passwort automatisch mitgeschickt.
- Die 3 Positionen speicherst du vorher in der Kamera (Weboberfläche oder Fernbedienung: Position anfahren → Preset 1/2/3 speichern).

Alternativ geht auch eine **USB-Kamera** am Rechner. Fotos werden in der Bibliothek unter `Fotos/` gespeichert.

## Liederlisten

Bereich **♫ Liederlisten** (oben neben „Ablauf & Live“):
- **Im Vorfeld zusammenstellen:** Liste anlegen (z. B. „Lobpreis 7.12.“), mit **＋ Lied hinzufügen** Lieder auswählen (das Fenster bleibt offen, auch nach Mappe/Nummer), per Drag & Drop sortieren.
- **Abspielen:** ◀ Folie / Folie ▶ (auch Pfeiltasten ← →, Leertaste), ⏮ Lied / Lied ⏭ (Pfeiltasten ↑ ↓). Ein Klick auf eine Folie springt dorthin, ▶ bei einem Lied startet es. Mit „Text ausblenden“ (Taste C) blendest du den Text aus.
- Die Liederliste läuft auf einer **eigenen Ausgabe**, unabhängig vom Ablauf: OBS-Link `http://127.0.0.1:5055/obs/liederliste`, auf Wunsch auch als NDI-Quelle „StageDeck – Liederliste“. So kann in OBS der Liedtext laufen, während der Beamer etwas anderes zeigt. Layout und Transparenz stellst du unter *OBS-Ausgaben → Liederliste* ein (Standard: Bauchbinde, transparent).
- **In den Ablauf übernehmen** fügt alle Lieder der Liste als Elemente in den aktuellen Ablauf ein.
- Stream Deck: Tasten „Liederliste: Weiter / Zurück / Nächstes Lied / Voriges Lied / Text aus“. API: `/api/liste/weiter`, `/api/liste/zurueck`, `/api/liste/naechstes-lied`, `/api/liste/voriges-lied`, `/api/liste/lied/3`, `/api/liste/aus`
- Die Listen liegen in der Bibliothek unter `Liederlisten/` und werden mit Nextcloud synchronisiert.

## Liedermappen

- Ein Lied kann in einer oder mehreren **Liedermappen** stehen, jeweils mit Nummer (im Lied-Editor unter „Liedermappen“).
- Oben in der Liederliste wählst du eine Mappe. Die Lieder werden dann nach Nummer sortiert. Die Suche findet auch Nummern.
- **📁 Liedermappe …** liest einen ganzen Ordner (mit Unterordnern) ein. Den Ordner kannst du auch einfach auf die Liederliste ziehen.
  - Die Nummer kommt aus dem Dateinamen (`012 Großer Gott.txt`) oder aus der Zeile `Nr.:` in der TXT-Datei.
  - Gibt es ein Lied mit gleichem Titel schon, wählst du: nur der Mappe hinzufügen, überschreiben oder neu anlegen.
- Mappen kannst du umbenennen oder auflösen. Beim Auflösen bleiben die Lieder erhalten.
- Gespeichert wird im OpenLyrics-Feld `songbook`, damit bleibt es mit anderen Programmen kompatibel.

## Lieder per TXT importieren

Unter **Lieder → Importieren …** oder per Drag & Drop auf die Liederliste. Eine leere Vorlage bekommst du über **Vorlage …** oder als Datei [`vorlagen/Vorlage_Lied.txt`](vorlagen/Vorlage_Lied.txt):

```
Titel: [Liedtitel]
Autor(en): [Text: Name · Musik: Name]
Copyright: [© Jahr Verlag]
CCLI-Nr.: [Nummer oder leer]
Liedermappe: [Name der Mappe oder leer]
Nr.: [Nummer in der Mappe oder leer]
Reihenfolge: v1 c v2 c b c e

[Strophe 1]
Erste Folie, Zeile 1
Erste Folie, Zeile 2

Zweite Folie, Zeile 1
...
```

- **Leerzeile** = neue Folie, **[Abschnitt]** = neuer Abschnitt (Strophe 1, Refrain, Pre-Refrain, Bridge, Intro, Schluss)
- **Reihenfolge**: Kürzel (`v1 c v2 c b c e`) oder ausgeschrieben (`Strophe 1, Refrain, Strophe 2`). Leer lassen bedeutet: wie im Text.
- Platzhalter in eckigen Klammern (z. B. `[Liedtitel]`) gelten als leer. Fehlt der Titel, wird der Dateiname verwendet.
- **Mehrere Lieder in einer Datei:** Jede weitere Zeile `Titel:` beginnt ein neues Lied.
- Mit **Als TXT exportieren** speicherst du ein Lied wieder in diesem Format.

## Noten

Tab **Noten**:
- **PDF als Lied …**: Jede PDF wird ein Lied, auch mehrere auf einmal.
- **Notenbuch …**: eine ganze PDF mit vielen Liedern. Hat die PDF Lesezeichen, werden daraus die Liedanfänge. Sonst klickst du auf eine Notenzeile und wählst **„Hier beginnt ein Lied“**.

Die Notenzeilen (Notenlinien samt Akkorden darüber und Liedtext darunter) werden automatisch erkannt und als Kästen angezeigt. Falls nötig:
- Ränder ziehen
- Kasten verschieben
- teilen, verbinden, löschen
- „＋ Zeile“
- „Neu erkennen“ (mit Regler „Empfindlichkeit“ für blasse Scans)

Im Ablauf fügst du die Noten mit **𝄞 Noten** hinzu. Auf dem Beamer stehen so viele Zeilen, wie gut lesbar passen; komplexe Zeilen sind größer, also passen weniger. Bei **Weiter** verschwindet oben eine Zeile und unten kommt die nächste. Unter „Notenzeilen“ kannst du die Zahl auch begrenzen.
Die PDFs liegen in der Bibliothek unter `Noten/` und werden mit Nextcloud synchronisiert.

## Bühnenansicht

Unter *Einstellungen → Bühnenansicht* einschalten und wählen:
- **Als Fenster auf einem erweiterten Monitor:** Den Monitor wählst du beim Präsentieren aus.
- **Als Webadresse:** `http://<Mac-Adresse>:5055/stage` auf Tablet, Smart-TV oder einem anderen Rechner öffnen. Dafür muss „Im Netzwerk freigeben“ aktiv sein.

## Bibelstellen

Im Ablauf auf **✝ Bibel** klicken und die Stelle eintippen. Beispiele: `Joh 3,16`, `Joh 3,16-18`, `Ps 23`, `1. Kor 13,4-7`, `Röm 8,28.31`, `Joh 3,16f`, `Joh 3,36-4,2`.
Für jede Folie gibt es zwei Felder, **Verstext** und **Bibelstelle**. Beide kannst du frei ändern, z. B. um Text aus einer anderen Übersetzung einzufügen.
Außerdem einstellbar: Verse pro Folie, Versnummern und die Übersetzung in der Stellenangabe.

Das Aussehen legt die Szene **„Bibelstelle“** fest (Ebenen „Verstext“ und „Quellenangabe“). Unter *Szenen* kannst du Schrift, Farben, Position und Hintergrund anpassen.
Mitgeliefert ist die Lutherbibel 1912 (gemeinfrei). Weitere Bibeln im **Zefania-XML-Format** lassen sich unter *Einstellungen → Bibeln* importieren.

## Countdown

Eigener Bereich **⏱ Countdown**, dort ist alles an einem Ort:
- Schnellstart (1–30 Minuten), eigene Dauer oder „bis Uhrzeit“, ± 1 Minute, Stopp
- Vorschau
- Texte, Schrift und Farbe
- OBS-Link, Transparenz und NDI
- Adressen für die Fernsteuerung

Kurz-Steuerung gibt es außerdem rechts im Live-Bereich. Er hat einen **eigenen OBS-Link**: `http://127.0.0.1:5055/countdown` (transparent: `?transparent=1`).
So läuft der Countdown in OBS, während du über die normale Ausgabe schon Folien vorbereitest oder zeigst. Mit „Auf Beamer zeigen“ (Szene „Countdown (Beamer)“) erscheint er zusätzlich auf der Leinwand.
Texte und Schrift stellst du unter *Einstellungen → Countdown* ein. Stream Deck: Taste „Countdown“ (startet bzw. stoppt und zeigt die Restzeit), API: `countdown/start/5`, `countdown/until/10:00`, `countdown/add/1`, `countdown/stop`.

## OBS, NDI und Dante – einzelne Bausteine

Jeder Baustein hat einen **eigenen Link**. Du legst in OBS je eine **Browserquelle** (1920 × 1080) an und verwaltest sie in eigenen OBS-Szenen:

| Baustein | Link |
|---|---|
| Gesamte Ausgabe | `http://127.0.0.1:5055/obs/alles` |
| Liedtext (aus dem Ablauf) | `http://127.0.0.1:5055/obs/lied` |
| Liederliste (eigene Ausgabe) | `http://127.0.0.1:5055/obs/liederliste` |
| Bibelstelle | `http://127.0.0.1:5055/obs/bibel` |
| Noten | `http://127.0.0.1:5055/obs/noten` |
| Bilder & Videos | `http://127.0.0.1:5055/obs/folien` |
| Textfolien | `http://127.0.0.1:5055/obs/text` |
| Countdown | `http://127.0.0.1:5055/obs/countdown` |
| Bühnenansicht | `http://127.0.0.1:5055/stage` |

- Ein Baustein zeigt nur etwas, wenn gerade **passender Inhalt live** ist. Läuft z. B. eine Bibelstelle, bleibt der Liedtext-Link leer.
- Unter *Einstellungen → OBS & NDI* wählst du pro Baustein das **Layout** (Szene) und ob er **transparent** ist. Der Link in OBS bleibt dabei gleich.
- **NDI:** Pro Baustein einschaltbar. Er erscheint dann als NDI-Quelle „StageDeck – Liedtext“ usw. im Netzwerk, z. B. in OBS mit dem Plugin *DistroAV*, in vMix oder im NDI Studio Monitor. Dafür müssen die kostenlosen **NDI Tools** installiert sein (ndi.video).
- **Dante** überträgt Ton, kein Bild. Mit der *Dante Virtual Soundcard* oder *Dante Via* erscheint Dante auf dem Mac als Audiogerät. Unter *Einstellungen → Ton (Dante)* legst du fest, dass der Ton von Videos aus den Ausgabefenstern dorthin geht.

Die alten Adressen (`/output`, `/output?transparent=1`, `/countdown`) funktionieren weiterhin.

## Stream Deck

**Elgato-Software (empfohlen):** `StageDeck.streamDeckPlugin` aus dem Download doppelklicken. Danach gibt es die Kategorie *StageDeck* mit den Tasten Weiter, Zurück, Nächstes/Voriges Element, Schwarzbild, Text aus, Leeren, Szene und Countdown. Die Weiter-Taste zeigt die aktuelle Foliennummer an.

**Ohne Plugin:** Aktion *Website* mit „GET-Anfrage im Hintergrund“ und einer API-Adresse (siehe unten). Alternativ Aktion *Hotkey* mit einem globalen Tastenkürzel.

**Bitfocus Companion:** Modul *Generic HTTP*, GET-Anfrage auf die API-Adressen.

### HTTP-API

`GET` oder `POST` auf `http://127.0.0.1:5055/api/<befehl>`:

`next`, `prev`, `nextItem`, `prevItem`, `first`, `black`, `clear`, `hideMedia`, `clearAll`, `goto/<nr>` (Folie im aktuellen Element), `item/<nr>` (Element im Ablauf), `scene/<name>`, `countdown/start/<min>`, `countdown/until/<HH:MM>`, `countdown/stop`, `status`

WebSocket: `ws://127.0.0.1:5055/ws` liefert Live-Status. Befehle sendet man so: `{"type":"command","command":"next"}`.

Für Zugriff von anderen Rechnern: *Einstellungen → Im Netzwerk freigeben*.

## Nextcloud

- **Variante A (empfohlen):** Nextcloud-Desktop-App installieren und den Bibliotheksordner in den Nextcloud-Ordner legen. Änderungen von anderen Rechnern erscheinen automatisch.
- **Variante B:** *Einstellungen → Direkt mit Nextcloud verbinden*. Dort Adresse, Benutzername und **App-Passwort** eintragen (Nextcloud → Persönliche Einstellungen → Sicherheit). Das Passwort wird verschlüsselt im macOS-Schlüsselbund gespeichert.

## Dateiformat der Bibliothek

```
<Bibliothek>/
  Lieder/      *.xml   OpenLyrics 0.9
  Ereignisse/  *.json
  Szenen/      *.json
```

---

## Entwicklung

```bash
npm install
npm run dev          # App mit Hot-Reload starten
npm test             # Tests (Liedformate)
npm run typecheck
npm run dist:mac     # macOS-DMG bauen (auf einem Mac)
npm run streamdeck   # Stream-Deck-Plugin bauen
```

Aufbau:

- `src/main/`: Electron-Hauptprozess: Fenster, Bibliothek, Kamera, HTTP/WebSocket-Server, NDI, Nextcloud
- `src/preload/`: sichere Brücke zum Renderer
- `src/renderer/`: Oberfläche (React): Steuerfenster, Ausgabe (`#/output`), Bühnenansicht (`#/stage`)
- `src/shared/`: Typen, Liedformate, Folienlogik
- `streamdeck/`: Stream-Deck-Plugin (Elgato SDK v2)

Jeder Push auf `main` baut über GitHub Actions automatisch die Mac- und Windows-App (als *Artifacts*, nur mit GitHub-Konto). Ein Versions-Tag `v*` (z. B. `v1.0.0`) erstellt zusätzlich ein öffentliches Release mit Prüfsummen, Lizenzhinweisen und FFmpeg-Quellcode.
