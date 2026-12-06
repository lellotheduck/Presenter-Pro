// Bibliothek auf der Festplatte:
//   <Bibliothek>/Ereignisse/*.json
//   <Bibliothek>/Szenen/*.json
//   <Bibliothek>/Fotos/*
// Ältere Ordner (Lieder, Noten, Liederlisten) werden nicht mehr verwendet, aber auch nicht gelöscht.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { EventItem, EventSummary, Scene, ShowEvent } from '@shared/types'
import { defaultScenes } from '@shared/defaults'
import { getSettings, saveSettings } from './settings'

export const DIRS = { events: 'Ereignisse', scenes: 'Szenen', photos: 'Fotos' } as const

export function libDir(kind: keyof typeof DIRS): string {
  const dir = join(getSettings().libraryPath, DIRS[kind])
  mkdirSync(dir, { recursive: true })
  return dir
}

function safeId(id: string): string {
  if (!id || id.includes('/') || id.includes('\\') || id.startsWith('.')) throw new Error(`Ungültige ID: ${id}`)
  return id
}

// ------------------------------------------------------------------ JSON (Ereignisse, Szenen)

function readJson<T>(kind: 'events' | 'scenes', id: string): T | null {
  try {
    return JSON.parse(readFileSync(join(libDir(kind), safeId(id) + '.json'), 'utf8')) as T
  } catch {
    return null
  }
}
function writeJson(kind: 'events' | 'scenes', id: string, data: unknown): void {
  writeFileSync(join(libDir(kind), safeId(id) + '.json'), JSON.stringify(data, null, 2))
}
function listJson<T>(kind: 'events' | 'scenes'): T[] {
  return readdirSync(libDir(kind))
    .filter((f) => f.endsWith('.json') && !f.startsWith('.'))
    .map((f) => readJson<T>(kind, f.slice(0, -5)))
    .filter((x): x is T => !!x)
}

export function listEvents(): EventSummary[] {
  return listJson<ShowEvent>('events')
    .map((e) => ({ id: e.id, name: e.name, date: e.date, updatedAt: e.updatedAt, itemCount: e.items.filter((it) => SUPPORTED.includes(it.type)).length }))
    .sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name, 'de'))
}
/** Lieder und Noten gibt es nicht mehr – solche Einträge alter Abläufe werden ausgeblendet */
const SUPPORTED: EventItem['type'][] = ['media', 'text', 'bible', 'scene', 'header']
export function readEvent(id: string): ShowEvent | null {
  const ev = readJson<ShowEvent>('events', id)
  return ev && { ...ev, items: (ev.items ?? []).filter((it) => SUPPORTED.includes(it.type)) }
}
export function saveEvent(ev: ShowEvent): ShowEvent {
  const saved = { ...ev, updatedAt: new Date().toISOString() }
  writeJson('events', ev.id, saved)
  return saved
}
export const deleteEvent = (id: string): void => rmSync(join(libDir('events'), safeId(id) + '.json'), { force: true })

export function listScenes(): Scene[] {
  // Neue Standard-Szenen einmalig anlegen (vom Nutzer gelöschte nicht wieder)
  const seeded = getSettings().seededScenes
  const existing = new Set(listJson<Scene>('scenes').map((s) => s.id))
  const added: string[] = []
  for (const s of defaultScenes()) {
    if (seeded.includes(s.id) && existing.size) continue
    if (!existing.has(s.id)) writeJson('scenes', s.id, s)
    added.push(s.id)
  }
  if (added.length) saveSettings({ seededScenes: [...seeded, ...added] })
  return listJson<Scene>('scenes').sort((a, b) => a.name.localeCompare(b.name, 'de'))
}
export function saveScene(scene: Scene): Scene {
  const saved = { ...scene, updatedAt: new Date().toISOString() }
  writeJson('scenes', scene.id, saved)
  return saved
}
export const deleteScene = (id: string): void => rmSync(join(libDir('scenes'), safeId(id) + '.json'), { force: true })
