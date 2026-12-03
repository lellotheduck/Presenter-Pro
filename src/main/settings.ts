import { app, safeStorage } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Settings } from '@shared/types'
import { CAMERA_POSITION_NAMES, defaultSettings } from '@shared/defaults'

const file = (): string => join(app.getPath('userData'), 'settings.json')
const secretFile = (): string => join(app.getPath('userData'), 'webdav.secret')

let current: Settings | null = null

export function defaultLibraryPath(): string {
  // Frühere Installationen (Name „Presenter-Pro“) behalten ihre Bibliothek
  const old = join(app.getPath('documents'), 'Presenter-Pro')
  const neu = join(app.getPath('documents'), 'StageDeck')
  return existsSync(old) && !existsSync(neu) ? old : neu
}

export function getSettings(): Settings {
  if (current) return current
  const defaults = defaultSettings(defaultLibraryPath())
  try {
    const raw = JSON.parse(readFileSync(file(), 'utf8')) as Partial<Settings>
    current = {
      ...defaults,
      ...raw,
      webdav: { ...defaults.webdav, ...raw.webdav },
      shortcuts: { ...defaults.shortcuts, ...raw.shortcuts },
      presentation: { ...defaults.presentation, ...raw.presentation },
      photo: { ...defaults.photo, ...raw.photo, fileOutput: { ...defaults.photo.fileOutput, ...raw.photo?.fileOutput } },
      camera: {
        ...defaults.camera,
        ...raw.camera,
        // alte Standardnamen „Position 1–3“ durch Kanzel / Chor / Alles ersetzen
        presets: (raw.camera?.presets?.length ? raw.camera.presets : defaults.camera.presets).map((p, i) =>
          /^Position \d$/.test(p.name) ? { ...p, name: CAMERA_POSITION_NAMES[i] ?? p.name } : p
        )
      },
      // Wer die Bühnenansicht schon genutzt hat, behält sie eingeschaltet
      stage: { ...defaults.stage, enabled: raw.stage?.enabled ?? raw.presentation?.stageDisplayId != null, ...raw.stage },
      obsBlocks: Object.fromEntries(
        Object.entries(defaults.obsBlocks).map(([k, v]) => [k, { ...v, ...raw.obsBlocks?.[k as keyof typeof defaults.obsBlocks] }])
      ) as Settings['obsBlocks'],
      countdown: { ...defaults.countdown, ...raw.countdown, style: { ...defaults.countdown.style, ...raw.countdown?.style } },
      // Alte Installationen: vorhandene Standard-Szenen als bereits angelegt betrachten
      seededScenes: raw.seededScenes ?? ['vollbild', 'bauchbinde']
    }
  } catch {
    current = defaults
  }
  current.webdav.hasPassword = existsSync(secretFile())
  current.camera.hasPassword = existsSync(join(app.getPath('userData'), 'camera.secret'))
  return current
}

export function saveSettings(patch: Partial<Settings>): Settings {
  const s = { ...getSettings(), ...patch }
  current = s
  mkdirSync(app.getPath('userData'), { recursive: true })
  writeFileSync(file(), JSON.stringify(s, null, 2))
  return s
}

/** App-Passwort für Nextcloud – verschlüsselt im macOS-Schlüsselbund (safeStorage) */
export function setWebdavPassword(password: string): void {
  const data = safeStorage.isEncryptionAvailable()
    ? safeStorage.encryptString(password)
    : Buffer.from(password, 'utf8')
  writeFileSync(secretFile(), data, { mode: 0o600 })
  saveSettings({ webdav: { ...getSettings().webdav, hasPassword: true } })
}

const cameraSecret = (): string => join(app.getPath('userData'), 'camera.secret')
export function setCameraPassword(password: string): void {
  const data = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(password) : Buffer.from(password, 'utf8')
  writeFileSync(cameraSecret(), data, { mode: 0o600 })
  saveSettings({ camera: { ...getSettings().camera, hasPassword: !!password } })
}
export function getCameraPassword(): string {
  try {
    const data = readFileSync(cameraSecret())
    return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(data) : data.toString('utf8')
  } catch {
    return ''
  }
}

export function getWebdavPassword(): string {
  try {
    const data = readFileSync(secretFile())
    return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(data) : data.toString('utf8')
  } catch {
    return ''
  }
}
