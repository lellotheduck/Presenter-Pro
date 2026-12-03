import { useEffect, useRef, useState } from 'react'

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

  useEffect(() => {
    document.body.style.background = '#000'
    document.body.style.cursor = 'none'
    const close = (): void => void api?.cameraLive(false)
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') close()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('click', close)
    let stop = false
    let stream: MediaStream | null = null
    void (async () => {
      const s = await api?.getSettings()
      if (!s) return
      if (s.camera.source === 'usb') {
        setMode('usb')
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 } } }).catch((e: Error) => (setError(e.message), null))
        if (stream && videoRef.current) videoRef.current.srcObject = stream
      } else if (s.camera.liveUrl) {
        setMode('mjpeg')
        setSrc(`/camera/mjpeg?t=${Date.now()}`)
      } else {
        // Fortlaufende Standbilder: nächstes Bild laden, sobald das vorige da ist
        setMode('snap')
        let n = 0
        const t0 = Date.now()
        let last = 0
        const next = (): void => {
          if (stop) return
          // höchstens ~6 Bilder pro Sekunde, um die Kamera nicht zu überlasten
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
    })()
    return () => {
      stop = true
      stream?.getTracks().forEach((t) => t.stop())
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('click', close)
    }
  }, [])

  return (
    <div className="cam-live-page">
      {mode === 'usb' ? <video ref={videoRef} autoPlay muted playsInline /> : src && <img src={src} onError={() => mode === 'mjpeg' && setError('Live-Stream nicht erreichbar.')} />}
      <div className="cam-live-badge">● LIVE-KONTROLLE{mode === 'snap' && fps ? ` · ${fps} Bilder/s` : ''} · Esc oder Klick = schließen</div>
      {error && <div className="cam-live-error">{error}</div>}
    </div>
  )
}
