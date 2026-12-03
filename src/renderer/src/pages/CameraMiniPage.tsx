import { useEffect, useState } from 'react'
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

  return (
    <div className="cam-mini">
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
