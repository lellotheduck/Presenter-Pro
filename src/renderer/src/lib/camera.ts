// Kamera: Standbild in voller Auflösung aufnehmen (z. B. 360°-Kamera als USB-Webcam).
import type { PhotoConfig, PhotoInfo } from '@shared/types'

let stream: MediaStream | null = null
let streamKey = ''
let video: HTMLVideoElement | null = null
const listeners = new Set<(s: MediaStream | null) => void>()

export async function listCameras(): Promise<MediaDeviceInfo[]> {
  // Gerätenamen gibt es erst nach einer Kamera-Freigabe
  let devices = await navigator.mediaDevices.enumerateDevices()
  if (devices.some((d) => d.kind === 'videoinput' && !d.label)) {
    await window.api?.askCamera()
    const s = await navigator.mediaDevices.getUserMedia({ video: true }).catch(() => null)
    s?.getTracks().forEach((t) => t.stop())
    devices = await navigator.mediaDevices.enumerateDevices()
  }
  return devices.filter((d) => d.kind === 'videoinput')
}

/**
 * Findet genau die gewählte Kamera. Bewusst KEIN Rückfall auf eine andere Kamera –
 * sonst landet plötzlich das Bild der eingebauten Kamera oder eines iPhones (Integrations-Kamera) in OBS.
 */
export async function deviceIdFor(label: string): Promise<string> {
  if (!label) throw new Error('Keine USB-Kamera ausgewählt – bitte unter „Kamera-Foto → Kamera“ die richtige Kamera wählen.')
  const cams = await listCameras()
  const id = cams.find((c) => c.label === label)?.deviceId
  if (!id) throw new Error(`Die gewählte Kamera „${label}“ ist nicht verbunden. Es wird keine andere Kamera verwendet.`)
  return id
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
