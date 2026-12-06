import { useEffect, useRef, useState } from 'react'
import type { CameraConfig, CameraProtocol, PhotoConfig, PhotoInfo, ServerInfo } from '@shared/types'
import type { BlockConfig } from '@shared/obs'
import { useStore } from '../store'
import { cameraResolution, closeCamera, listCameras, onCamerasChanged, onStream, openCamera, setPreviewActive } from '../lib/camera'
import { usePhotoState } from '../lib/photo'
import { mediaSrc, registerMedia, onMediaChange } from '../lib/media'
import { PhotoBlock } from '../components/PhotoBlock'
import type { PhotoFileInfo } from '../../../preload/api'
import { ensureBase, getBase } from '../lib/media'

/** Kamera-Foto: Bild aufnehmen (z. B. 360°-Kamera) und an einen eigenen OBS-Link senden */
export function PhotoView() {
  const { settings, notify, capturePhoto, photoBusy, photoCountdown, scenes, setScene, activeSceneId } = useStore()
  const cfg = settings!.photo
  const cam = settings!.camera
  const isIp = cam.source === 'ip'
  const [camPw, setCamPw] = useState('')
  const [camDraft, setCamDraft] = useState<CameraConfig>(cam)
  const [testMsg, setTestMsg] = useState<{ text: string; ok: boolean; presets?: string[] } | null>(null)
  const [camState, setCamState] = useState<{ lastPreset: number } | null>(null)
  const [snapTick, setSnapTick] = useState(0)
  const [fileInfo, setFileInfo] = useState<PhotoFileInfo | null>(null)
  const refreshFile = (): void => void window.api!.photoFileInfo().then(setFileInfo)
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
    // Liste automatisch auffrischen, sobald eine Kamera (z. B. das iPhone) kommt oder geht
    const offCams = onCamerasChanged(() => void listCameras().then(setCams).catch(() => {}))
    const onTaken = (): void => void reload()
    window.addEventListener('photo-taken', onTaken)
    refreshFile()
    const offTaken = window.api!.onPhotoTaken(() => {
      void reload()
      setTimeout(refreshFile, 300)
    })
    const offPhoto = window.api!.onPhoto(() => setTimeout(refreshFile, 300))
    const offCam = window.api!.onCameraState((st) => setCamState(st))
    void window.api!.cameraState().then(setCamState)
    const offMedia = onMediaChange(() => bump((x) => x + 1))
    const offStream = onStream((s) => {
      if (videoRef.current) videoRef.current.srcObject = s
      setRes(s ? cameraResolution() : '')
    })
    return () => {
      window.removeEventListener('photo-taken', onTaken)
      offTaken()
      offPhoto()
      offCam()
      offMedia()
      offStream()
      offCams()
      setPreviewActive(false)
      if (!useStore.getState().settings?.photo.keepOpen) closeCamera()
    }
  }, [])

  const save = async (patch: Partial<PhotoConfig>): Promise<void> => {
    const r = await window.api!.saveSettings({ photo: { ...cfg, ...patch } })
    useStore.setState({ settings: r.settings })
  }

  const saveCam = async (patch: Partial<CameraConfig>): Promise<void> => {
    const camera = { ...camDraft, ...patch }
    setCamDraft(camera)
    const r = await window.api!.saveSettings({ camera })
    useStore.setState({ settings: r.settings })
  }
  const PROTOCOL_PORTS: Record<CameraProtocol, number> = { onvif: 80, 'visca-udp': 52381, 'visca-udp-raw': 1259, 'visca-tcp': 5678, http: 80 }

  const shoot = async (): Promise<void> => {
    const r = await window.api!.cameraPhoto()
    if (!r.ok) notify(`Kamera: ${r.error}`, 'error')
    else if (isIp) notify(`📸 ${r.message}`)
  }
  const goto = async (i: number): Promise<void> => {
    const r = await window.api!.cameraPreset(i)
    if (!r.ok) notify(`Kamera: ${r.error}`, 'error')
  }

  // Vorschau der Netzwerk-Kamera: fortlaufende Standbilder
  useEffect(() => {
    if (!preview || !isIp) return
    let stop = false
    const loop = (): void => {
      if (stop) return
      const img = new Image()
      img.onload = img.onerror = () => {
        if (stop) return
        setSnapTick(Date.now())
        setTimeout(loop, 400)
      }
      img.src = `${getBase()}/camera/snapshot?t=${Date.now()}`
    }
    loop()
    return () => {
      stop = true
    }
  }, [preview, isIp])

  const togglePreview = async (on: boolean): Promise<void> => {
    if (isIp) {
      setPreview(on)
      return
    }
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
            <div className="box-title">Kamera {!isIp && res && <span className="muted">· {res}</span>}</div>
            <div className="ph-screen">
              <video ref={videoRef} autoPlay muted playsInline style={{ display: preview && !isIp ? 'block' : 'none' }} />
              {preview && isIp && snapTick > 0 && <img className="ph-snap" src={`${getBase()}/camera/snapshot?t=${snapTick}`} />}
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

        {isIp && (
          <div className="ph-presets">
            {cam.presets.map((p, i) => (
              <button key={i} className={camState?.lastPreset === i ? 'active' : ''} onClick={() => void goto(i)}>
                <span className="cam-num">{i + 1}</span> {p.name}
              </button>
            ))}
          </div>
        )}
        <div className="row gap">
          <button className="ph-shoot grow" disabled={photoBusy} onClick={() => void shoot()}>
            {photoBusy ? (photoCountdown > 0 ? `📸 ${photoCountdown} …` : '📸 Nehme auf …') : '📸 Foto aufnehmen → OBS'}
          </button>
          <button className="ph-side-btn" onClick={() => void window.api!.cameraLive()} title="Live-Bild der Kamera im Vollbild (Esc schließt)">👁 Live-Kontrolle</button>
          <button className="ph-side-btn" onClick={() => void window.api!.cameraMini(true)} title="Kleines Kamera-Fenster, bleibt im Vordergrund">🗗 Kamera-Fenster</button>
        </div>
        <p className="hint center-text">
          Bedienung auch über das <b>kleine Kamera-Fenster</b> (bleibt über OBS im Vordergrund) und das <b>Stream Deck</b>: Tasten „Kamera-Position“, „Foto aufnehmen“, „Live-Kontrolle“.
          Web-Befehle: <code>{host}/api/kamera/position/1</code>, <code>{host}/api/foto</code>, <code>{host}/api/kamera/live</code>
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
          <div className="row gap">
            <label className="inline"><input type="radio" checked={isIp} onChange={() => void saveCam({ source: 'ip' })} /> Netzwerk-Kamera (IP)</label>
            <label className="inline"><input type="radio" checked={!isIp} onChange={() => void saveCam({ source: 'usb' })} /> USB-Kamera</label>
          </div>
          {isIp ? (
            <>
              <div className="row gap wrap">
                <span className="muted small-text">Kamera-Vorlage:</span>
                <button
                  className="small"
                  title="Chameye 4K PTZ (z. B. CH420): VISCA over IP 52381, ONVIF 2000, RTSP 554/1, Benutzer admin"
                  onClick={() =>
                    void saveCam({ protocol: 'visca-udp', port: 52381, onvifPort: 2000, imageSource: 'auto', rtspUrl: 'rtsp://{host}:554/1', username: camDraft.username || 'admin', snapshotUrl: '', liveUrl: '' }).then(() =>
                      notify('Chameye-Einstellungen übernommen – jetzt IP-Adresse und Passwort eintragen und „Verbindung testen“.')
                    )
                  }
                >
                  Chameye 4K PTZ
                </button>
              </div>
              <label>Adresse (IP oder Name)</label>
              <input value={camDraft.host} placeholder="z. B. 192.168.1.50" onChange={(e) => setCamDraft({ ...camDraft, host: e.target.value })} onBlur={() => void saveCam({})} />
              <div className="grid2">
                <div>
                  <label>Steuerung</label>
                  <select value={camDraft.protocol} onChange={(e) => { const protocol = e.target.value as CameraProtocol; void saveCam({ protocol, port: PROTOCOL_PORTS[protocol] }) }}>
                    <option value="onvif">ONVIF (die meisten IP-Kameras)</option>
                    <option value="visca-udp">VISCA over IP (UDP, Sony-Format)</option>
                    <option value="visca-udp-raw">VISCA (UDP, ohne Kopf, Port 1259)</option>
                    <option value="visca-tcp">VISCA (TCP, z. B. PTZOptics)</option>
                    <option value="http">HTTP-Befehle (eigene Adressen)</option>
                  </select>
                </div>
                <div>
                  <label>Port</label>
                  <input type="number" value={camDraft.port} onChange={(e) => setCamDraft({ ...camDraft, port: Number(e.target.value) })} onBlur={() => void saveCam({})} />
                </div>
                <div>
                  <label>Benutzername</label>
                  <input value={camDraft.username} onChange={(e) => setCamDraft({ ...camDraft, username: e.target.value })} onBlur={() => void saveCam({})} />
                </div>
                <div>
                  <label>Passwort {cam.hasPassword && <span className="ok">✓</span>}</label>
                  <input type="password" value={camPw} placeholder={cam.hasPassword ? '••••••' : ''} onChange={(e) => setCamPw(e.target.value)} onBlur={async () => { if (camPw) { await window.api!.setCameraPassword(camPw); setCamPw(''); const st = await window.api!.getSettings(); useStore.setState({ settings: st }) } }} />
                </div>
              </div>
              <label>Die 3 Positionen {camDraft.protocol === 'http' ? '(Name und HTTP-Befehl, {n} = Nummer)' : '(Name und Nummer der in der Kamera gespeicherten Position)'}</label>
              {camDraft.presets.map((p, i) => (
                <div key={i} className="row gap">
                  <span className="cam-num">{i + 1}</span>
                  <input className="grow" value={p.name} onChange={(e) => setCamDraft({ ...camDraft, presets: camDraft.presets.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} onBlur={() => void saveCam({})} />
                  {camDraft.protocol === 'http' ? (
                    <input className="grow" value={p.url} placeholder="/cgi-bin/…" onChange={(e) => setCamDraft({ ...camDraft, presets: camDraft.presets.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} onBlur={() => void saveCam({})} />
                  ) : (
                    <input type="number" min={0} style={{ width: 60 }} value={p.number} title="Nummer der Position in der Kamera" onChange={(e) => setCamDraft({ ...camDraft, presets: camDraft.presets.map((x, j) => (j === i ? { ...x, number: Number(e.target.value) } : x)) })} onBlur={() => void saveCam({})} />
                  )}
                </div>
              ))}
              <label>Foto-Quelle</label>
              <select value={camDraft.imageSource} onChange={(e) => void saveCam({ imageSource: e.target.value as CameraConfig['imageSource'] })}>
                <option value="auto">Automatisch (RTSP-Stream in voller Auflösung, sonst ONVIF)</option>
                <option value="rtsp">RTSP-Stream</option>
                <option value="onvif">ONVIF-Standbild</option>
                <option value="url">Eigene Standbild-Adresse</option>
              </select>
              {(camDraft.imageSource === 'auto' || camDraft.imageSource === 'rtsp') && (
                <>
                  <label>RTSP-Adresse <span className="hint">({'{host}'} = Kamera-Adresse; Chameye: rtsp://{'{host}'}:554/1)</span></label>
                  <input value={camDraft.rtspUrl} onChange={(e) => setCamDraft({ ...camDraft, rtspUrl: e.target.value })} onBlur={() => void saveCam({})} />
                </>
              )}
              {(camDraft.imageSource === 'auto' || camDraft.imageSource === 'onvif') && camDraft.protocol !== 'onvif' && (
                <>
                  <label>ONVIF-Port <span className="hint">(Chameye: 2000)</span></label>
                  <input type="number" value={camDraft.onvifPort} onChange={(e) => setCamDraft({ ...camDraft, onvifPort: Number(e.target.value) })} onBlur={() => void saveCam({})} />
                </>
              )}
              {camDraft.imageSource === 'url' && (
                <>
                  <label>Standbild-Adresse</label>
                  <input value={camDraft.snapshotUrl} placeholder="z. B. /snapshot.jpg" onChange={(e) => setCamDraft({ ...camDraft, snapshotUrl: e.target.value })} onBlur={() => void saveCam({})} />
                </>
              )}
              <label>Live-Bild als MJPEG (optional) <span className="hint">– sonst aus dem RTSP-Stream</span></label>
              <input value={camDraft.liveUrl} placeholder="z. B. /mjpeg/stream" onChange={(e) => setCamDraft({ ...camDraft, liveUrl: e.target.value })} onBlur={() => void saveCam({})} />
              <div className="row gap">
                <button
                  onClick={async () => {
                    setTestMsg({ text: 'Teste …', ok: true })
                    const r = await window.api!.cameraTest()
                    setTestMsg({ text: r.ok ? (r.message ?? 'OK') : (r.error ?? 'Fehler'), ok: r.ok, presets: r.presets })
                  }}
                >
                  Verbindung testen
                </button>
              </div>
              {testMsg && (
                <p className={testMsg.ok ? 'ok' : 'danger-text'}>
                  {testMsg.text}
                  {testMsg.presets && testMsg.presets.length > 0 && <span className="muted"><br />In der Kamera: {testMsg.presets.map((n, i) => `${i + 1} = ${n}`).join(', ')}</span>}
                </p>
              )}
              <label className="inline"><input type="checkbox" checked={camDraft.openOnStart} onChange={(e) => void saveCam({ openOnStart: e.target.checked })} /> Kamera-Fenster beim Start öffnen</label>
              <label className="inline"><input type="checkbox" checked={camDraft.miniLive} onChange={(e) => void saveCam({ miniLive: e.target.checked })} /> Live-Bild im Kamera-Fenster anzeigen</label>
              <label className="inline"><input type="checkbox" checked={cfg.autoSend} onChange={(e) => void save({ autoSend: e.target.checked })} /> Neues Foto sofort an OBS senden</label>
            </>
          ) : (
            <>
          <select value={cfg.camera} onChange={(e) => void save({ camera: e.target.value })}>
            <option value="">– bitte Kamera wählen –</option>
            {cfg.camera && !cams.some((c) => c.label === cfg.camera) && (
              <option value={cfg.camera}>{cfg.camera} (gerade nicht verbunden)</option>
            )}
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
            </>
          )}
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
          <div className="box-title">An OBS – Weg 1: Bilddatei (empfohlen)</div>
          <label className="inline">
            <input type="checkbox" checked={cfg.fileOutput.enabled} onChange={(e) => void save({ fileOutput: { ...cfg.fileOutput, enabled: e.target.checked } }).then(refreshFile)} /> Jedes gesendete Foto als feste Datei speichern
          </label>
          {cfg.fileOutput.enabled && (
            <>
              <div className="url-row">
                <code className="grow">{fileInfo?.path ?? '…'}</code>
                <button className="small" onClick={() => fileInfo && copy(fileInfo.path)}>Kopieren</button>
              </div>
              <div className="row gap wrap">
                <button className="small" onClick={async () => { const r = await window.api!.choosePhotoFileFolder(); if (r) setFileInfo(r) }}>Ordner wählen …</button>
                {fileInfo?.exists && <button className="small" onClick={() => void window.api!.showItem(fileInfo.path)}>Im Finder/Explorer zeigen</button>}
              </div>
              <div className={`small-text ${fileInfo?.error ? 'danger-text' : 'muted'}`}>
                {fileInfo?.error ||
                  (fileInfo?.exists ? `Zuletzt aktualisiert: ${fmt(fileInfo.updatedAt)}` : 'Die Datei entsteht beim ersten gesendeten Foto.')}
              </div>
              <p className="hint">
                In OBS: <b>Quellen → ＋ → Bild</b> → diese Datei wählen. OBS lädt das Bild automatisch neu, sobald ein neues Foto gesendet wird – ohne Browser und ohne Verbindung.
                Für OBS auf einem anderen Rechner: einen freigegebenen Netzwerkordner wählen.
              </p>
            </>
          )}
        </div>

        <div className="card-lite">
          <div className="box-title">An OBS – Weg 2: Browserquelle / NDI</div>
          <div className="url-row">
            <code className="grow">{link}</code>
            <button className="small" onClick={() => copy(link)}>Kopieren</button>
          </div>
          <p className="hint">In OBS als Browserquelle (1920 × 1080). Neue Fotos erscheinen sofort mit Überblendung; „Darstellung“ (oben) gilt hier. Bei OBS auf anderem Rechner: Netzwerk-Adresse verwenden.</p>
          <label className="inline"><input type="checkbox" checked={block.transparent} onChange={(e) => void setBlock({ transparent: e.target.checked })} /> Transparenter Hintergrund</label>
          <label className="inline"><input type="checkbox" checked={block.ndi} onChange={(e) => void setBlock({ ndi: e.target.checked })} /> Als NDI-Quelle „StageDeck – Kamera-Foto“ senden</label>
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
