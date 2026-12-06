// Netzwerk-Kamera: Positionen anfahren, Standbild aufnehmen und an OBS senden,
// kleines Kamera-Fenster und Live-Kontrolle im Vollbild.
import { BrowserWindow, screen } from 'electron'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { gotoPreset, snapshot, onvifPresets, resetOnvifCache, camFetch, type CameraConn } from './camera-protocols'
import { getCameraPassword, getSettings } from './settings'
import { savePhoto, photoPath } from './photos'
import { ffmpegPath, grabFrame, jpegSize, rtspWithAuth, streamMjpeg } from './ffmpeg'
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

// ------------------------------------------------------------------ Bild holen (ONVIF, RTSP oder Standbild-Adresse)

let autoResolved: 'onvif' | 'rtsp' | null = null

function rtspUrl(sub = false): string {
  const s = getSettings().camera
  const c = conn()
  let url = (s.rtspUrl || 'rtsp://{host}:554/1').replace(/\{host\}/g, c.host)
  // Für die Live-Vorschau den kleineren Zweitstream nehmen (…/1 → …/2), falls vorhanden
  if (sub && /\/1$/.test(url)) url = url.replace(/\/1$/, '/2')
  return rtspWithAuth(url, c.username, c.password)
}

function onvifConn(): CameraConn {
  const s = getSettings().camera
  const c = conn()
  return { ...c, protocol: 'onvif', port: c.protocol === 'onvif' ? c.port : s.onvifPort || 80 }
}

/** Holt das Foto in bestmöglicher Qualität. „Automatisch“: RTSP-Hauptstream (volle Auflösung), sonst ONVIF. */
export async function getImage(): Promise<{ buf: Buffer; via: string }> {
  const s = getSettings().camera
  switch (s.imageSource) {
    case 'url':
      return { buf: await snapshot(conn(), s.snapshotUrl), via: 'Standbild-Adresse' }
    case 'onvif':
      return { buf: await snapshot(onvifConn(), ''), via: 'ONVIF' }
    case 'rtsp':
      return { buf: await grabFrame(rtspUrl()), via: 'RTSP-Stream' }
    default: {
      const order: ('rtsp' | 'onvif')[] = autoResolved === 'onvif' || !ffmpegPath() ? ['onvif', 'rtsp'] : ['rtsp', 'onvif']
      const errors: string[] = []
      for (const way of order) {
        try {
          const buf = way === 'rtsp' ? await grabFrame(rtspUrl()) : await snapshot(onvifConn(), '')
          autoResolved = way
          return { buf, via: way === 'rtsp' ? 'RTSP-Stream' : 'ONVIF' }
        } catch (e) {
          errors.push(`${way.toUpperCase()}: ${(e as Error).message}`)
        }
      }
      throw new Error(`Kein Bild von der Kamera. ${errors.join(' · ')}`)
    }
  }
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
    const { buf: img } = await getImage()
    const info = savePhoto(img, img[0] === 0x89 ? 'png' : 'jpg')
    if (s.photo.autoSend) {
      setPhoto({ name: info.name, url: hooks!.mediaUrl(photoPath(info.name)), takenAt: info.takenAt, visible: true })
    }
    hooks?.broadcast('photo:taken', info)
    return s.photo.autoSend ? 'Foto aufgenommen und an OBS gesendet' : 'Foto aufgenommen'
  })
}

export function testCamera(): Promise<CamResult & { presets?: string[] }> {
  return (async () => {
    resetOnvifCache()
    autoResolved = null
    try {
      const c = conn()
      const parts: string[] = []
      let presets: string[] | undefined
      // ONVIF-Positionen auslesen (zur Info; bei VISCA-Steuerung optional)
      try {
        presets = (await onvifPresets(onvifConn())).map((p) => p.name)
      } catch (e) {
        if (c.protocol === 'onvif') throw e
      }
      const { buf, via } = await getImage()
      const size = jpegSize(buf)
      parts.push(`Bild über ${via}${size ? `: ${size.w} × ${size.h}` : ''} (${Math.round(buf.length / 1024)} KB).`)
      if (c.protocol.startsWith('visca')) parts.push('Positionen werden per VISCA angefahren – bitte einmal mit den Knöpfen testen.')
      if (presets) parts.push(`${presets.length} Positionen per ONVIF gefunden.`)
      return { ok: true, presets, message: `Verbindung erfolgreich. ${parts.join(' ')}` }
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
    height: 680,
    minWidth: 240,
    minHeight: 420,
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
      const { buf: img } = await getImage()
      res.writeHead(200, { 'Content-Type': img[0] === 0x89 ? 'image/png' : 'image/jpeg', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' })
      res.end(img)
      return true
    }
    // Live-Vorschau aus dem RTSP-Stream (über FFmpeg), wenn keine eigene MJPEG-Adresse eingetragen ist
    if (path === '/camera/mjpeg' && !s.liveUrl && s.imageSource !== 'url' && s.imageSource !== 'onvif' && ffmpegPath()) {
      // ?small=1: kleines Vorschaubild fürs Kamera-Fenster (weniger Rechenleistung)
      streamMjpeg(rtspUrl(true), req, res, /[?&]small=1/.test(req.url ?? ''))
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

