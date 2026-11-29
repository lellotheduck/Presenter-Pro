import { useEffect, useState } from 'react'
import type { CountdownConfig, LiveFrame, ServerInfo } from '@shared/types'
import type { BlockConfig } from '@shared/obs'
import { useStore } from '../store'
import { OutputView } from '../components/OutputView'
import { StyleEditor } from './ScenesView'
import { formatRemaining, setCountdownState, useCountdownState, useRemaining } from '../lib/countdown'

const PREVIEW: LiveFrame = {
  sceneId: null,
  layers: [{ id: 'cd', name: 'Countdown', type: 'countdown', visible: true, x: 0, y: 0, w: 100, h: 100, opacity: 1, fit: 'contain' }],
  content: { kind: 'blank' },
  contentKey: 'cd',
  blackout: false,
  hideContent: true,
  hideMedia: false,
  transitionMs: 0
}

/** Countdown: starten, stoppen, gestalten, an OBS/NDI ausgeben – alles an einem Ort */
export function CountdownView() {
  const { settings, notify, scenes, setScene, activeSceneId } = useStore()
  const state = useCountdownState()
  const remaining = useRemaining()
  const [cfg, setCfg] = useState<CountdownConfig>(settings!.countdown)
  const [minutes, setMinutes] = useState(settings!.countdown.minutes)
  const [until, setUntil] = useState('')
  const [server, setServer] = useState<ServerInfo | null>(null)

  useEffect(() => {
    void window.api!.getCountdown().then(setCountdownState)
    void window.api!.serverInfo().then(setServer)
    return window.api!.onCountdown(setCountdownState)
  }, [])

  const run = async (action: 'start' | 'stop' | 'until' | 'add', value?: string): Promise<void> => {
    setCountdownState(await window.api!.countdownCommand({ type: 'countdown', action, value }))
  }

  const saveCfg = async (patch: Partial<CountdownConfig>): Promise<void> => {
    const countdown = { ...cfg, ...patch }
    setCfg(countdown)
    const r = await window.api!.saveSettings({ countdown })
    useStore.setState({ settings: r.settings })
    setCountdownState(await window.api!.getCountdown())
  }

  const block = settings!.obsBlocks.countdown
  const setBlock = async (p: Partial<BlockConfig>): Promise<void> => {
    const r = await window.api!.saveSettings({ obsBlocks: { ...settings!.obsBlocks, countdown: { ...block, ...p } } })
    useStore.setState({ settings: r.settings })
    if (r.ndiError) notify(`NDI: ${r.ndiError}`, 'error')
  }

  const host = server ? `http://${settings!.allowNetwork ? (server.addresses[1] ?? '127.0.0.1') : '127.0.0.1'}:${server.port}` : ''
  const link = `${host}/obs/countdown`
  const running = remaining !== null && remaining > 0
  const hasScene = scenes.some((s) => s.id === 'countdown')
  const copy = (t: string): void => {
    void navigator.clipboard.writeText(t)
    notify('Kopiert')
  }

  return (
    <div className="countdown-view">
      <section className="panel cd-main">
        <div className="cd-preview">
          {state && <OutputView frame={PREVIEW} base="" />}
          {!state?.target && <div className="cd-preview-hint">Vorschau erscheint, sobald der Countdown läuft</div>}
        </div>

        <div className="cd-status">
          <span className={`cd-time ${running ? 'running' : ''}`}>{remaining === null ? '–:––' : remaining > 0 ? formatRemaining(remaining) : 'Ende'}</span>
          <span className="muted">
            {running && state?.target ? `bis ${new Date(state.target).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr` : remaining === 0 ? `zeigt „${cfg.endText}“` : 'läuft nicht'}
          </span>
          <span className="spacer" />
          {running && (
            <>
              <button onClick={() => void run('add', '-1')}>− 1 Min</button>
              <button onClick={() => void run('add', '1')}>+ 1 Min</button>
            </>
          )}
          <button className="danger" disabled={!state?.target} onClick={() => void run('stop')}>■ Stopp</button>
        </div>

        <div className="cd-controls">
          <div className="box-title">Schnellstart</div>
          <div className="cd-quick">
            {[1, 2, 3, 5, 10, 15, 20, 30].map((m) => (
              <button key={m} onClick={() => void run('start', String(m))}>{m} Min</button>
            ))}
          </div>
          <div className="row gap wrap">
            <label className="inline">
              Eigene Dauer
              <input type="number" min={0} max={600} value={minutes} style={{ width: 70 }} onChange={(e) => setMinutes(Number(e.target.value))} /> Min
            </label>
            <button className="primary" onClick={() => void run('start', String(minutes))}>▶ Start</button>
            <span className="cd-or">oder</span>
            <label className="inline">
              bis Uhrzeit
              <input type="time" value={until} onChange={(e) => setUntil(e.target.value)} />
            </label>
            <button className="primary" disabled={!until} onClick={() => void run('until', until)}>▶ Start</button>
          </div>
        </div>

        <div className="cd-controls">
          <div className="box-title">Auf dem Beamer</div>
          <p className="hint">Der Countdown läuft unabhängig von den Folien. Auf dem Beamer erscheint er nur, wenn die Szene „Countdown (Beamer)“ live ist (oder eine eigene Szene mit Countdown-Ebene).</p>
          <div className="row gap">
            {hasScene ? (
              <button className={activeSceneId === 'countdown' ? 'active' : ''} onClick={() => setScene('countdown')}>
                {activeSceneId === 'countdown' ? '✓ Countdown ist auf dem Beamer' : 'Auf Beamer zeigen'}
              </button>
            ) : (
              <span className="muted">Szene „Countdown (Beamer)“ wurde gelöscht. Lege unter Szenen eine Szene mit Countdown-Ebene an.</span>
            )}
          </div>
        </div>
      </section>

      <aside className="panel cd-side">
        <div className="card-lite">
          <div className="box-title">OBS & NDI</div>
          <div className="url-row">
            <code className="grow">{link}</code>
            <button className="small" onClick={() => copy(link)}>Kopieren</button>
          </div>
          <p className="hint">In OBS als Browserquelle (1920 × 1080) hinzufügen. Der Link zeigt nur den Countdown – die normale Ausgabe bleibt frei für andere Inhalte.</p>
          <label className="inline"><input type="checkbox" checked={block.transparent} onChange={(e) => void setBlock({ transparent: e.target.checked })} /> Transparenter Hintergrund</label>
          <label className="inline"><input type="checkbox" checked={block.ndi} onChange={(e) => void setBlock({ ndi: e.target.checked })} /> Als NDI-Quelle „Presenter-Pro – Countdown“ senden</label>
        </div>

        <div className="card-lite form">
          <div className="box-title">Texte</div>
          <label>Text darüber</label>
          <input value={cfg.title} onChange={(e) => setCfg({ ...cfg, title: e.target.value })} onBlur={() => void saveCfg({})} />
          <label>Text nach Ablauf</label>
          <input value={cfg.endText} onChange={(e) => setCfg({ ...cfg, endText: e.target.value })} onBlur={() => void saveCfg({})} />
          <div className="grid2">
            <div>
              <label>Standarddauer (Min)</label>
              <input type="number" min={1} value={cfg.minutes} onChange={(e) => setCfg({ ...cfg, minutes: Number(e.target.value) })} onBlur={() => void saveCfg({})} />
            </div>
            <div>
              <label>Größe Text darüber</label>
              <input type="number" min={10} value={cfg.titleSize} onChange={(e) => setCfg({ ...cfg, titleSize: Number(e.target.value) })} onBlur={() => void saveCfg({})} />
            </div>
          </div>
        </div>

        <div className="card-lite form">
          <div className="box-title">Schrift & Farbe</div>
          <StyleEditor style={cfg.style} onChange={(p) => void saveCfg({ style: { ...cfg.style, ...p } })} />
        </div>

        <div className="card-lite">
          <div className="box-title">Fernsteuerung</div>
          <p className="hint">
            Stream Deck: Taste „Countdown“ (startet/stoppt, zeigt die Restzeit). Adressen für Companion &amp; Co.:
          </p>
          {['countdown/start/5', 'countdown/until/10:00', 'countdown/add/1', 'countdown/stop'].map((c) => (
            <code key={c} className="api-line">{host}/api/{c}</code>
          ))}
        </div>
      </aside>
    </div>
  )
}
