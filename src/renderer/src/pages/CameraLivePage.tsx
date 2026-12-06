import { useEffect, useRef, useState } from 'react'
import { deviceIdFor } from '../lib/camera'

/**
 * Live-Kontrolle der Kamera im Vollbild. Netzwerk-Kamera: MJPEG-Stream (falls eingetragen)
 * oder fortlaufende Standbilder; USB-Kamera: direktes Kamerabild.
 */
export function CameraLivePage() {
  const api = window.api
  const [src, setSrc] = useState('')
  const [mode, setMode] = useState<'mjpeg' | 'snap' | 'usb' | null>(null)
  const [error, setError] = useState('')
  const [fps, setFps] = useState(0)
  const videoRef = useRef<HTMLVideoElement>(null)
  const stopRef = useRef(false)

  const startSnapshots = (): void => {
    setMode('snap')
    let n = 0
    const t0 = Date.now()
    let last = 0
    const next = (): void => {
      if (stopRef.current) return
      const wait = Math.max(0, 160 - (Date.now() - last))
      if (wait > 0) return void setTimeout(next, wait)
      last = Date.now()
      const img = new Image()
      const url = `/camera/snapshot?t=${Date.now()}`
      img.onload = () => {
        setSrc(url)
        setError('')
        n++
        setFps(Math.round((n / ((Date.now() - t0) / 1000)) * 10) / 10)
        next()
      }
      img.onerror = () => {
        setError('Kein Bild von der Kamera – Adresse/Anmeldung prüfen.')
        setTimeout(next, 1500)
      }
      img.src = url
    }
    next()
  }

  useEffect(() => {
    document.body.style.background = '#000'
    document.body.style.cursor = 'none'
    const close = (): void => void api?.cameraLive(false)
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') close()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('click', close)
    let stream: MediaStream | null = null
    void (async () => {
      const s = await api?.getSettings()
      if (!s) return
      if (s.camera.source === 'usb') {
        setMode('usb')
        // nur die gewählte Kamera – nie eine andere (z. B. eingebaute Kamera oder iPhone)
        try {
          const id = await deviceIdFor(s.photo.camera)
          stream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: id }, width: { ideal: 1920 } } })
        } catch (e) {
          setError((e as Error).message)
        }
        if (stream && videoRef.current) videoRef.current.srcObject = stream
      } else if (s.camera.liveUrl || s.camera.imageSource === 'auto' || s.camera.imageSource === 'rtsp') {
        // Flüssiges Live-Bild (MJPEG aus RTSP oder eigener Adresse); bei Fehler auf Standbilder umschalten
        setMode('mjpeg')
        setSrc(`/camera/mjpeg?t=${Date.now()}`)
      }
      if (s.camera.source !== 'usb' && !(s.camera.liveUrl || s.camera.imageSource === 'auto' || s.camera.imageSource === 'rtsp')) {
        startSnapshots()
      }
    })()
    return () => {
      stopRef.current = true
      stream?.getTracks().forEach((t) => t.stop())
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('click', close)
    }
  }, [])

  return (
    <div className="cam-live-page">
      {mode === 'usb' ? (
        <video ref={videoRef} autoPlay muted playsInline />
      ) : (
        src && <img src={src} onError={() => mode === 'mjpeg' && startSnapshots()} />
      )}
      <div className="cam-live-badge">● LIVE-KONTROLLE{mode === 'snap' && fps ? ` · ${fps} Bilder/s` : ''} · Esc oder Klick = schließen</div>
      {error && <div className="cam-live-error">{error}</div>}
    </div>
  )
}
