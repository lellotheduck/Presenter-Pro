import { useEffect, useRef, useState } from 'react'
import type { PhotoConfig, PhotoInfo, ServerInfo } from '@shared/types'
import type { BlockConfig } from '@shared/obs'
import { useStore } from '../store'
import { cameraResolution, closeCamera, listCameras, onStream, openCamera, setPreviewActive } from '../lib/camera'
import { usePhotoState } from '../lib/photo'
import { mediaSrc, registerMedia, onMediaChange } from '../lib/media'
import { PhotoBlock } from '../components/PhotoBlock'
import { ensureBase, getBase } from '../lib/media'

/** Kamera-Foto: Bild aufnehmen (z. B. 360°-Kamera) und an einen eigenen OBS-Link senden */
export function PhotoView() {
  const { settings, notify, capturePhoto, photoBusy, photoCountdown, scenes, setScene, activeSceneId } = useStore()
  const cfg = settings!.photo
  const photo = usePhotoState()
  const [cams, setCams] = useState<MediaDeviceInfo[]>([])
  const [preview, setPreview] = useState(false)
  const [res, setRes] = useState('')
  const [list, setList] = useState<PhotoInfo[]>([])
  const [paths, setPaths] = useState<Record<string, string>>({})
  const [server, setServer] = useState<ServerInfo | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [, bump] = useState(0)

  const reload = async (): Promise<void> => {
    const l = await window.api!.listPhotos()
    setList(l)
    const p: Record<string, string> = {}
    for (const x of l.slice(0, 40)) p[x.name] = await window.api!.photoPath(x.name)
    setPaths(p)
    await registerMedia(Object.values(p))
  }

  useEffect(() => {
    void ensureBase().then(() => bump((x) => x + 1))
    void reload()
    void window.api!.serverInfo().then(setServer)
    void listCameras().then(setCams).catch(() => {})
    const onTaken = (): void => void reload()
    window.addEventListener('photo-taken', onTaken)
    const offMedia = onMediaChange(() => bump((x) => x + 1))
    const offStream = onStream((s) => {
      if (videoRef.current) videoRef.current.srcObject = s
      setRes(s ? cameraResolution() : '')
    })
    return () => {
      window.removeEventListener('photo-taken', onTaken)
      offMedia()
      offStream()
      setPreviewActive(false)
      if (!useStore.getState().settings?.photo.keepOpen) closeCamera()
    }
  }, [])

  const save = async (patch: Partial<PhotoConfig>): Promise<void> => {
    const r = await window.api!.saveSettings({ photo: { ...cfg, ...patch } })
    useStore.setState({ settings: r.settings })
  }

  const togglePreview = async (on: boolean): Promise<void> => {
    setPreview(on)
    setPreviewActive(on)
    try {
      if (on) {
        const s = await openCamera(cfg)
        if (videoRef.current) videoRef.current.srcObject = s
        setTimeout(() => setRes(cameraResolution()), 500)
      } else if (!cfg.keepOpen) closeCamera()
    } catch (e) {
      notify(`Kamera: ${(e as Error).message}`, 'error')
      setPreview(false)
    }
  }

  const block = settings!.obsBlocks.foto
  const setBlock = async (p: Partial<BlockConfig>): Promise<void> => {
    const r = await window.api!.saveSettings({ obsBlocks: { ...settings!.obsBlocks, foto: { ...block, ...p } } })
    useStore.setState({ settings: r.settings })
    if (r.ndiError) notify(`NDI: ${r.ndiError}`, 'error')
  }

  const host = server ? `http://${settings!.allowNetwork ? (server.addresses.find((a) => a !== '127.0.0.1') ?? '127.0.0.1') : '127.0.0.1'}:${server.port}` : ''
  const link = `${host}/obs/foto`
  const copy = (t: string): void => {
    void navigator.clipboard.writeText(t)
    notify('Kopiert')
  }
  const fmt = (iso: string | null): string => (iso ? new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '')

  return (
    <div className="photo-view">
      <section className="panel ph-main">
        <div className="ph-top">
          <div className="ph-box">
            <div className="box-title">Kamera {res && <span className="muted">· {res}</span>}</div>
            <div className="ph-screen">
              <video ref={videoRef} autoPlay muted playsInline style={{ display: preview ? 'block' : 'none' }} />
              {!preview && <div className="ph-empty">Vorschau aus</div>}
              {photoCountdown > 0 && <div className="ph-count">{photoCountdown}</div>}
            </div>
            <label className="inline"><input type="checkbox" checked={preview} onChange={(e) => void togglePreview(e.target.checked)} /> Live-Vorschau</label>
          </div>
          <div className="ph-box">
            <div className="box-title">
              Wird gesendet {photo?.visible ? <span className="badge live">AN</span> : <span className="muted">(aus)</span>} {photo?.takenAt && <span className="muted">· {fmt(photo.takenAt)}</span>}
            </div>
            <div className="ph-screen">
              {photo?.visible && photo.url ? <PhotoBlock base={getBase()} /> : <div className="ph-empty">Kein Foto aktiv</div>}
            </div>
            <div className="row gap">
              <button className={photo?.visible ? 'active' : ''} disabled={!photo?.name} onClick={() => void window.api!.setPhotoVisible(!photo?.visible)}>
                {photo?.visible ? 'Ausblenden' : 'Einblenden'}
              </button>
            </div>
          </div>
        </div>

        <button className="ph-shoot primary" disabled={photoBusy} onClick={() => void capturePhoto()}>
          {photoBusy ? (photoCountdown > 0 ? `📸 ${photoCountdown} …` : '📸 Nehme auf …') : '📸 Foto aufnehmen'}
        </button>
        <p className="hint center-text">
          Auslösen auch per Tastenkürzel <kbd>{settings!.shortcuts.photo || '–'}</kbd> (funktioniert auch, wenn OBS im Vordergrund ist), Stream-Deck-Taste „Foto aufnehmen“ oder
          Web-Befehl <code>{host}/api/foto</code> (z. B. aus OBS, Companion).
        </p>

        <div className="box-title">Aufgenommene Fotos (Klick = senden)</div>
        <div className="ph-gallery">
          {list.slice(0, 40).map((p) => (
            <div key={p.name} className={`ph-thumb ${photo?.name === p.name && photo.visible ? 'live' : ''}`}>
              <button className="ph-thumb-img" onClick={() => void window.api!.sendPhoto(p.name)} title="Dieses Foto senden">
                {mediaSrc(paths[p.name]) && <img src={mediaSrc(paths[p.name])} />}
              </button>
              <div className="row gap">
                <span className="small-text muted grow">{fmt(p.takenAt)}</span>
                <button className="icon tiny" title="Im Finder/Explorer zeigen" onClick={() => void window.api!.showItem(paths[p.name])}>📂</button>
                <button
                  className="icon tiny"
                  title="Löschen"
                  onClick={async () => {
                    if (!confirm('Foto löschen?')) return
                    await window.api!.deletePhoto(p.name)
                    void reload()
                  }}
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
          {!list.length && <p className="empty">Noch keine Fotos.</p>}
        </div>
      </section>

      <aside className="panel ph-side">
        <div className="card-lite form">
          <div className="box-title">Kamera</div>
          <select value={cfg.camera} onChange={(e) => void save({ camera: e.target.value })}>
            <option value="">Standardkamera</option>
            {cams.map((c) => (
              <option key={c.deviceId} value={c.label}>{c.label || 'Kamera'}</option>
            ))}
          </select>
          <label>Auflösung (die Kamera liefert die nächstmögliche)</label>
          <select value={`${cfg.width}x${cfg.height}`} onChange={(e) => { const [w, h] = e.target.value.split('x').map(Number); void save({ width: w, height: h }) }}>
            <option value="5760x2880">5760 × 2880 (360°, 5,7K)</option>
            <option value="3840x1920">3840 × 1920 (360°, 4K)</option>
            <option value="1920x960">1920 × 960 (360°, HD)</option>
            <option value="3840x2160">3840 × 2160 (4K, 16:9)</option>
            <option value="1920x1080">1920 × 1080 (Full HD)</option>
          </select>
          <label>Countdown vor der Aufnahme</label>
          <select value={cfg.countdown} onChange={(e) => void save({ countdown: Number(e.target.value) })}>
            <option value={0}>sofort</option>
            <option value={3}>3 Sekunden</option>
            <option value={5}>5 Sekunden</option>
            <option value={10}>10 Sekunden</option>
          </select>
          <label className="inline"><input type="checkbox" checked={cfg.autoSend} onChange={(e) => void save({ autoSend: e.target.checked })} /> Neues Foto sofort senden</label>
          <label className="inline" title="Schnellere Aufnahme ohne Wartezeit; die Kamera-Lampe bleibt an">
            <input type="checkbox" checked={cfg.keepOpen} onChange={(e) => void save({ keepOpen: e.target.checked }).then(() => { if (!e.target.checked && !preview) closeCamera() })} /> Kamera dauerhaft bereithalten
          </label>
          <button className="small" onClick={() => void listCameras().then(setCams)}>Kameras neu suchen</button>
        </div>

        <div className="card-lite form">
          <div className="box-title">Darstellung</div>
          <select value={cfg.display} onChange={(e) => void save({ display: e.target.value as PhotoConfig['display'] })}>
            <option value="contain">Ganzes Bild zeigen</option>
            <option value="cover">Bild füllend (Ränder abgeschnitten)</option>
            <option value="pan">360°-Schwenk (Panorama läuft langsam durch)</option>
          </select>
          {cfg.display === 'pan' && (
            <label className="inline">
              Eine Umdrehung in
              <input type="number" min={5} max={600} value={cfg.panSeconds} style={{ width: 70 }} onChange={(e) => void save({ panSeconds: Number(e.target.value) })} /> Sekunden
            </label>
          )}
        </div>

        <div className="card-lite">
          <div className="box-title">OBS & NDI</div>
          <div className="url-row">
            <code className="grow">{link}</code>
            <button className="small" onClick={() => copy(link)}>Kopieren</button>
          </div>
          <p className="hint">In OBS als Browserquelle (1920 × 1080). Zeigt immer das zuletzt gesendete Foto – unabhängig von allen anderen Ausgaben.</p>
          <label className="inline"><input type="checkbox" checked={block.transparent} onChange={(e) => void setBlock({ transparent: e.target.checked })} /> Transparenter Hintergrund</label>
          <label className="inline"><input type="checkbox" checked={block.ndi} onChange={(e) => void setBlock({ ndi: e.target.checked })} /> Als NDI-Quelle „Presenter-Pro – Kamera-Foto“ senden</label>
          {scenes.some((s) => s.id === 'foto') && settings!.mode !== 'obs' && (
            <button className={activeSceneId === 'foto' ? 'active' : ''} onClick={() => setScene('foto')}>
              {activeSceneId === 'foto' ? '✓ Foto ist auf dem Beamer' : 'Auf Beamer zeigen'}
            </button>
          )}
        </div>

        <p className="hint">
          360°-Kameras (z. B. Insta360 im Webcam-Modus, Ricoh Theta im Live-/UVC-Modus) erscheinen als normale USB-Webcam und liefern meist ein Panoramabild (2:1).
          Die Fotos werden in der Bibliothek im Ordner „Fotos“ gespeichert.
        </p>
      </aside>
    </div>
  )
}
