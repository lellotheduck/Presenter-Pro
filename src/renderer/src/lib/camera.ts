// Kamera: Standbild in voller Auflösung aufnehmen (z. B. 360°-Kamera als USB-Webcam).
import type { PhotoConfig, PhotoInfo } from '@shared/types'

let stream: MediaStream | null = null
let streamKey = ''
let video: HTMLVideoElement | null = null
const listeners = new Set<(s: MediaStream | null) => void>()

export async function listCameras(): Promise<MediaDeviceInfo[]> {
  // Bewusst KEIN getUserMedia({ video: true }) – das würde die Standardkamera (z. B. MacBook) einschalten.
  // Die Namen kommen über die Kamera-Freigabe des Systems und die Berechtigungsprüfung der App.
  await window.api?.askCamera()
  const devices = await navigator.mediaDevices.enumerateDevices()
  return devices.filter((d) => d.kind === 'videoinput' && d.label)
}

/** Vergleicht Kameranamen tolerant (Anführungszeichen, Groß-/Kleinschreibung, Leerzeichen) */
const norm = (l: string): string => l.toLowerCase().replace(/["'„“”‚‘’«»]/g, '').replace(/\s+/g, ' ').trim()

function findCam(cams: MediaDeviceInfo[], label: string): MediaDeviceInfo | undefined {
  return cams.find((c) => c.label === label) ?? cams.find((c) => norm(c.label) === norm(label))
}

/** Meldet, wenn eine Kamera angeschlossen/getrennt wird (z. B. iPhone als Kamera kommt in Reichweite) */
export function onCamerasChanged(fn: () => void): () => void {
  const md = navigator.mediaDevices
  if (!md) return () => {}
  md.addEventListener('devicechange', fn)
  return () => md.removeEventListener('devicechange', fn)
}

/**
 * Findet genau die gewählte Kamera. Bewusst KEIN Rückfall auf eine andere Kamera –
 * sonst landet plötzlich das Bild der eingebauten Kamera oder eines iPhones (Integrations-Kamera) in OBS.
 * Ein iPhone meldet sich oft erst nach einigen Sekunden an – deshalb wird kurz gewartet.
 */
export async function deviceIdFor(label: string, waitMs = 8000): Promise<string> {
  if (!label) throw new Error('Keine USB-Kamera ausgewählt – bitte unter „Kamera-Foto → Kamera“ die richtige Kamera wählen.')
  const until = Date.now() + waitMs
  for (;;) {
    const cam = findCam(await listCameras(), label)
    if (cam) return cam.deviceId
    if (Date.now() >= until) break
    await new Promise<void>((r) => {
      const t = setTimeout(done, 1000)
      const off = onCamerasChanged(done)
      function done(): void {
        clearTimeout(t)
        off()
        r()
      }
    })
  }
  const iphone = /iphone|ipad/i.test(label)
    ? ' Beim iPhone: entsperren bzw. Bildschirm einschalten, WLAN und Bluetooth an Mac und iPhone einschalten, gleiche Apple-ID – dann erneut versuchen.'
    : ''
  throw new Error(`Die gewählte Kamera „${label}“ ist nicht verbunden. Es wird keine andere Kamera verwendet.${iphone}`)
}

/** Öffnet die Kamera (oder gibt den laufenden Stream zurück) */
export async function openCamera(cfg: PhotoConfig): Promise<MediaStream> {
  const key = `${cfg.camera}|${cfg.width}x${cfg.height}`
  if (stream && streamKey === key && stream.active) return stream
  closeCamera()
  await window.api?.askCamera()
  const deviceId = await deviceIdFor(cfg.camera)
  stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { deviceId: { exact: deviceId }, width: { ideal: cfg.width }, height: { ideal: cfg.height } }
  })
  streamKey = key
  listeners.forEach((l) => l(stream))
  return stream
}

export function closeCamera(): void {
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
  streamKey = ''
  video = null
  listeners.forEach((l) => l(null))
}

export function onStream(fn: (s: MediaStream | null) => void): () => void {
  listeners.add(fn)
  fn(stream)
  return () => listeners.delete(fn)
}

export function cameraResolution(): string {
  const s = stream?.getVideoTracks()[0]?.getSettings()
  return s?.width ? `${s.width} × ${s.height}` : ''
}

async function grab(s: MediaStream): Promise<Blob> {
  if (!video || video.srcObject !== s) {
    video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.srcObject = s
    await video.play()
  }
  // Warten, bis ein Bild da ist
  for (let i = 0; i < 50 && !video.videoWidth; i++) await new Promise((r) => setTimeout(r, 50))
  const canvas = document.createElement('canvas')
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  canvas.getContext('2d')!.drawImage(video, 0, 0)
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Kein Bild von der Kamera'))), 'image/jpeg', 0.92))
}

let busy = false

/**
 * Nimmt ein Foto auf. Ist die Kamera nicht dauerhaft offen, wird sie kurz geöffnet
 * (mit Wartezeit, damit Belichtung und Weißabgleich sich einstellen) und danach wieder geschlossen.
 */
export async function takePhoto(cfg: PhotoConfig, onCountdown?: (n: number) => void): Promise<PhotoInfo> {
  if (busy) throw new Error('Es wird gerade schon ein Foto aufgenommen.')
  busy = true
  try {
    const wasOpen = !!stream?.active
    const s = await openCamera(cfg)
    for (let n = cfg.countdown; n > 0; n--) {
      onCountdown?.(n)
      await new Promise((r) => setTimeout(r, 1000))
    }
    onCountdown?.(0)
    if (!wasOpen && cfg.countdown < 2) await new Promise((r) => setTimeout(r, 1500)) // Belichtung einstellen lassen
    const blob = await grab(s)
    const info = await window.api!.savePhoto(new Uint8Array(await blob.arrayBuffer()), cfg.autoSend)
    if (!cfg.keepOpen && !previewActive) closeCamera()
    return info
  } finally {
    busy = false
  }
}

let previewActive = false
export function setPreviewActive(v: boolean): void {
  previewActive = v
}
