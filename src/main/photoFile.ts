// Foto für OBS als feste Bilddatei: OBS zeigt sie mit einer normalen Bildquelle an und lädt sie bei Änderung neu.
import { app } from 'electron'
import { copyFileSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { getSettings } from './settings'

export function defaultPhotoFileFolder(): string {
  return join(app.getPath('documents'), 'Presenter-Pro OBS')
}

/** Vollständiger Pfad der Datei für OBS */
export function photoFilePath(): string {
  const f = getSettings().photo.fileOutput
  return join(f.folder || defaultPhotoFileFolder(), f.fileName || 'aktuell.jpg')
}

let lastError = ''
export const photoFileError = (): string => lastError

/**
 * Schreibt das Foto als feste Datei. Zuerst unter einem Hilfsnamen kopieren, dann umbenennen –
 * so liest OBS nie ein halb geschriebenes Bild.
 */
export function writePhotoFile(src: string): void {
  const f = getSettings().photo.fileOutput
  if (!f.enabled) return
  const target = photoFilePath()
  const tmp = `${target}.schreibe-${process.pid}.tmp`
  try {
    mkdirSync(dirname(target), { recursive: true })
    copyFileSync(src, tmp)
    try {
      renameSync(tmp, target)
    } catch {
      // Windows: Ziel kurz gesperrt (z. B. während OBS liest) → direkt überschreiben
      copyFileSync(tmp, target)
      rmSync(tmp, { force: true })
    }
    lastError = ''
  } catch (e) {
    rmSync(tmp, { force: true })
    lastError = `Bilddatei für OBS konnte nicht geschrieben werden: ${(e as Error).message}`
    console.warn(lastError)
  }
}

export function photoFileInfo(): { path: string; exists: boolean; updatedAt: string | null; error: string } {
  const path = photoFilePath()
  try {
    const st = statSync(path)
    return { path, exists: true, updatedAt: st.mtime.toISOString(), error: lastError }
  } catch {
    return { path, exists: false, updatedAt: null, error: lastError }
  }
}
