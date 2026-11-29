# Presenter-Pro

Präsentationssoftware für Gottesdienste und Veranstaltungen. Sie vereint Ideen aus PowerPoint, ProPresenter und OBS:

- **Ereignisse / Abläufe:** Lieder, PowerPoints, Bilder, Videos, Textfolien, Szenen und Abschnitte per Drag & Drop anordnen
- **Liederverwaltung:** Strophen, Refrain, Bridge und Reihenfolge. Gespeichert als **OpenLyrics** (.xml), kompatibel mit OpenLP, FreeShow u. a. Import von OpenLyrics, SongBeamer (.sng) und Text.
- **Nextcloud:** Bibliothek im Nextcloud-Sync-Ordner ablegen oder direkt per WebDAV verbinden
- **PowerPoint (.pptx):** bleibt mit der Original-Datei **verknüpft**. Bei Änderungen werden die Folien automatisch neu erzeugt. Sprecher-Notizen werden übernommen.
- **Präsentationsmodus:** Ausgabe auf frei wählbarem Bildschirm, optional eine **Bühnenansicht** mit Notizen, nächster Folie, Uhr und Nachrichten auf einem weiteren Bildschirm
- **Szenen (wie OBS):** Ebenen aus Bild, Video, Farbe, Text, Webseite und Kamera, dazu die Inhaltsebene mit eigenem Textstil (z. B. Bauchbinde)
- **OBS-Ausgabe:** als Browserquelle, auch transparent
- **Fernsteuerung:** Stream Deck (eigenes Plugin für die Elgato-Software oder Bitfocus Companion), globale Tastenkürzel und HTTP-API. Funktioniert auch, wenn ein anderes Programm im Vordergrund ist.

---

## Installation (Mac mit Apple Silicon M1–M4)

1. Unter **Actions** (letzter erfolgreicher Lauf → *Artifacts*) oder unter **Releases** die Datei `Presenter-Pro-x.y.z-arm64.dmg` herunterladen.
2. DMG öffnen und Presenter-Pro in den Programme-Ordner ziehen.
3. **Erster Start:** Die App ist nicht bei Apple notarisiert (dafür wäre ein kostenpflichtiges Entwicklerkonto nötig). Deshalb beim ersten Mal **Rechtsklick auf die App → Öffnen → Öffnen**.
   Meldet macOS „beschädigt“, einmal im Terminal ausführen:
   ```bash
   xattr -cr /Applications/Presenter-Pro.app
   ```
4. Für den PowerPoint-Import **LibreOffice** installieren (kostenlos, <https://www.libreoffice.org>). Ohne LibreOffice wird Keynote verwendet, falls es vorhanden ist.

## Erste Schritte

1. **Einstellungen → Bibliothek:** Ordner wählen, z. B. `~/Nextcloud/Presenter-Pro`. Lieder, Ereignisse und Szenen liegen dort als Dateien und werden von der Nextcloud-App synchronisiert.
2. **Lieder:** Lieder anlegen oder importieren. Abschnitte mit `[Strophe 1]`, `[Refrain]` usw. markieren; eine Leerzeile beginnt eine neue Folie. Speichern mit ⌘S.
3. **Ablauf:** Mit ＋ ein Ereignis anlegen (z. B. „Gottesdienst 06.12.“) und Elemente hinzufügen. Notizen pro Element eintragen; PowerPoint-Notizen kommen automatisch dazu.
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

## OBS

Browserquelle hinzufügen (1920 × 1080):

| Zweck | Adresse |
|---|---|
| Ausgabe | `http://127.0.0.1:5055/output` |
| Transparent (Bauchbinde) | `http://127.0.0.1:5055/output?transparent=1` |
| Bühnenansicht | `http://127.0.0.1:5055/stage` |

Für Liedtext als Bauchbinde über dem Kamerabild die Szene **„Bauchbinde (für OBS)“** live schalten und die transparente Adresse verwenden.

## Stream Deck

**Elgato-Software (empfohlen):** `Presenter-Pro.streamDeckPlugin` aus dem Download doppelklicken. Danach gibt es die Kategorie *Presenter-Pro* mit den Tasten Weiter, Zurück, Nächstes/Voriges Element, Schwarzbild, Text aus, Leeren und Szene. Die Weiter-Taste zeigt die aktuelle Foliennummer an.

**Ohne Plugin:** Aktion *Website* mit „GET-Anfrage im Hintergrund“ und einer API-Adresse (siehe unten). Alternativ Aktion *Hotkey* mit einem globalen Tastenkürzel.

**Bitfocus Companion:** Modul *Generic HTTP*, GET-Anfrage auf die API-Adressen.

### HTTP-API

`GET` oder `POST` auf `http://127.0.0.1:5055/api/<befehl>`:

`next`, `prev`, `nextItem`, `prevItem`, `first`, `black`, `clear`, `hideMedia`, `clearAll`, `goto/<nr>` (Folie im aktuellen Element), `item/<nr>` (Element im Ablauf), `scene/<name>`, `status`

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

- `src/main/`: Electron-Hauptprozess: Fenster, Bibliothek, PPTX-Konvertierung, HTTP/WebSocket-Server, Nextcloud
- `src/preload/`: sichere Brücke zum Renderer
- `src/renderer/`: Oberfläche (React): Steuerfenster, Ausgabe (`#/output`), Bühnenansicht (`#/stage`)
- `src/shared/`: Typen, Liedformate, Folienlogik
- `streamdeck/`: Stream-Deck-Plugin (Elgato SDK v2)

Jeder Push auf `main` baut über GitHub Actions automatisch die Mac-App. Ein Tag `v*` erstellt zusätzlich ein Release.
