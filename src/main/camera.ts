// Netzwerk-Kamera: Positionen anfahren, Standbild aufnehmen und an OBS senden,
// kleines Kamera-Fenster und Live-Kontrolle im Vollbild.
import { BrowserWindow, screen } from 'electron'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { gotoPreset, snapshot, onvifPresets, resetOnvifCache, camFetch, type CameraConn } from './camera-protocols'
import { getCameraPassword, getSettings } from './settings'
import { savePhoto, photoPath } from './photos'
import { setPhoto } from './live'

let miniWindow: BrowserWindow | null = null
let liveWindow: BrowserWindow | null = null
let lastPreset = -1
let hooks: {
  preload: string
  loadRenderer: (win: BrowserWindow, hash: string) => void
  baseUrl: () => string
  mediaUrl: (p: string) => string
  forwardPhoto: () => void
  broadcast: (channel: string, payload: unknown) => void
  statusChanged: () => void
} | null = null

export function initCamera(h: NonNullable<typeof hooks>): void {
  hooks = h
}

function conn(): CameraConn {
  const c = getSettings().camera
  if (!c.host.trim()) throw new Error('Bitte zuerst die Adresse der Kamera eintragen (Kamera-Foto → Kamera).')
  return { host: c.host.trim(), port: c.port, protocol: c.protocol, username: c.username, password: getCameraPassword() }
}

export interface CamResult { ok: boolean; error?: string; message?: string }

const wrap = async (fn: () => Promise<string | void>): Promise<CamResult> => {
  try {
    const message = await fn()
    return { ok: true, message: message || undefined }
  } catch (e) {
    return { ok: false, error: (e as Error).message }
  }
}

/** Fährt Position 1–3 an (index 0–2) */
export function gotoPosition(index: number): Promise<CamResult> {
  return wrap(async () => {
    const p = getSettings().camera.presets[index]
    if (!p) throw new Error(`Position ${index + 1} ist nicht eingerichtet.`)
    await gotoPreset(conn(), { number: p.number, url: p.url })
    lastPreset = index
    hooks?.statusChanged()
    hooks?.broadcast('camera:state', cameraState())
    return `Fahre zu „${p.name}“`
  })
}

/** Nimmt ein Standbild auf und sendet es an den Foto-Link (OBS) */
export function capturePhoto(): Promise<CamResult> {
  return wrap(async () => {
    const s = getSettings()
    if (s.camera.source === 'usb') {
      hooks?.forwardPhoto() // USB-Kamera nimmt das Steuerfenster auf
      return 'Foto wird aufgenommen …'
    }
    const img = await snapshot(conn(), s.camera.snapshotUrl)
    const info = savePhoto(img, img[0] === 0x89 ? 'png' : 'jpg')
    if (s.photo.autoSend) {
      const st = setPhoto({ name: info.name, url: hooks!.mediaUrl(photoPath(info.name)), takenAt: info.takenAt, visible: true })
      hooks?.broadcast('photo:changed', st)
    }
    hooks?.broadcast('photo:taken', info)
    return s.photo.autoSend ? 'Foto aufgenommen und an OBS gesendet' : 'Foto aufgenommen'
  })
}

export function testCamera(): Promise<CamResult & { presets?: string[] }> {
  return (async () => {
    resetOnvifCache()
    try {
      const c = conn()
      let presets: string[] | undefined
      if (c.protocol === 'onvif') presets = (await onvifPresets(c)).map((p) => p.name)
      const s = getSettings().camera
      let snap = ''
      if (s.snapshotUrl || c.protocol === 'onvif') {
        const img = await snapshot(c, s.snapshotUrl)
        snap = ` Standbild ok (${Math.round(img.length / 1024)} KB).`
      }
      return { ok: true, presets, message: `Verbindung erfolgreich.${snap}${presets ? ` ${presets.length} Positionen in der Kamera gespeichert.` : ''}` }
    } catch (e) {
      return { ok: false, error: (e as Error).message }
    }
  })()
}

export function cameraState(): { lastPreset: number; live: boolean; mini: boolean; presets: string[]; source: string } {
  const c = getSettings().camera
  return { lastPreset, live: !!liveWindow, mini: !!miniWindow, presets: c.presets.map((p) => p.name), source: c.source }
}

// ------------------------------------------------------------------ Fenster

/** Kleines Kamera-Fenster (immer im Vordergrund) */
export function toggleMiniWindow(open?: boolean): void {
  if (miniWindow && open !== true) {
    miniWindow.close()
    return
  }
  if (miniWindow) return void miniWindow.focus()
  if (open === false || !hooks) return
  miniWindow = new BrowserWindow({
    width: 300,
    height: 470,
    minWidth: 240,
    minHeight: 360,
    title: 'Kamera',
    alwaysOnTop: true,
    backgroundColor: '#16181d',
    fullscreenable: false,
    maximizable: false,
    webPreferences: { preload: hooks.preload, sandbox: false, backgroundThrottling: false }
  })
  miniWindow.setMenuBarVisibility(false)
  hooks.loadRenderer(miniWindow, 'kamera')
  miniWindow.on('closed', () => {
    miniWindow = null
    hooks?.broadcast('camera:state', cameraState())
  })
  hooks.broadcast('camera:state', cameraState())
}

/** Live-Bild der Kamera im Vollbild – zur Kontrolle (auf dem Bildschirm des Kamera-Fensters) */
export function toggleLive(on?: boolean): void {
  const want = on ?? !liveWindow
  if (!want) {
    if (liveWindow && !liveWindow.isDestroyed()) liveWindow.destroy()
    liveWindow = null
    hooks?.broadcast('camera:state', cameraState())
    hooks?.statusChanged()
    return
  }
  if (liveWindow || !hooks) return
  const ref = miniWindow ?? BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
  const display = ref ? screen.getDisplayMatching(ref.getBounds()) : screen.getPrimaryDisplay()
  liveWindow = new BrowserWindow({
    ...display.bounds,
    frame: false,
    backgroundColor: '#000000',
    alwaysOnTop: true,
    skipTaskbar: true,
    webPreferences: { preload: hooks.preload, sandbox: false }
  })
  liveWindow.setAlwaysOnTop(true, 'screen-saver')
  if (process.platform === 'darwin') liveWindow.setSimpleFullScreen(true)
  else liveWindow.setFullScreen(true)
  void liveWindow.loadURL(`${hooks.baseUrl()}/camera-live?window=1`)
  liveWindow.on('closed', () => {
    liveWindow = null
    hooks?.broadcast('camera:state', cameraState())
    hooks?.statusChanged()
  })
  hooks.broadcast('camera:state', cameraState())
  hooks.statusChanged()
}

export function closeCameraWindows(): void {
  toggleLive(false)
  if (miniWindow && !miniWindow.isDestroyed()) miniWindow.destroy()
}

// ------------------------------------------------------------------ Live-Bild über den lokalen Server

/** /camera/snapshot (frisches Standbild) und /camera/mjpeg (Durchleitung eines MJPEG-Streams) */
export async function handleCameraHttp(req: IncomingMessage, res: ServerResponse, path: string): Promise<boolean> {
  if (!path.startsWith('/camera/')) return false
  const s = getSettings().camera
  try {
    if (path === '/camera/snapshot') {
      const img = await snapshot(conn(), s.snapshotUrl)
      res.writeHead(200, { 'Content-Type': img[0] === 0x89 ? 'image/png' : 'image/jpeg', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' })
      res.end(img)
      return true
    }
    if (path === '/camera/mjpeg' && s.liveUrl) {
      const c = conn()
      const url = /^https?:/.test(s.liveUrl) ? s.liveUrl : `http://${c.host}${s.liveUrl.startsWith('/') ? '' : '/'}${s.liveUrl}`
      const up = await camFetch(url, c.username, c.password, { timeoutMs: 0 })
      res.writeHead(up.status, { 'Content-Type': up.headers.get('content-type') ?? 'multipart/x-mixed-replace', 'Cache-Control': 'no-store' })
      const reader = up.body!.getReader()
      req.on('close', () => void reader.cancel().catch(() => {}))
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        if (!res.write(value)) await new Promise((r) => res.once('drain', r))
      }
      res.end()
      return true
    }
  } catch (e) {
    if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end((e as Error).message)
    return true
  }
  res.writeHead(404).end()
  return true
}

