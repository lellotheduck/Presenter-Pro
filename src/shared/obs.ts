// Einzelne Ausgaben („Bausteine“) für OBS / NDI: jeder Baustein zeigt nur seine Art von Inhalt.
import type { EventItemType } from './types.ts'

export type BlockId = 'alles' | 'lied' | 'liederliste' | 'bibel' | 'noten' | 'folien' | 'text' | 'countdown' | 'foto'

export interface BlockDef { id: BlockId; label: string; types: EventItemType[] | null; hint: string }

export const BLOCKS: BlockDef[] = [
  { id: 'alles', label: 'Gesamte Ausgabe', types: null, hint: 'Alles, was auf dem Beamer läuft' },
  { id: 'lied', label: 'Liedtext', types: ['song'], hint: 'Nur Liedtexte aus dem Ablauf' },
  { id: 'liederliste', label: 'Liederliste', types: null, hint: 'Eigene Liederliste – läuft unabhängig vom Ablauf' },
  { id: 'bibel', label: 'Bibelstelle', types: ['bible'], hint: 'Nur Bibelstellen (Verstext + Stelle)' },
  { id: 'noten', label: 'Noten', types: ['sheet'], hint: 'Nur Noten' },
  { id: 'folien', label: 'Folien & Medien', types: ['pptx', 'media'], hint: 'PowerPoint, Bilder, Videos' },
  { id: 'text', label: 'Textfolien', types: ['text'], hint: 'Eigene Textfolien' },
  { id: 'countdown', label: 'Countdown', types: null, hint: 'Nur der Countdown' },
  { id: 'foto', label: 'Kamera-Foto', types: null, hint: 'Zuletzt aufgenommenes Foto (z. B. 360°-Kamera)' }
]

export interface BlockConfig {
  /** Szene als Layout ('' = die gerade live geschaltete Szene) */
  sceneId: string
  /** transparenter Hintergrund (für Einblendungen über Kamerabild) */
  transparent: boolean
  /** NDI-Quelle senden */
  ndi: boolean
}

export function defaultBlockConfig(id: BlockId): BlockConfig {
  return {
    sceneId: id === 'lied' || id === 'liederliste' ? 'bauchbinde' : id === 'bibel' ? 'bibel' : id === 'noten' ? 'noten' : '',
    transparent: id === 'lied' || id === 'liederliste',
    ndi: false
  }
}

export function blockMatches(block: BlockId, type: EventItemType | undefined): boolean {
  const def = BLOCKS.find((b) => b.id === block)
  if (!def || def.types === null) return true
  return !!type && def.types.includes(type)
}
