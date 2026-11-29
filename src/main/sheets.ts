// Noten: Notenbücher (PDF + erkannte Notenzeilen) in <Bibliothek>/Noten.
//   <id>.pdf   – Kopie der importierten PDF (wird mit Nextcloud synchronisiert)
//   <id>.json  – Notenzeilen und Lieder
// Seitenbilder werden lokal zwischengespeichert und bei Bedarf neu erzeugt.
import { app } from 'electron'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { SheetBook, SheetSongSummary } from '@shared/types'
import { newId } from '@shared/defaults'
import { songSystems } from '@shared/sheet'
import { libDir } from './library'

const safe = (id: string): string => {
  if (!/^[\w-]+$/.test(id)) throw new Error(`Ungültige ID: ${id}`)
  return id
}
export const sheetPdf = (id: string): string => join(libDir('sheets'), `${safe(id)}.pdf`)
const sheetJson = (id: string): string => join(libDir('sheets'), `${safe(id)}.json`)

export function listBooks(): SheetBook[] {
  return readdirSync(libDir('sheets'))
    .filter((f) => f.endsWith('.json') && !f.startsWith('.'))
    .map((f) => {
      try {
        return JSON.parse(readFileSync(join(libDir('sheets'), f), 'utf8')) as SheetBook
      } catch {
        return null
      }
    })
    .filter((b): b is SheetBook => !!b)
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
}

export function listSheetSongs(): SheetSongSummary[] {
  return listBooks()
    .flatMap((b) => b.songs.map((s) => ({ bookId: b.id, bookName: b.name, songId: s.id, title: s.title, systemCount: songSystems(b, s.id).length })))
    .sort((a, b) => a.title.localeCompare(b.title, 'de'))
}

export function readBook(id: string): SheetBook | null {
  try {
    return JSON.parse(readFileSync(sheetJson(id), 'utf8')) as SheetBook
  } catch {
    return null
  }
}

export function saveBook(book: SheetBook): SheetBook {
  const saved = { ...book, updatedAt: new Date().toISOString() }
  writeFileSync(sheetJson(book.id), JSON.stringify(saved))
  return saved
}

export function deleteBook(id: string): void {
  rmSync(sheetJson(id), { force: true })
  rmSync(sheetPdf(id), { force: true })
  rmSync(cacheRoot(id), { recursive: true, force: true })
}

/** Kopiert die PDF in die Bibliothek und gibt die neue ID zurück */
export function importPdf(src: string): { id: string; pdfPath: string } {
  const id = newId('n')
  copyFileSync(src, sheetPdf(id))
  return { id, pdfPath: sheetPdf(id) }
}

// ------------------------------------------------------------------ Seitenbilder (Cache)

const cacheRoot = (id: string): string => join(app.getPath('userData'), 'cache', 'sheets', safe(id))
function cacheDir(id: string): string {
  // an Änderungszeit der PDF gekoppelt – nach Sync einer geänderten PDF neu erzeugen
  const m = existsSync(sheetPdf(id)) ? Math.round(statSync(sheetPdf(id)).mtimeMs) : 0
  return join(cacheRoot(id), String(m))
}
const pageFile = (dir: string, page: number): string => join(dir, `page-${String(page + 1).padStart(4, '0')}.png`)

/** Welche Seitenbilder gibt es schon, welche fehlen? */
export function pageStatus(id: string, pages: number[]): { pdfPath: string; have: Record<number, string>; missing: number[] } {
  const dir = cacheDir(id)
  const have: Record<number, string> = {}
  const missing: number[] = []
  for (const p of pages) {
    const f = pageFile(dir, p)
    if (existsSync(f)) have[p] = f
    else missing.push(p)
  }
  return { pdfPath: sheetPdf(id), have, missing }
}

export function savePages(id: string, entries: { page: number; png: Uint8Array }[]): Record<number, string> {
  const dir = cacheDir(id)
  mkdirSync(dir, { recursive: true })
  // alte Versionen aufräumen
  for (const d of existsSync(cacheRoot(id)) ? readdirSync(cacheRoot(id)) : []) if (join(cacheRoot(id), d) !== dir) rmSync(join(cacheRoot(id), d), { recursive: true, force: true })
  const out: Record<number, string> = {}
  for (const e of entries) {
    const f = pageFile(dir, e.page)
    writeFileSync(f, e.png)
    out[e.page] = f
  }
  return out
}
