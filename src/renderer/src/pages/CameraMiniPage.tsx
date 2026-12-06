import { useEffect, useRef, useState } from 'react'
import { deviceIdFor, onCamerasChanged } from '../lib/camera'
import type { PhotoInfo, Settings } from '@shared/types'
import type { CameraState } from '../../../preload/api'
import { PhotoBlock } from '../components/PhotoBlock'
import { setPhotoState, usePhotoState } from '../lib/photo'
import { ensureBase, getBase } from '../lib/media'

/** Kompaktes Kamera-Fenster: 3 Positionen, Foto → OBS, Live-Kontrolle */
export function CameraMiniPage() {
  const api = window.api!
  const [settings, setSettings] = useState<Settings | null>(null)
  const [state, setState] = useState<CameraState | null>(null)
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [, setBase] = useState('')
  const photo = usePhotoState()

  useEffect(() => {
    document.title = 'Kamera'
    void ensureBase().then(setBase)
    const load = (): void => void api.getSettings().then(setSettings)
    load()
    void api.cameraState().then(setState)
    void api.getPhoto().then(setPhotoState)
    const offs = [
      api.onCameraState((s) => {
        setState(s)
        load()
      }),
      api.onPhoto(setPhotoState),
      api.onCameraError((e) => setMsg({ text: e, error: true })),
      api.onPhotoTaken((p: PhotoInfo) => setMsg({ text: `📸 ${new Date(p.takenAt).toLocaleTimeString('de-DE')} gesendet`, error: false }))
    ]
    window.addEventListener('focus', load)
    return () => {
      offs.forEach((o) => o())
      window.removeEventListener('focus', load)
    }
  }, [])

  const run = async (key: string, fn: () => Promise<{ ok: boolean; error?: string; message?: string }>): Promise<void> => {
    setBusy(key)
    const r = await fn()
    setBusy(null)
    setMsg(r.ok ? { text: r.message ?? 'OK', error: false } : { text: r.error ?? 'Fehler', error: true })
  }

  // „wird aufgenommen …“ nicht ewig stehen lassen, falls keine Rückmeldung kommt
  useEffect(() => {
    if (!msg || msg.error || !msg.text.includes('wird aufgenommen')) return
    const t = setTimeout(() => setMsg((m) => (m === msg ? null : m)), 20000)
    return () => clearTimeout(t)
  }, [msg])

  const presets = settings?.camera.presets ?? []
  const notSet = settings?.camera.source === 'ip' && !settings.camera.host

  const cam = settings?.camera
  const sourceText = !cam ? '' : cam.source === 'ip' ? `Netzwerk-Kamera · ${cam.host || 'keine Adresse'}` : `USB-Kamera · ${settings?.photo.camera || 'keine gewählt'}`

  return (
    <div className="cam-mini">
      {cam && (
        <div className={`cam-source ${cam.source === 'usb' ? 'usb' : ''}`} title="Aus dieser Quelle kommen Live-Bild und Foto">
          {sourceText}
        </div>
      )}
      {settings && cam?.miniLive && !(cam.source === 'ip' && !cam.host) && <MiniLive settings={settings} />}
      {notSet && (
        <div className="cam-hint">
          Kamera noch nicht eingerichtet.
          <br />
          Hauptfenster → 📷 Kamera-Foto → Kamera
        </div>
      )}
      {settings?.camera.source === 'ip' && (
        <div className="cam-presets">
          {presets.map((p, i) => (
            <button key={i} className={state?.lastPreset === i ? 'active' : ''} disabled={!!busy} onClick={() => void run(`p${i}`, () => api.cameraPreset(i))}>
              <span className="cam-num">{i + 1}</span>
              {p.name}
            </button>
          ))}
        </div>
      )}
      <button className="cam-shoot" disabled={busy === 'photo'} onClick={() => void run('photo', () => api.cameraPhoto())}>
        {busy === 'photo' ? '📸 …' : '📸 Foto → OBS'}
      </button>
      <div className="cam-last">
        <div className="cam-label">Wird an OBS gesendet{photo?.visible && photo.takenAt ? ` · ${new Date(photo.takenAt).toLocaleTimeString('de-DE')}` : ''}</div>
        <div className="cam-last-img">{photo?.visible && photo.url ? <PhotoBlock base={getBase()} /> : <span>kein Foto aktiv</span>}</div>
        <button className="small" disabled={!photo?.name} onClick={() => void api.setPhotoVisible(!photo?.visible)}>
          {photo?.visible ? 'Foto ausblenden' : 'Foto einblenden'}
        </button>
      </div>
      <button className={`cam-live ${state?.live ? 'active' : ''}`} onClick={() => void api.cameraLive()}>
        {state?.live ? '✕ Live-Kontrolle schließen' : '👁 Live-Kontrolle (Vollbild)'}
      </button>
      {msg && <div className={`cam-msg ${msg.error ? 'error' : ''}`}>{msg.text}</div>}
    </div>
  )
}

/** Live-Bild der Kamera im Kamera-Fenster (in den Einstellungen abschaltbar) */
function MiniLive({ settings }: { settings: Settings }) {
  const cam = settings.camera
  const videoRef = useRef<HTMLVideoElement>(null)
  const [src, setSrc] = useState('')
  const [mode, setMode] = useState<'mjpeg' | 'snap' | 'usb'>(cam.source === 'usb' ? 'usb' : cam.liveUrl || cam.imageSource === 'auto' || cam.imageSource === 'rtsp' ? 'mjpeg' : 'snap')
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const camKey = `${cam.source}|${cam.host}|${cam.rtspUrl}|${cam.imageSource}|${cam.liveUrl}|${settings.photo.camera}`

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | null = null
    setError('')
    if (mode === 'usb') {
      void (async () => {
        try {
          const id = await deviceIdFor(settings.photo.camera)
          stream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: id }, width: { ideal: 640 } }, audio: false })
          if (stopped) return stream.getTracks().forEach((t) => t.stop())
          if (videoRef.current) videoRef.current.srcObject = stream
          // iPhone getrennt → neu verbinden, sobald es wieder da ist
          stream.getVideoTracks()[0]?.addEventListener('ended', () => !stopped && setRetry((n) => n + 1))
        } catch (e) {
          if (stopped) return
          setError((e as Error).message)
          let fired = false
          const again = (): void => {
            if (fired) return
            fired = true
            off()
            if (!stopped) setRetry((n) => n + 1)
          }
          const off = onCamerasChanged(again)
          setTimeout(again, 10000)
        }
      })()
    } else if (mode === 'mjpeg') {
      setSrc(`${getBase()}/camera/mjpeg?small=1&t=${Date.now()}`)
    } else {
      // Standbilder: etwa 1 pro Sekunde
      const tick = (): void => {
        if (stopped) return
        const url = `${getBase()}/camera/snapshot?t=${Date.now()}`
        const img = new Image()
        img.onload = () => {
          if (stopped) return
          setSrc(url)
          setError('')
          setTimeout(tick, 1000)
        }
        img.onerror = () => {
          if (stopped) return
          setError('Kein Bild von der Kamera')
          setTimeout(tick, 3000)
        }
        img.src = url
      }
      tick()
    }
    return () => {
      stopped = true
      stream?.getTracks().forEach((t) => t.stop())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, camKey, retry])

  return (
    <div className="cam-live-mini">
      <div className="cam-label"><span className="live-dot" /> Live-Bild</div>
      <div className="cam-last-img">
        {mode === 'usb' ? (
          <video ref={videoRef} autoPlay muted playsInline />
        ) : (
          src && (
            <img
              src={src}
              onError={() => {
                // MJPEG nicht verfügbar → Standbilder; Abbruch während des Laufs → neu verbinden
                if (mode === 'mjpeg') setMode('snap')
                else setTimeout(() => setRetry((r) => r + 1), 2000)
              }}
            />
          )
        )}
        {error && <span className="cam-live-err">{error}</span>}
      </div>
    </div>
  )
}
