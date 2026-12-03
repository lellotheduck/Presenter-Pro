import { useEffect, useState } from 'react'
import { useStore, type View } from './store'
import { ShowView } from './views/ShowView'
import { SongsView } from './views/SongsView'
import { SheetsView } from './views/SheetsView'
import { ScenesView } from './views/ScenesView'
import { SettingsView } from './views/SettingsView'
import { PresentDialog } from './components/PresentDialog'
import { CountdownView } from './views/CountdownView'
import { ObsView } from './views/ObsView'
import { SetlistView } from './views/SetlistView'
import { PhotoView } from './views/PhotoView'
import { formatRemaining, setCountdownState, useRemaining } from './lib/countdown'

/** Bereiche zum Pflegen – stehen mit etwas Abstand hinter „Ablauf & Live“ */
const EDIT_TABS: { id: View; label: string; icon: string }[] = [
  { id: 'songs', label: 'Lieder', icon: '♪' },
  { id: 'sheets', label: 'Noten', icon: '𝄞' },
  { id: 'scenes', label: 'Szenen', icon: '▦' },
  { id: 'countdown', label: 'Countdown', icon: '⏱' },
  { id: 'photo', label: 'Kamera-Foto', icon: '📷' }
]

export function App() {
  const { view, setView, settings, init, presenting, toast, blackout, hideContent, command, photoCountdown } = useStore()
  const [presentOpen, setPresentOpen] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!window.api) {
      setError('Diese Seite muss in der Presenter-Pro-App geöffnet werden.')
      return
    }
    init().catch((e: Error) => setError(e.message))
  }, [init])

  // Tastatursteuerung im Steuerfenster (nicht beim Tippen)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable="true"]') || e.metaKey || e.ctrlKey || e.altKey) return
      const v = useStore.getState().view
      if (v === 'setlists') {
        const lm: Record<string, Parameters<typeof command>[0]> = {
          ArrowRight: 'listNext', ' ': 'listNext', PageDown: 'listNext', ArrowLeft: 'listPrev', PageUp: 'listPrev',
          ArrowDown: 'listNextSong', ArrowUp: 'listPrevSong', c: 'listClear', Escape: 'listClear'
        }
        if (lm[e.key]) {
          e.preventDefault()
          command(lm[e.key])
        }
        return
      }
      if (v !== 'show') return
      const map: Record<string, Parameters<typeof command>[0]> = {
        ArrowRight: 'next', ArrowDown: 'next', PageDown: 'next', ' ': 'next',
        ArrowLeft: 'prev', ArrowUp: 'prev', PageUp: 'prev',
        b: 'black', '.': 'black', c: 'clear', Escape: 'clearAll', m: 'hideMedia'
      }
      const st = useStore.getState()
      if (/^[1-9]$/.test(e.key) && st.settings?.mode !== 'obs') {
        const sc = st.scenes[Number(e.key) - 1]
        if (sc) {
          e.preventDefault()
          st.setScene(sc.id)
        }
        return
      }
      const cmd = map[e.key]
      if (cmd) {
        e.preventDefault()
        command(cmd)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [command])

  if (error) return <div className="fatal">{error}</div>
  if (!settings) return <div className="fatal">Lade …</div>

  return (
    <div className={`app platform-${window.api?.platform}`}>
      <header className="topbar">
        <div className="brand">Presenter-Pro</div>
        <nav className="tabs">
          <button className={`tab-live ${view === 'show' ? 'active' : ''}`} onClick={() => setView('show')} title="Ablauf zusammenstellen und live präsentieren">
            <span className="tab-icon">▶︎</span> Ablauf & Live
          </button>
          {settings.mode === 'obs' && <span className="mode-pill" title="Betriebsart: über OBS (Einstellungen)">OBS</span>}
          <button className={`tab-live ${view === 'setlists' ? 'active' : ''}`} onClick={() => setView('setlists')} title="Liederlisten zusammenstellen und abspielen (eigene Ausgabe)">
            <span className="tab-icon">♫</span> Liederlisten
          </button>
          <span className="tab-sep" />
          {EDIT_TABS.map((t) =>
            t.id === 'scenes' && settings.mode === 'obs' ? { id: 'obs' as View, label: 'OBS-Ausgaben', icon: '🎬' } : t
          ).map((t) => (
            <button key={t.id} className={view === t.id ? 'active' : ''} onClick={() => setView(t.id)}>
              <span className="tab-icon">{t.icon}</span> {t.label}
            </button>
          ))}
        </nav>
        <div className="topbar-right">
          <CountdownBadge onClick={() => setView('countdown')} />
          <button className="tab-settings" onClick={() => void window.api?.cameraMini(true)} title="Kleines Kamera-Fenster öffnen (3 Positionen, Foto → OBS, Live-Kontrolle)">
            🗗 Kamera
          </button>
          <button className={`tab-settings ${view === 'settings' ? 'active' : ''}`} onClick={() => setView('settings')} title="Einstellungen">
            ⚙︎ Einstellungen
          </button>
          {blackout && <span className="badge danger">SCHWARZ</span>}
          {hideContent && <span className="badge warn">TEXT AUS</span>}
          <button className={`present-btn ${presenting.output ? 'on' : ''}`} onClick={() => setPresentOpen(true)}>
            {presenting.output ? '● Präsentation läuft' : settings.mode === 'obs' ? '▶ Beamer-Fenster' : '▶ Präsentieren'}
          </button>
        </div>
      </header>
      <main className="content">
        {view === 'show' && <ShowView />}
        {view === 'songs' && <SongsView />}
        {view === 'sheets' && <SheetsView />}
        {view === 'scenes' && <ScenesView />}
        {view === 'countdown' && <CountdownView />}
        {view === 'obs' && <ObsView />}
        {view === 'setlists' && <SetlistView />}
        {view === 'photo' && <PhotoView />}
        {view === 'settings' && <SettingsView />}
      </main>
      {presentOpen && <PresentDialog onClose={() => setPresentOpen(false)} />}
      {toast && <div className={`toast ${toast.kind}`}>{toast.text}</div>}
      {photoCountdown > 0 && <div className="photo-countdown">📸 {photoCountdown}</div>}
    </div>
  )
}

/** Kleine Anzeige oben, solange ein Countdown läuft */
function CountdownBadge({ onClick }: { onClick: () => void }) {
  const remaining = useRemaining()
  useEffect(() => {
    if (!window.api) return
    void window.api.getCountdown().then(setCountdownState)
    return window.api.onCountdown(setCountdownState)
  }, [])
  if (remaining === null || remaining <= 0) return null
  return (
    <button className="badge-btn" onClick={onClick} title="Countdown läuft">
      ⏱ {formatRemaining(remaining)}
    </button>
  )
}
