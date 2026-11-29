import { useEffect, useState } from 'react'
import type { DisplayInfo } from '@shared/types'
import { useStore } from '../store'
import { Modal } from './Modal'

export function PresentDialog({ onClose }: { onClose: () => void }) {
  const { settings, presenting, notify } = useStore()
  const [displays, setDisplays] = useState<DisplayInfo[]>([])
  const [output, setOutput] = useState<number | null>(settings?.presentation.outputDisplayId ?? null)
  const [stage, setStage] = useState<number | null>(settings?.presentation.stageDisplayId ?? null)
  const [port, setPort] = useState(0)

  useEffect(() => {
    const api = window.api!
    const apply = (d: DisplayInfo[]): void => {
      setDisplays(d)
      setOutput((o) => (o != null && d.some((x) => x.id === o) ? o : (d.find((x) => !x.primary) ?? d[0])?.id ?? null))
      setStage((s) => (s != null && d.some((x) => x.id === s) ? s : null))
    }
    void api.listDisplays().then(apply)
    void api.serverInfo().then((i) => setPort(i.port))
    return api.onDisplaysChanged(apply)
  }, [])

  const start = async (): Promise<void> => {
    const useStage = settings?.stage.enabled && settings.stage.mode === 'window' ? stage : null
    const r = await window.api!.startPresentation({ outputDisplayId: output, stageDisplayId: useStage })
    if (!r.ok) notify(r.message, 'error')
    else {
      useStore.setState((s) => ({ settings: s.settings && { ...s.settings, presentation: { outputDisplayId: output, stageDisplayId: useStage } } }))
      onClose()
    }
  }

  const name = (d: DisplayInfo, i: number): string =>
    `${d.label || `Bildschirm ${i + 1}`} – ${d.width}×${d.height}${d.primary ? ' (Hauptbildschirm)' : ''}`

  return (
    <Modal title="Präsentation" onClose={onClose} width={560}>
      <div className="form">
        <label>Ausgabe (Beamer / Leinwand)</label>
        <div className="display-grid">
          {displays.map((d, i) => (
            <button key={d.id} className={`display-card ${output === d.id ? 'selected' : ''}`} onClick={() => setOutput(d.id)}>
              <div className="display-shape" style={{ aspectRatio: `${d.width} / ${d.height}` }}>{i + 1}</div>
              <span>{name(d, i)}</span>
            </button>
          ))}
        </div>
        {displays.length === 1 && (
          <p className="hint">Nur ein Bildschirm erkannt. Die Ausgabe überdeckt dann das Steuerfenster – zum Testen gut, mit <kbd>Esc</kbd> im Ausgabefenster bzw. „Beenden“ zurück.</p>
        )}

        {settings?.stage.enabled && settings.stage.mode === 'window' && (
          <>
            <label>Bühnenansicht (Bühnenmonitor)</label>
            <select value={stage ?? ''} onChange={(e) => setStage(e.target.value ? Number(e.target.value) : null)}>
              <option value="">– keine –</option>
              {displays.map((d, i) => (
                <option key={d.id} value={d.id} disabled={d.id === output}>
                  {name(d, i)}
                </option>
              ))}
            </select>
          </>
        )}
        {settings?.stage.enabled && settings.stage.mode === 'web' && (
          <p className="hint">
            Die Bühnenansicht läuft als Webseite. Öffne auf dem Bühnenmonitor, Tablet oder Smart-TV: <code>http://…:{port}/stage</code> (Adresse siehe Einstellungen → Bühnenansicht).
          </p>
        )}
        {!settings?.stage.enabled && <p className="hint">Eine Bühnenansicht für Bühnenmonitore kannst du unter Einstellungen → Bühnenansicht einschalten.</p>}
      </div>
      <div className="modal-actions">
        {presenting.output && (
          <button className="danger" onClick={() => void window.api!.stopPresentation().then(onClose)}>
            Präsentation beenden
          </button>
        )}
        <span className="spacer" />
        <button onClick={onClose}>Abbrechen</button>
        <button className="primary" onClick={() => void start()} disabled={output == null}>
          {presenting.output ? 'Neu starten' : 'Präsentation starten'}
        </button>
      </div>
    </Modal>
  )
}
