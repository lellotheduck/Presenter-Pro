# Presenter-Pro – Kurzanleitung

## 1. Installieren

**Mac**
1. Unter GitHub → *Actions* → letzter Lauf → *Artifacts* die Datei **Presenter-Pro-macOS** laden und entpacken.
2. Die `.dmg` öffnen und **Presenter-Pro** in *Programme* ziehen.
3. Beim ersten Start meldet macOS „nicht geöffnet“. Dann *Systemeinstellungen → Datenschutz & Sicherheit* öffnen, ganz nach unten scrollen und auf **Dennoch öffnen** klicken.

**Windows**
1. **Presenter-Pro-Windows** laden und `Presenter-Pro-Setup-….exe` starten.
2. Bei „Der Computer wurde durch Windows geschützt“: **Weitere Informationen → Trotzdem ausführen**.

**Stream Deck (optional):** `Presenter-Pro.streamDeckPlugin` doppelklicken. Danach erscheint in der Elgato-Software die Kategorie *Presenter-Pro*.

---

## 2. Kamera einrichten (einmalig)

**In der Kamera** (Weboberfläche im Browser `http://<Kamera-IP>`, Werkseinstellung *admin / admin*):
1. Das **Passwort ändern**.
2. Die drei Positionen als **Preset 1, 2 und 3** speichern: Kamera hinfahren, zoomen, speichern.
   - **1 = Kanzel**
   - **2 = Chor**
   - **3 = Alles**

**In Presenter-Pro** unter **📷 Kamera-Foto** → rechts **Kamera**:
1. **Netzwerk-Kamera (IP)** wählen.
2. Auf **„Chameye 4K PTZ“** klicken. Dann sind Steuerung, Ports und Bildquelle automatisch eingetragen.
3. **Adresse** (IP der Kamera), **Benutzername** und **Passwort** eintragen.
4. Auf **„Verbindung testen“** klicken. Ergebnis sollte sein: *„Bild über RTSP-Stream: 3840 × 2160“*.
5. Unten in der Leiste beide Haken setzen: **„Kamera-Fenster beim Start öffnen“** und **„Neues Foto sofort an OBS senden“**.

---

## 3. OBS einrichten (einmalig)

1. In Presenter-Pro **ein Foto machen**. Dabei entsteht die Datei für OBS.
2. In OBS in der Foto-Szene: **Quellen → ＋ → Bild**
3. Als Bilddatei **`Dokumente/Presenter-Pro OBS/aktuell.jpg`** wählen und mit **OK** bestätigen.
4. Das Bild in der Szene auf die gewünschte Größe ziehen.

OBS zeigt ab jetzt automatisch immer das zuletzt gesendete Foto an, nach spätestens etwa 1 Sekunde.
Szenenwechsel und Stream an/aus steuerst du wie gewohnt in OBS.

---

## 4. Stream Deck einrichten (einmalig)

Aus der Kategorie *Presenter-Pro* auf das Stream Deck ziehen:

| Taste | Einstellung | Funktion |
|---|---|---|
| **Kamera-Position** | Position **1 – Kanzel** | fährt zur Kanzel |
| **Kamera-Position** | Position **2 – Chor** | fährt zum Chor |
| **Kamera-Position** | Position **3 – Alles** | fährt zur Totale |
| **Foto aufnehmen → OBS** | – | Standbild aufnehmen und an OBS geben |
| **Kamera Live-Kontrolle** | – | Live-Bild kurz im Vollbild ansehen |

Die Tasten zeigen den Namen der Position, die zuletzt angefahrene ist mit ● markiert.
Sie funktionieren auch, wenn Presenter-Pro minimiert oder im Hintergrund ist. Presenter-Pro muss aber laufen.

---

## 5. Im Gottesdienst

1. **Position wählen**: Kanzel, Chor oder Alles (Stream Deck oder Kamera-Fenster). Die Kamera fährt hin.
2. Kurz warten, bis die Kamera steht und scharf ist.
3. Optional mit **Live-Kontrolle** prüfen, ob das Bild passt. **Esc** oder ein Klick schließt die Vorschau wieder.
4. **„📸 Foto → OBS“** drücken. Das Foto ist nach etwa 1–2 Sekunden in OBS.
5. In OBS die Foto-Szene einblenden.

**Kamera-Fenster:** Knopf **🗗 Kamera** oben rechts im Hauptfenster. Es ist klein und bleibt immer im Vordergrund, auch über OBS.
**Alle Fotos** werden mit Datum und Uhrzeit gespeichert (*Bibliothek → Fotos*). Unter *Kamera-Foto* lässt sich ein älteres Foto per Klick erneut an OBS senden.

---

## 6. Wenn etwas nicht klappt

| Problem | Lösung |
|---|---|
| „Kein Bild von der Kamera“ | IP-Adresse prüfen (Kamera im Browser öffnen), Passwort prüfen, **Verbindung testen** |
| Kamera fährt nicht | Sind die Presets 1–3 in der Kamera gespeichert? Steuerung testweise auf „VISCA (UDP, ohne Kopf, Port 1259)“ oder „VISCA (TCP)“ stellen |
| Foto kommt nicht in OBS an | Pfad der Bildquelle prüfen. Der richtige Pfad steht unter *Kamera-Foto → „An OBS – Weg 1: Bilddatei“* |
| Stream Deck zeigt „offline“ | Presenter-Pro starten. Die Tasten verbinden sich dann von selbst |

---

## Weitere Funktionen (kurz)

- **Ablauf & Live**: Gottesdienst-Ablauf mit Liedern, Bibelstellen, Noten, Bildern, Texten zusammenstellen und präsentieren
- **Liederlisten**: Lieder vorab zusammenstellen und nacheinander abspielen (eigener OBS-Link)
- **Lieder / Noten**: Liedtexte (auch TXT-Import und Liedermappen) und Noten-PDFs pflegen
- **Countdown**: Countdown vor Gottesdienstbeginn, eigener OBS-Link
- **Einstellungen**: Betriebsart (eigenständig oder über OBS), Bühnenansicht, Nextcloud, OBS-Links

Ausführliche Beschreibung: `README.md`
