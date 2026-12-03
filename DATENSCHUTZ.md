# Datenschutz-Hinweise zu Presenter-Pro

Presenter-Pro ist ein Programm, das **vollständig auf Ihrem eigenen Rechner** läuft.

## Was Presenter-Pro nicht tut
- Keine Nutzungsstatistik, keine Werbung, kein Tracking, keine Absturzberichte.
- Keine Verbindung zu den Entwicklern oder zu Servern Dritter, außer zu den Geräten und Diensten, die **Sie selbst** einrichten (siehe unten).
- Kein Benutzerkonto, keine Registrierung.

## Welche Daten wo gespeichert werden
| Daten | Ort |
|---|---|
| Lieder, Abläufe, Szenen, Liederlisten, Noten, Fotos | Bibliotheksordner (Standard: `Dokumente/Presenter-Pro`, frei wählbar) |
| Einstellungen | Programmdaten-Ordner des Betriebssystems |
| Passwörter (Nextcloud, Kamera) | verschlüsselt über den Schlüsselbund bzw. die Anmeldedaten-Verwaltung des Betriebssystems |
| Foto für OBS | `Dokumente/Presenter-Pro OBS/aktuell.jpg` (frei wählbar) |

## Netzwerkverbindungen, die Sie selbst einrichten
- **Nextcloud (WebDAV):** Abgleich der Bibliothek mit Ihrem eigenen Nextcloud-Server.
- **Netzwerk-Kamera:** Steuerung (VISCA/ONVIF/HTTP) und Bildabruf (RTSP/ONVIF/HTTP) im lokalen Netz.
- **Lokaler Server (Port 5055):** stellt Ausgaben für OBS, Bühnenansicht und Stream Deck bereit. Standardmäßig **nur auf diesem Rechner** erreichbar.
  Wird „Im Netzwerk freigeben“ eingeschaltet, ist er für alle Geräte im selben Netz erreichbar – **ohne Passwort**. Bitte nur in vertrauenswürdigen Netzen (nicht im Gäste-WLAN) einschalten.
- **NDI:** sendet Bildquellen ins lokale Netz, wenn eingeschaltet.

## Hinweis für Gemeinden: Fotos und Übertragungen von Personen
Mit der Kamera-Funktion werden Fotos aufgenommen, auf denen Personen erkennbar sein können, und z. B. per OBS übertragen.
Dafür sind **Sie als Veranstalter verantwortlich** (DSGVO bzw. kirchliches Datenschutzrecht wie DSG-EKD oder KDG, Recht am eigenen Bild):
- Besucherinnen und Besucher vorab informieren (z. B. Aushang „Dieser Gottesdienst wird fotografiert/übertragen“, Hinweis im Gemeindebrief).
- Bereiche ohne Aufnahme anbieten bzw. Kamerapositionen so wählen, dass Personen, die nicht aufgenommen werden möchten, ausgenommen sind.
- Für Kinder und besondere Situationen (z. B. Taufe, Trauer) Einwilligungen einholen.
- Fotos im Ordner `Fotos` nicht länger aufbewahren als nötig.

Bitte stimmen Sie den Einsatz mit der bzw. dem Datenschutzbeauftragten Ihrer Gemeinde oder Landeskirche ab.

## Herunterladen über GitHub
Beim Herunterladen von GitHub gelten die Datenschutzbestimmungen von GitHub:
https://docs.github.com/de/site-policy/privacy-policies/github-general-privacy-statement
