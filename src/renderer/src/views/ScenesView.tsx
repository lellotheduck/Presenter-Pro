import { useEffect, useMemo, useRef, useState } from 'react'
import type { LayerType, Scene, SceneLayer, TextStyle } from '@shared/types'
import { contentLayer, DEFAULT_TEXT_STYLE, newId } from '@shared/defaults'
import { IMAGE_EXT, VIDEO_EXTS, fileName } from '@shared/slides'
import { useStore } from '../store'
import { OutputView } from '../components/OutputView'
import { localFrame, useMediaVersion } from '../components/SlideThumb'
import { getBase } from '../lib/media'
import { PromptModal } from '../components/Modal'

const LAYER_TYPES: { type: LayerType; label: string }[] = [
  { type: 'content', label: 'Inhalt (Folie / Text)' },
  { type: 'caption', label: 'Quellenangabe (Bibelstelle)' },
  { type: 'countdown', label: 'Countdown' },
  { type: 'photo', label: 'Kamera-Foto (zuletzt gesendet)' },
  { type: 'image', label: 'Bild' },
  { type: 'video', label: 'Video' },
  { type: 'color', label: 'Farbfläche' },
  { type: 'text', label: 'Fester Text' },
  { type: 'web', label: 'Webseite' },
  { type: 'camera', label: 'Kamera' }
]

const PRESETS: { label: string; v: Pick<SceneLayer, 'x' | 'y' | 'w' | 'h'> }[] = [
  { label: 'Vollbild', v: { x: 0, y: 0, w: 100, h: 100 } },
  { label: 'Unteres Drittel', v: { x: 5, y: 70, w: 90, h: 26 } },
  { label: 'Oben', v: { x: 5, y: 4, w: 90, h: 26 } },
  { label: 'Links', v: { x: 0, y: 0, w: 50, h: 100 } },
  { label: 'Rechts', v: { x: 50, y: 0, w: 50, h: 100 } },
  { label: 'Ecke rechts unten', v: { x: 70, y: 70, w: 27, h: 27 } }
]

export function ScenesView() {
  const { scenes, saveScene, deleteScene, activeSceneId, setScene, notify } = useStore()
  const [sel, setSel] = useState<string | null>(scenes[0]?.id ?? null)
  const [draft, setDraft] = useState<Scene | null>(null)
  const [layerId, setLayerId] = useState<string | null>(null)
  const [prompt, setPrompt] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    const s = scenes.find((x) => x.id === sel)
    if (s && s.id !== draft?.id) {
      setDraft(s)
      setLayerId(s.layers[s.layers.length - 1]?.id ?? null)
    }
  }, [sel, scenes, draft?.id])

  const update = (fn: (s: Scene) => Scene): void => {
    if (!draft) return
    const next = fn(draft)
    setDraft(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void saveScene(next), 350)
  }
  const updateLayer = (id: string, patch: Partial<SceneLayer>): void =>
    update((s) => ({ ...s, layers: s.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) }))

  const addLayer = async (type: LayerType): Promise<void> => {
    if (!draft) return
    if ((type === 'content' || type === 'caption') && draft.layers.some((l) => l.type === type)) return notify('Diese Ebene gibt es in der Szene bereits.', 'error')
    let path: string | undefined
    if (type === 'image' || type === 'video') {
      const files = await window.api!.openFiles({ title: type === 'image' ? 'Bild' : 'Video', extensions: type === 'image' ? IMAGE_EXT : VIDEO_EXTS, multi: false })
      if (!files[0]) return
      path = files[0]
    }
    if (type === 'camera') await window.api!.askCamera()
    const base: SceneLayer =
      type === 'content'
        ? contentLayer()
        : {
            id: newId('l'),
            name: path ? fileName(path) : LAYER_TYPES.find((t) => t.type === type)!.label,
            type,
            visible: true,
            x: 0,
            y: 0,
            w: 100,
            h: 100,
            opacity: 1,
            fit: type === 'color' ? 'fill' : type === 'caption' || type === 'countdown' || type === 'photo' ? 'contain' : 'cover',
            path,
            loop: true,
            muted: true,
            color: '#1d3557',
            text: 'Text',
            url: 'https://',
            style: type === 'text' ? { ...DEFAULT_TEXT_STYLE, fontSize: 48 } : type === 'caption' ? { ...DEFAULT_TEXT_STYLE, fontSize: 40, fontWeight: 400, align: 'right', italic: true } : undefined,
            ...(type === 'caption' ? { y: 80, h: 14 } : {})
          }
    // Neue Ebenen unter die Inhaltsebene legen (außer Text/Kamera)
    update((s) => {
      const layers = [...s.layers]
      const ci = layers.findIndex((l) => l.type === 'content')
      if (ci >= 0 && (type === 'image' || type === 'video' || type === 'color')) layers.splice(ci, 0, base)
      else layers.push(base)
      return { ...s, layers }
    })
    setLayerId(base.id)
  }

  const move = (id: string, dir: -1 | 1): void =>
    update((s) => {
      const layers = [...s.layers]
      const i = layers.findIndex((l) => l.id === id)
      const j = i + dir
      if (j < 0 || j >= layers.length) return s
      ;[layers[i], layers[j]] = [layers[j], layers[i]]
      return { ...s, layers }
    })

  const createScene = async (name: string, copy?: Scene): Promise<void> => {
    const sc: Scene = copy
      ? { ...structuredClone(copy), id: newId('s'), name }
      : { id: newId('s'), name, updatedAt: '', layers: [{ id: newId('l'), name: 'Hintergrund', type: 'color', visible: true, x: 0, y: 0, w: 100, h: 100, opacity: 1, fit: 'fill', color: '#000000' }, contentLayer()] }
    await saveScene(sc)
    setSel(sc.id)
    setDraft(null)
  }

  const paths = draft?.layers.map((l) => l.path) ?? []
  const v = useMediaVersion(paths)
  const frame = useMemo(
    () => (draft ? localFrame({ kind: 'text', text: 'Beispieltext für die Vorschau\nZweite Zeile', caption: 'Johannes 3,16' }, draft.layers, 'preview') : null),
    [draft, v]
  )
  const layer = draft?.layers.find((l) => l.id === layerId)

  return (
    <div className="scenes-view">
      <aside className="panel scene-list">
        <div className="panel-head">
          <strong>Szenen</strong>
          <button className="icon" title="Neue Szene" onClick={() => setPrompt(true)}>＋</button>
        </div>
        <div className="list">
          {scenes.map((s) => (
            <button key={s.id} className={`list-row ${sel === s.id ? 'selected' : ''}`} onClick={() => { setSel(s.id); setDraft(null) }}>
              <strong>{s.name}</strong>
              {activeSceneId === s.id && <span className="badge live">LIVE</span>}
            </button>
          ))}
        </div>
        <p className="hint">
          Szenen funktionieren wie in OBS: Ebenen übereinander (Bilder, Videos, Kamera, Webseiten, Text). Die Ebene „Inhalt“ zeigt die aktuelle Folie (Text, Bibelstelle, Bild oder Video).
        </p>
      </aside>

      {draft && frame ? (
        <>
          <section className="panel scene-editor">
            <div className="row gap">
              <input className="title-input" value={draft.name} onChange={(e) => update((s) => ({ ...s, name: e.target.value }))} />
              <button className={activeSceneId === draft.id ? 'active' : 'primary'} onClick={() => setScene(draft.id)}>
                {activeSceneId === draft.id ? 'Ist live' : 'Live schalten'}
              </button>
              <button className="small" onClick={() => void createScene(`${draft.name} (Kopie)`, draft)}>Duplizieren</button>
              <button
                className="small danger-text"
                onClick={() => {
                  if (confirm(`Szene „${draft.name}“ löschen?`)) {
                    void deleteScene(draft.id)
                    setSel(scenes.find((s) => s.id !== draft.id)?.id ?? null)
                    setDraft(null)
                  }
                }}
              >
                Löschen
              </button>
            </div>
            <div className="scene-preview">
              <OutputView frame={frame} base={getBase()} preview />
              {layer && (
                <div
                  className="layer-outline"
                  style={{ left: `${layer.x}%`, top: `${layer.y}%`, width: `${layer.w}%`, height: `${layer.h}%` }}
                />
              )}
            </div>
            <div className="layers">
              <div className="row gap">
                <strong>Ebenen</strong>
                <span className="hint">(oben = vorne)</span>
                <span className="spacer" />
                <select value="" onChange={(e) => e.target.value && void addLayer(e.target.value as LayerType)}>
                  <option value="">＋ Ebene hinzufügen …</option>
                  {LAYER_TYPES.map((t) => (
                    <option key={t.type} value={t.type}>{t.label}</option>
                  ))}
                </select>
              </div>
              {[...draft.layers].reverse().map((l) => (
                <div key={l.id} className={`layer-row ${l.id === layerId ? 'selected' : ''}`} onClick={() => setLayerId(l.id)}>
                  <input type="checkbox" checked={l.visible} title="Sichtbar" onClick={(e) => e.stopPropagation()} onChange={(e) => updateLayer(l.id, { visible: e.target.checked })} />
                  <span className="layer-type">{LAYER_TYPES.find((t) => t.type === l.type)?.label}</span>
                  <span className="layer-name">{l.name}</span>
                  <button className="icon tiny" title="Nach vorne" onClick={(e) => { e.stopPropagation(); move(l.id, 1) }}>▲</button>
                  <button className="icon tiny" title="Nach hinten" onClick={(e) => { e.stopPropagation(); move(l.id, -1) }}>▼</button>
                  <button className="icon tiny" title="Löschen" onClick={(e) => { e.stopPropagation(); update((s) => ({ ...s, layers: s.layers.filter((x) => x.id !== l.id) })) }}>✕</button>
                </div>
              ))}
            </div>
          </section>
          <aside className="panel layer-props">
            {layer ? <LayerProps layer={layer} onChange={(p) => updateLayer(layer.id, p)} /> : <p className="empty">Ebene auswählen</p>}
          </aside>
        </>
      ) : (
        <section className="panel scene-editor"><p className="empty center">Szene auswählen oder neu anlegen.</p></section>
      )}
      {prompt && <PromptModal title="Neue Szene" label="Name" initial="Neue Szene" confirm="Anlegen" onSubmit={(n) => void createScene(n)} onClose={() => setPrompt(false)} />}
    </div>
  )
}

function Num({ label, value, onChange, min = 0, max = 100, step = 1 }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  return (
    <label className="num">
      <span>{label}</span>
      <input type="number" value={Math.round(value * 100) / 100} min={min} max={max} step={step} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}

function LayerProps({ layer, onChange }: { layer: SceneLayer; onChange: (p: Partial<SceneLayer>) => void }) {
  const [cams, setCams] = useState<MediaDeviceInfo[]>([])
  useEffect(() => {
    if (layer.type === 'camera') void navigator.mediaDevices?.enumerateDevices().then((d) => setCams(d.filter((x) => x.kind === 'videoinput')))
  }, [layer.type])

  const style = layer.style ?? DEFAULT_TEXT_STYLE
  const setStyle = (p: Partial<TextStyle>): void => onChange({ style: { ...style, ...p } })

  return (
    <div className="form">
      <label>Name</label>
      <input value={layer.name} onChange={(e) => onChange({ name: e.target.value })} />

      <label>Position & Größe (in %)</label>
      <div className="grid4">
        <Num label="X" value={layer.x} onChange={(x) => onChange({ x })} min={-100} />
        <Num label="Y" value={layer.y} onChange={(y) => onChange({ y })} min={-100} />
        <Num label="Breite" value={layer.w} onChange={(w) => onChange({ w })} max={300} />
        <Num label="Höhe" value={layer.h} onChange={(h) => onChange({ h })} max={300} />
      </div>
      <div className="chips">
        {PRESETS.map((p) => (
          <button key={p.label} className="chip" onClick={() => onChange(p.v)}>{p.label}</button>
        ))}
      </div>
      <label>Deckkraft: {Math.round(layer.opacity * 100)} %</label>
      <input type="range" min={0} max={1} step={0.01} value={layer.opacity} onChange={(e) => onChange({ opacity: Number(e.target.value) })} />

      {(layer.type === 'image' || layer.type === 'video' || layer.type === 'camera' || layer.type === 'content') && (
        <>
          <label>Einpassen {layer.type === 'content' && '(Bilder/PPTX)'}</label>
          <select value={layer.fit} onChange={(e) => onChange({ fit: e.target.value as SceneLayer['fit'] })}>
            <option value="contain">Ganz zeigen</option>
            <option value="cover">Ausfüllen (beschneiden)</option>
            <option value="fill">Strecken</option>
          </select>
        </>
      )}

      {(layer.type === 'image' || layer.type === 'video') && (
        <>
          <label>Datei</label>
          <div className="row gap">
            <span className="path-line grow" title={layer.path}>{layer.path ? fileName(layer.path) : '–'}</span>
            <button
              className="small"
              onClick={async () => {
                const f = await window.api!.openFiles({ title: 'Datei', extensions: layer.type === 'image' ? IMAGE_EXT : VIDEO_EXTS, multi: false })
                if (f[0]) onChange({ path: f[0], name: fileName(f[0]) })
              }}
            >
              Wählen …
            </button>
          </div>
        </>
      )}
      {layer.type === 'video' && (
        <div className="row gap">
          <label className="inline"><input type="checkbox" checked={layer.loop ?? true} onChange={(e) => onChange({ loop: e.target.checked })} /> Schleife</label>
          <label className="inline"><input type="checkbox" checked={layer.muted ?? true} onChange={(e) => onChange({ muted: e.target.checked })} /> Stumm</label>
        </div>
      )}
      {layer.type === 'color' && (
        <>
          <label>Farbe</label>
          <input type="color" value={layer.color ?? '#000000'} onChange={(e) => onChange({ color: e.target.value })} />
        </>
      )}
      {layer.type === 'web' && (
        <>
          <label>Adresse</label>
          <input value={layer.url ?? ''} onChange={(e) => onChange({ url: e.target.value })} placeholder="https://…" />
        </>
      )}
      {layer.type === 'camera' && (
        <>
          <label>Kamera</label>
          <select value={layer.deviceId ?? ''} onChange={(e) => onChange({ deviceId: e.target.value || undefined })}>
            <option value="">– bitte Kamera wählen –</option>
            {cams.map((c) => (
              <option key={c.deviceId} value={c.deviceId}>{c.label || 'Kamera'}</option>
            ))}
          </select>
          <p className="hint">Kameras werden in den Ausgabefenstern angezeigt. In OBS bindest du Kameras besser direkt in OBS ein.</p>
        </>
      )}
      {layer.type === 'text' && (
        <>
          <label>Text</label>
          <textarea rows={3} value={layer.text ?? ''} onChange={(e) => onChange({ text: e.target.value })} />
        </>
      )}
      {layer.type === 'caption' && <p className="hint">Zeigt die Quellenangabe der aktuellen Folie, z. B. „Johannes 3,16“ bei Bibelstellen.</p>}
      {layer.type === 'photo' && <p className="hint">Zeigt das zuletzt gesendete Kamera-Foto. Aufnehmen und Darstellung: Bereich „Kamera-Foto“.</p>}
      {layer.type === 'countdown' && <p className="hint">Zeigt den laufenden Countdown. Texte und Schrift stellst du unter Einstellungen → Countdown ein.</p>}
      {(layer.type === 'content' || layer.type === 'text' || layer.type === 'caption') && <StyleEditor style={style} onChange={setStyle} />}
    </div>
  )
}

export function StyleEditor({ style, onChange }: { style: TextStyle; onChange: (p: Partial<TextStyle>) => void }) {
  return (
    <>
      <h4>Textstil</h4>
      <label>Schriftart</label>
      <select value={style.fontFamily} onChange={(e) => onChange({ fontFamily: e.target.value })}>
        {[
          'Helvetica Neue, Helvetica, Arial, sans-serif',
          'SF Pro Display, -apple-system, sans-serif',
          'Avenir Next, Avenir, sans-serif',
          'Futura, sans-serif',
          'Gill Sans, sans-serif',
          'Georgia, serif',
          'Palatino, serif',
          'Times New Roman, serif',
          'Montserrat, sans-serif',
          'Open Sans, sans-serif'
        ].map((f) => (
          <option key={f} value={f}>{f.split(',')[0]}</option>
        ))}
      </select>
      <div className="grid4">
        <Num label="Größe" value={style.fontSize} onChange={(fontSize) => onChange({ fontSize })} min={8} max={300} />
        <Num label="Stärke" value={style.fontWeight} onChange={(fontWeight) => onChange({ fontWeight })} min={100} max={900} step={100} />
        <Num label="Zeilenh." value={style.lineHeight} onChange={(lineHeight) => onChange({ lineHeight })} min={0.8} max={3} step={0.05} />
        <Num label="Rand" value={style.padding} onChange={(padding) => onChange({ padding })} max={400} />
      </div>
      <div className="grid4">
        <label className="num"><span>Farbe</span><input type="color" value={style.color} onChange={(e) => onChange({ color: e.target.value })} /></label>
        <Num label="Kontur" value={style.outline} onChange={(outline) => onChange({ outline })} max={20} />
        <label className="num"><span>Horizontal</span>
          <select value={style.align} onChange={(e) => onChange({ align: e.target.value as TextStyle['align'] })}>
            <option value="left">Links</option><option value="center">Mitte</option><option value="right">Rechts</option>
          </select>
        </label>
        <label className="num"><span>Vertikal</span>
          <select value={style.valign} onChange={(e) => onChange({ valign: e.target.value as TextStyle['valign'] })}>
            <option value="top">Oben</option><option value="middle">Mitte</option><option value="bottom">Unten</option>
          </select>
        </label>
      </div>
      <div className="row gap">
        <label className="inline"><input type="checkbox" checked={style.shadow} onChange={(e) => onChange({ shadow: e.target.checked })} /> Schatten</label>
        <label className="inline"><input type="checkbox" checked={style.uppercase} onChange={(e) => onChange({ uppercase: e.target.checked })} /> GROSSBUCHSTABEN</label>
        <label className="inline"><input type="checkbox" checked={!!style.italic} onChange={(e) => onChange({ italic: e.target.checked })} /> <i>Kursiv</i></label>
      </div>
      <label className="inline">
        <input type="checkbox" checked={!!style.boxColor} onChange={(e) => onChange({ boxColor: e.target.checked ? 'rgba(0,0,0,0.6)' : '' })} /> Hintergrundbox
      </label>
      {style.boxColor && (
        <input value={style.boxColor} onChange={(e) => onChange({ boxColor: e.target.value })} placeholder="rgba(0,0,0,0.6)" />
      )}
    </>
  )
}
