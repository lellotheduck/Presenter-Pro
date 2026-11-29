// Countdown-Zustand für Ausgabe, OBS-Seite und Steuerfenster
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { CountdownState } from '@shared/types'

let state: CountdownState | null = null
let offset = 0 // Uhr-Unterschied zum Presenter-Pro-Rechner (falls OBS auf anderem Rechner)
const listeners = new Set<() => void>()

export function setCountdownState(s: CountdownState): void {
  state = s
  offset = s.serverNow - Date.now()
  listeners.forEach((l) => l())
}

export function useCountdownState(): CountdownState | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state
  )
}

/** Verbleibende Sekunden, aktualisiert sich selbst */
export function useRemaining(): number | null {
  const s = useCountdownState()
  const [, tick] = useState(0)
  useEffect(() => {
    if (!s?.target) return
    const t = setInterval(() => tick((x) => x + 1), 200)
    return () => clearInterval(t)
  }, [s?.target])
  if (!s?.target) return null
  return Math.max(0, Math.ceil((s.target - (Date.now() + offset)) / 1000))
}

export function formatRemaining(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  const mm = h ? String(m).padStart(2, '0') : String(m)
  return `${h ? h + ':' : ''}${mm}:${String(s).padStart(2, '0')}`
}
