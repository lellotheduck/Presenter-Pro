# StageDeck

Präsentationssoftware für Gottesdienste und Veranstaltungen. Sie vereint Ideen aus ProPresenter und OBS:

- **Ereignisse / Abläufe:** Bibelstellen, Bilder, Videos, Textfolien, Szenen und Abschnitte per Drag & Drop anordnen
- **Bibelstellen:** z. B. `Joh 3,16-18` eintippen; die Verse werden eingefügt (Lutherbibel 1912 ist dabei, weitere Übersetzungen als Zefania-XML importierbar). Vorlage „Bibelstelle“ mit zwei Feldern: Verstext und Bibelstelle.
- **Kamera:** Netzwerk-Kamera (PTZ) mit 3 Positionen und „Foto → OBS“
- **Einzelne Ausgaben für OBS/NDI:** Bibelstelle, Bilder & Videos, Textfolien, Countdown und Kamera-Foto je als eigener Link bzw. eigene NDI-Quelle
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

1. **Einstellungen → Bibliothek:** Ordner wählen, z. B. `~/Nextcloud/StageDeck`. Abläufe, Szenen und Fotos liegen dort als Dateien und werden von der Nextcloud-App synchronisiert.
2. **Ablauf:** Mit ＋ ein Ereignis anlegen (z. B. „Gottesdienst 06.12.“) und Elemente hinzufügen. Notizen pro Element eintragen.
3. **Präsentieren** (oben rechts): Bildschirm für Beamer und optional für die Bühnenansicht wählen.
4. Auf eine Folie klicken, um sie live zu schalten. Weiter mit → / Leertaste / Stream Deck.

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

**🖥 Eigenständig (ohne OBS):** StageDeck steuert Beamer und Bildschirme selbst. Im Live-Bereich wählst du mit den **Szenen-Knöpfen** (oder Tasten 1–9), was zu sehen ist: Vollbild, Bibelstelle, Bauchbinde, Countdown, Kamera-Foto … Elemente mit eigener Szene im Ablauf (z. B. Bibelstellen) schalten automatisch um.

**🎬 Über OBS steuern:** StageDeck liefert jeden Baustein einzeln, und OBS entscheidet, was gesendet wird. Dazu wählst du, wo OBS läuft:
- **OBS auf diesem Mac:** Browserquellen mit `http://127.0.0.1:5055/obs/…`
- **OBS auf anderem Rechner:** Browserquellen mit der Netzwerk-Adresse dieses Macs. Die Freigabe im Netzwerk wird automatisch eingeschaltet.
- **Über NDI:** Jeder Baustein wird als NDI-Quelle „StageDeck – …“ gesendet und automatisch eingeschaltet.

Oben erscheint dann statt „Szenen“ der Bereich **🎬 OBS-Ausgaben** mit allen Links bzw. NDI-Namen, Layout, Transparenz und einer Anleitung. Rot markiert ist, welcher Baustein gerade live ist. Auch im Live-Bereich siehst du, welche Bausteine gerade Inhalt liefern. Der Ton geht per Dante über die *Dante Virtual Soundcard* (siehe *Einstellungen → Ton*).

## Aufbau der App

Oben links steht **▶ Ablauf & Live**: dein Monitor zum Präsentieren, mit Ablauf, Folien und Live-Vorschau.
Mit etwas Abstand folgen die Bereiche zum Pflegen: **▦ Szenen**, **⏱ Countdown**, **📷 Kamera-Foto**. Rechts sind **⚙︎ Einstellungen** und **Präsentieren**.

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
| Bibelstelle | `http://127.0.0.1:5055/obs/bibel` |
| Bilder & Videos | `http://127.0.0.1:5055/obs/folien` |
| Textfolien | `http://127.0.0.1:5055/obs/text` |
| Countdown | `http://127.0.0.1:5055/obs/countdown` |
| Kamera-Foto | `http://127.0.0.1:5055/obs/foto` |
| Bühnenansicht | `http://127.0.0.1:5055/stage` |

- Ein Baustein zeigt nur etwas, wenn gerade **passender Inhalt live** ist. Läuft z. B. ein Bild, bleibt der Bibelstellen-Link leer.
- Unter *Einstellungen → OBS & NDI* wählst du pro Baustein das **Layout** (Szene) und ob er **transparent** ist. Der Link in OBS bleibt dabei gleich.
- **NDI:** Pro Baustein einschaltbar. Er erscheint dann als NDI-Quelle „StageDeck – Bibelstelle“ usw. im Netzwerk, z. B. in OBS mit dem Plugin *DistroAV*, in vMix oder im NDI Studio Monitor. Dafür müssen die kostenlosen **NDI Tools** installiert sein (ndi.video).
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
  Ereignisse/  *.json
  Szenen/      *.json
  Fotos/       *.jpg
```

---

## Entwicklung

```bash
npm install
npm run dev          # App mit Hot-Reload starten
npm test             # Tests (Bibelstellen, Kamera)
npm run typecheck
npm run dist:mac     # macOS-DMG bauen (auf einem Mac)
npm run streamdeck   # Stream-Deck-Plugin bauen
```

Aufbau:

- `src/main/`: Electron-Hauptprozess: Fenster, Bibliothek, Kamera, HTTP/WebSocket-Server, NDI, Nextcloud
- `src/preload/`: sichere Brücke zum Renderer
- `src/renderer/`: Oberfläche (React): Steuerfenster, Ausgabe (`#/output`), Bühnenansicht (`#/stage`)
- `src/shared/`: Typen, Bibelstellen, Folienlogik
- `streamdeck/`: Stream-Deck-Plugin (Elgato SDK v2)

Jeder Push auf `main` baut über GitHub Actions automatisch die Mac- und Windows-App (als *Artifacts*, nur mit GitHub-Konto). Ein Versions-Tag `v*` (z. B. `v1.0.0`) erstellt zusätzlich ein öffentliches Release mit Prüfsummen, Lizenzhinweisen und FFmpeg-Quellcode.
