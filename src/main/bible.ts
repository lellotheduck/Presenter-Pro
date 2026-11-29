// Bibeln: mitgelieferte Lutherbibel 1912 + selbst importierte Zefania-XML-Bibeln.
import { app } from 'electron'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { BibleInfo, BibleLookup, BibleVerse } from '@shared/types'
import { formatReference, parseReference } from '@shared/bible'
import { emptyBible, parseZefania, type BibleData } from './zefania'

const builtinDir = (): string =>
  app.isPackaged ? join(process.resourcesPath, 'bibles') : join(app.getAppPath(), 'resources', 'bibles')
const userDir = (): string => join(app.getPath('userData'), 'bibles')

const cache = new Map<string, BibleData>()

function files(): { id: string; path: string; builtin: boolean }[] {
  const out: { id: string; path: string; builtin: boolean }[] = []
  for (const [dir, builtin] of [[builtinDir(), true], [userDir(), false]] as const) {
    if (!existsSync(dir)) continue
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) out.push({ id: basename(f, '.json'), path: join(dir, f), builtin })
  }
  return out
}

function load(id: string): BibleData {
  const c = cache.get(id)
  if (c) return c
  const f = files().find((x) => x.id === id) ?? files()[0]
  if (!f) throw new Error('Keine Bibel gefunden.')
  const data = JSON.parse(readFileSync(f.path, 'utf8')) as BibleData
  cache.set(id, data)
  return data
}

export function listBibles(): BibleInfo[] {
  return files().map((f) => {
    // Nur Kopfdaten lesen, ohne die ganze Datei zu parsen
    const head = readFileSync(f.path, 'utf8').slice(0, 400)
    const name = /"name":"([^"]*)"/.exec(head)?.[1] ?? f.id
    const short = /"short":"([^"]*)"/.exec(head)?.[1] ?? f.id
    return { id: f.id, name, short, builtin: f.builtin }
  })
}

export function lookup(id: string, ref: string): BibleLookup {
  const parsed = parseReference(ref)
  if ('error' in parsed) return { ok: false, error: parsed.error, reference: '', verses: [] }
  let bible: BibleData
  try {
    bible = load(id)
  } catch (e) {
    return { ok: false, error: (e as Error).message, reference: '', verses: [] }
  }
  const chapters = bible.books[parsed.book]
  if (!chapters) return { ok: false, error: 'Dieses Buch ist in der gewählten Bibel nicht enthalten.', reference: '', verses: [] }
  const verses: BibleVerse[] = []
  for (const seg of parsed.segments) {
    const ch = chapters[seg.chapter - 1]
    if (!ch) return { ok: false, error: `Kapitel ${seg.chapter} gibt es nicht (max. ${chapters.length}).`, reference: '', verses: [] }
    const to = Math.min(seg.to, ch.length)
    if (seg.from > ch.length) return { ok: false, error: `Vers ${seg.from} gibt es in Kapitel ${seg.chapter} nicht (max. ${ch.length}).`, reference: '', verses: [] }
    for (let v = seg.from; v <= to; v++) {
      const text = ch[v - 1]
      if (text) verses.push({ book: parsed.book, chapter: seg.chapter, verse: v, text })
    }
  }
  if (!verses.length) return { ok: false, error: 'Keine Verse gefunden.', reference: '', verses: [] }
  return { ok: true, reference: formatReference(verses), verses }
}

/** Importiert Zefania-XML-Dateien als zusätzliche Übersetzungen */
export function importBibles(paths: string[]): { imported: BibleInfo[]; errors: string[] } {
  mkdirSync(userDir(), { recursive: true })
  const imported: BibleInfo[] = []
  const errors: string[] = []
  for (const p of paths) {
    try {
      const data = parseZefania(readFileSync(p, 'utf8'), emptyBible(''))
      const count = Object.keys(data.books).length
      if (!count) throw new Error('keine Bibelbücher gefunden (kein Zefania-XML?)')
      const id = (data.short || basename(p).replace(/\.xml$/i, '')).replace(/[^\w.-]/g, '_')
      data.id = id
      data.name ||= id
      data.short ||= id
      writeFileSync(join(userDir(), `${id}.json`), JSON.stringify(data))
      cache.delete(id)
      imported.push({ id, name: data.name, short: data.short, builtin: false })
    } catch (e) {
      errors.push(`${basename(p)}: ${(e as Error).message}`)
    }
  }
  return { imported, errors }
}
