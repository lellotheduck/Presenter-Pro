import { useEffect, useState } from 'react'
import { useStore, type View } from './store'
import { ShowView } from './views/ShowView'
import { SongsView } from './views/SongsView'
import { SheetsView } from './views/SheetsView'
import { ScenesView } from './views/ScenesView'
import { SettingsView } from './views/SettingsView'
import { PresentDialog } from './components/PresentDialog'

const TABS: { id: View; label: string; icon: string }[] = [
  { id: 'show', label: 'Ablauf', icon: '▶︎' },
  { id: 'songs', label: 'Lieder', icon: '♪' },
  { id: 'sheets', label: 'Noten', icon: '𝄞' },
  { id: 'scenes', label: 'Szenen', icon: '▦' },
  { id: 'settings', label: 'Einstellungen', icon: '⚙︎' }
]

export function App() {
  const { view, setView, settings, init, presenting, toast, blackout, hideContent, command } = useStore()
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
      if (useStore.getState().view !== 'show') return
      const map: Record<string, Parameters<typeof command>[0]> = {
        ArrowRight: 'next', ArrowDown: 'next', PageDown: 'next', ' ': 'next',
        ArrowLeft: 'prev', ArrowUp: 'prev', PageUp: 'prev',
        b: 'black', '.': 'black', c: 'clear', Escape: 'clearAll', m: 'hideMedia'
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
          {TABS.map((t) => (
            <button key={t.id} className={view === t.id ? 'active' : ''} onClick={() => setView(t.id)}>
              <span className="tab-icon">{t.icon}</span> {t.label}
            </button>
          ))}
        </nav>
        <div className="topbar-right">
          {blackout && <span className="badge danger">SCHWARZ</span>}
          {hideContent && <span className="badge warn">TEXT AUS</span>}
          <button className={`present-btn ${presenting.output ? 'on' : ''}`} onClick={() => setPresentOpen(true)}>
            {presenting.output ? '● Präsentation läuft' : '▶ Präsentieren'}
          </button>
        </div>
      </header>
      <main className="content">
        {view === 'show' && <ShowView />}
        {view === 'songs' && <SongsView />}
        {view === 'sheets' && <SheetsView />}
        {view === 'scenes' && <ScenesView />}
        {view === 'settings' && <SettingsView />}
      </main>
      {presentOpen && <PresentDialog onClose={() => setPresentOpen(false)} />}
      {toast && <div className={`toast ${toast.kind}`}>{toast.text}</div>}
    </div>
  )
}
