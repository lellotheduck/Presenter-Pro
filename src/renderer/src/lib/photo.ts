// Zustand des gesendeten Kamera-Fotos (für Ausgabe-Seiten und Steuerfenster)
import { useSyncExternalStore } from 'react'
import type { PhotoState } from '@shared/types'

let state: PhotoState | null = null
const listeners = new Set<() => void>()

export function setPhotoState(s: PhotoState): void {
  state = s
  listeners.forEach((l) => l())
}

export function usePhotoState(): PhotoState | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state
  )
}
