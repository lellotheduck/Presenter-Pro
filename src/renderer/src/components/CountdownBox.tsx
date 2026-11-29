import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { formatRemaining, setCountdownState, useCountdownState, useRemaining } from '../lib/countdown'

/** Countdown-Steuerung – läuft unabhängig von der Folie auf eigenem OBS-Link */
export function CountdownBox() {
  const { notify, scenes, setScene, settings } = useStore()
  const state = useCountdownState()
  const remaining = useRemaining()
  const [minutes, setMinutes] = useState(settings?.countdown.minutes ?? 5)
  const [until, setUntil] = useState('')
  const [port, setPort] = useState(5055)

  useEffect(() => {
    void window.api!.getCountdown().then(setCountdownState)
    void window.api!.serverInfo().then((i) => setPort(i.port))
    return window.api!.onCountdown(setCountdownState)
  }, [])

  const run = async (cmd: Parameters<NonNullable<typeof window.api>['countdownCommand']>[0]): Promise<void> => {
    setCountdownState(await window.api!.countdownCommand(cmd))
  }
  const running = remaining !== null && remaining > 0
  const url = `http://127.0.0.1:${port}/countdown`

  return (
    <div className="countdown-box">
      <div className="row gap">
        <div className="box-title" style={{ margin: 0 }}>Countdown</div>
        <span className="spacer" />
        <span className={`countdown-time ${running ? 'running' : ''}`}>
          {remaining === null ? '–' : remaining > 0 ? formatRemaining(remaining) : 'Ende'}
        </span>
      </div>
      <div className="row">
        <input type="number" min={0} max={600} value={minutes} style={{ width: 64 }} onChange={(e) => setMinutes(Number(e.target.value))} />
        <span className="muted">Min</span>
        <button className="small" onClick={() => void run({ type: 'countdown', action: 'start', value: String(minutes) })}>Start</button>
        <span className="muted" style={{ marginLeft: 6 }}>bis</span>
        <input type="time" value={until} onChange={(e) => setUntil(e.target.value)} style={{ width: 92 }} />
        <button className="small" disabled={!until} onClick={() => void run({ type: 'countdown', action: 'until', value: until })}>Start</button>
        <span className="spacer" />
        <button className="small" disabled={!state?.target} onClick={() => void run({ type: 'countdown', action: 'stop' })}>Stopp</button>
      </div>
      <div className="row">
        <button
          className="small"
          title={url}
          onClick={() => {
            void navigator.clipboard.writeText(url)
            notify('OBS-Link für den Countdown kopiert')
          }}
        >
          OBS-Link kopieren
        </button>
        {scenes.some((s) => s.id === 'countdown') && (
          <button className="small" onClick={() => setScene('countdown')} title="Szene „Countdown (Beamer)“ live schalten">
            Auf Beamer zeigen
          </button>
        )}
      </div>
    </div>
  )
}
