// Bibliothek auf der Festplatte:
//   <Bibliothek>/Lieder/*.xml      (OpenLyrics – kompatibel mit OpenLP, FreeShow u. a.)
//   <Bibliothek>/Ereignisse/*.json
//   <Bibliothek>/Szenen/*.json
//   <Bibliothek>/Noten/*.pdf + *.json
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import type { EventSummary, Scene, Setlist, SetlistSummary, ShowEvent, Song, SongImportOptions, SongSummary } from '@shared/types'
import { openLyricsToSong, sngToSong, songToOpenLyrics, txtToSongs } from '@shared/songs'
import { defaultScenes } from '@shared/defaults'
import { getSettings, saveSettings } from './settings'

export const DIRS = { songs: 'Lieder', events: 'Ereignisse', scenes: 'Szenen', sheets: 'Noten', setlists: 'Liederlisten', photos: 'Fotos' } as const

export function libDir(kind: keyof typeof DIRS): string {
  const dir = join(getSettings().libraryPath, DIRS[kind])
  mkdirSync(dir, { recursive: true })
  return dir
}

/** Sicherer Dateiname aus einem Titel */
export function slugify(title: string): string {
  const s = title
    .normalize('NFC')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    .replace(/[. ]+$/, '')
  return s || 'Unbenannt'
}

function safeId(id: string): string {
  if (!id || id.includes('/') || id.includes('\\') || id.startsWith('.')) throw new Error(`Ungültige ID: ${id}`)
  return id
}

function uniqueFile(dir: string, base: string, ext: string, own?: string): string {
  let name = base
  let n = 2
  while (existsSync(join(dir, name + ext)) && name !== own) name = `${base} (${n++})`
  return name
}

// ------------------------------------------------------------------ Lieder

const songCache = new Map<string, { mtimeMs: number; song: Song }>()

export function readSong(id: string): Song | null {
  const p = join(libDir('songs'), safeId(id) + '.xml')
  try {
    const st = statSync(p)
    const cached = songCache.get(p)
    if (cached && cached.mtimeMs === st.mtimeMs) return cached.song
    const song = openLyricsToSong(readFileSync(p, 'utf8'), id)
    songCache.set(p, { mtimeMs: st.mtimeMs, song })
    return song
  } catch {
    return null
  }
}

export function listSongs(): SongSummary[] {
  const dir = libDir('songs')
  return readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith('.xml') && !f.startsWith('.'))
    .map((f) => readSong(f.slice(0, -4)))
    .filter((s): s is Song => !!s)
    .map((s) => ({
      id: s.id,
      title: s.title,
      author: s.author,
      ccli: s.ccli,
      songbooks: s.songbooks ?? [],
      updatedAt: s.updatedAt,
      firstLine: s.sections[0]?.slides[0]?.split('\n')[0] ?? ''
    }))
    .sort((a, b) => a.title.localeCompare(b.title, 'de'))
}

/** Speichert ein Lied. Ändert sich der Titel, wird die Datei umbenannt. Gibt das gespeicherte Lied zurück. */
export function saveSong(song: Song): Song {
  const dir = libDir('songs')
  const wanted = slugify(song.title)
  let id = song.id
  const exists = !!id && existsSync(join(dir, id + '.xml'))
  if (!exists || (id !== wanted && !id.startsWith(wanted + ' ('))) {
    const newId = uniqueFile(dir, wanted, '.xml', exists ? id : undefined)
    if (exists && newId !== id) {
      renameSync(join(dir, id + '.xml'), join(dir, newId + '.xml'))
      renameSongReferences(id, newId)
    }
    id = newId
  }
  const saved: Song = { ...song, id, updatedAt: new Date().toISOString() }
  writeFileSync(join(dir, id + '.xml'), songToOpenLyrics(saved))
  return saved
}

/** Nach dem Umbenennen eines Liedes alle Abläufe anpassen, die darauf verweisen */
function renameSongReferences(oldId: string, newId: string): void {
  for (const ev of listJson<ShowEvent>('events')) {
    let changed = false
    for (const it of ev.items) {
      if (it.type === 'song' && it.songId === oldId) {
        it.songId = newId
        changed = true
      }
    }
    if (changed) saveEvent(ev)
  }
}

export function deleteSong(id: string): void {
  rmSync(join(libDir('songs'), safeId(id) + '.xml'), { force: true })
}

const SONG_EXT = /\.(txt|xml|sng)$/i

/** Alle Liedtext-Dateien eines Ordners (mit Unterordnern) */
export function songFilesIn(dir: string): string[] {
  const out: string[] = []
  const walk = (d: string): void => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith('.')) continue
      const p = join(d, e.name)
      if (e.isDirectory()) walk(p)
      else if (SONG_EXT.test(e.name)) out.push(p)
    }
  }
  walk(dir)
  return out.sort((a, b) => a.localeCompare(b, 'de', { numeric: true }))
}

const normTitle = (t: string): string => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Fügt eine Mappe (mit Nummer) hinzu bzw. aktualisiert die Nummer */
function withBook(song: Song, name: string, entry: string): Song {
  if (!name) return song
  const books = (song.songbooks ?? []).filter((b) => b.name !== name)
  const old = song.songbooks?.find((b) => b.name === name)
  return { ...song, songbooks: [...books, { name, entry: entry || old?.entry || '' }] }
}

/**
 * Importiert Liedtexte aus TXT (Vorlage, auch mehrere Lieder pro Datei), OpenLyrics (.xml) oder SongBeamer (.sng).
 * Optional in eine Liedermappe; Nummern aus dem Dateinamen („012 Großer Gott.txt“) oder der Kopfzeile „Nr.:“.
 */
export function importSongFiles(
  paths: string[],
  opts: SongImportOptions = { songbook: '', duplicates: 'new' }
): { imported: Song[]; added: number; updated: number; errors: string[] } {
  const imported: Song[] = []
  const errors: string[] = []
  let added = 0
  let updated = 0
  const existing = new Map(listSongs().map((s) => [normTitle(s.title), s.id]))
  for (const p of paths) {
    try {
      const ext = extname(p).toLowerCase()
      const name = basename(p, extname(p))
      const num = /^\s*(\d+[a-z]?)[\s._)-]+(.+)$/i.exec(name)
      const fileTitle = num ? num[2].trim() : name
      const raw = readFileSync(p)
      let text = raw.toString('utf8')
      // SongBeamer- und ältere Textdateien sind oft Windows-1252 kodiert
      if (text.includes('�')) text = new TextDecoder('windows-1252').decode(raw)
      let songs: Song[]
      if (ext === '.xml') songs = [openLyricsToSong(text, '')]
      else if (ext === '.sng') songs = [sngToSong(text, '')]
      else songs = txtToSongs(text, fileTitle)
      songs = songs.filter((s) => s.sections.length)
      if (!songs.length) throw new Error('kein Liedtext gefunden')
      for (let song of songs) {
        song = { ...song, title: song.title || fileTitle, songbooks: song.songbooks ?? [] }
        if (opts.songbook) {
          // Nummer: aus eigener Mappen-Angabe, sonst aus dem Dateinamen (nur bei einem Lied pro Datei)
          const own = song.songbooks.find((b) => !b.name || b.name === opts.songbook)?.entry
          const entry = own || (songs.length === 1 && num ? num[1] : '')
          song = withBook({ ...song, songbooks: song.songbooks.filter((b) => b.name && b.name !== opts.songbook) }, opts.songbook, entry)
        } else {
          song = { ...song, songbooks: song.songbooks.filter((b) => b.name) }
        }
        const dupId = existing.get(normTitle(song.title))
        if (dupId && opts.duplicates !== 'new') {
          const old = readSong(dupId)
          if (old) {
            const merged =
              opts.duplicates === 'addToBook'
                ? song.songbooks.reduce((acc, b) => withBook(acc, b.name, b.entry), old)
                : { ...song, id: old.id, songbooks: song.songbooks.reduce((acc, b) => withBook(acc, b.name, b.entry), old).songbooks }
            imported.push(saveSong(merged))
            updated++
            continue
          }
        }
        const saved = saveSong({ ...song, id: '' })
        existing.set(normTitle(saved.title), saved.id)
        imported.push(saved)
        added++
      }
    } catch (e) {
      errors.push(`${basename(p)}: ${(e as Error).message}`)
    }
  }
  return { imported, added, updated, errors }
}

/** Mappe umbenennen oder auflösen (newName = '' entfernt die Mappe aus allen Liedern) */
export function renameSongbook(oldName: string, newName: string): number {
  let n = 0
  for (const s of listSongs()) {
    if (!s.songbooks.some((b) => b.name === oldName)) continue
    const song = readSong(s.id)
    if (!song) continue
    const books = song.songbooks
      .map((b) => (b.name === oldName ? { ...b, name: newName } : b))
      .filter((b) => b.name)
    saveSong({ ...song, songbooks: books.filter((b, i) => books.findIndex((x) => x.name === b.name) === i) })
    n++
  }
  return n
}

// ------------------------------------------------------------------ JSON (Ereignisse, Szenen)

function readJson<T>(kind: 'events' | 'scenes' | 'setlists', id: string): T | null {
  try {
    return JSON.parse(readFileSync(join(libDir(kind), safeId(id) + '.json'), 'utf8')) as T
  } catch {
    return null
  }
}
function writeJson(kind: 'events' | 'scenes' | 'setlists', id: string, data: unknown): void {
  writeFileSync(join(libDir(kind), safeId(id) + '.json'), JSON.stringify(data, null, 2))
}
function listJson<T>(kind: 'events' | 'scenes' | 'setlists'): T[] {
  return readdirSync(libDir(kind))
    .filter((f) => f.endsWith('.json') && !f.startsWith('.'))
    .map((f) => readJson<T>(kind, f.slice(0, -5)))
    .filter((x): x is T => !!x)
}

export function listEvents(): EventSummary[] {
  return listJson<ShowEvent>('events')
    .map((e) => ({ id: e.id, name: e.name, date: e.date, updatedAt: e.updatedAt, itemCount: e.items.length }))
    .sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name, 'de'))
}
export const readEvent = (id: string): ShowEvent | null => readJson<ShowEvent>('events', id)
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

// ------------------------------------------------------------------ Liederlisten

export function listSetlists(): SetlistSummary[] {
  return listJson<Setlist>('setlists')
    .map((l) => ({ id: l.id, name: l.name, date: l.date, updatedAt: l.updatedAt, count: l.entries.length }))
    .sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name, 'de'))
}
export const readSetlist = (id: string): Setlist | null => readJson<Setlist>('setlists', id)
export function saveSetlist(l: Setlist): Setlist {
  const saved = { ...l, updatedAt: new Date().toISOString() }
  writeJson('setlists', l.id, saved)
  return saved
}
export const deleteSetlist = (id: string): void => rmSync(join(libDir('setlists'), safeId(id) + '.json'), { force: true })
