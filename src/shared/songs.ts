// Liedformate: Editor-Text, OpenLyrics (Speicherformat), SongBeamer (.sng), Klartext.
import type { Song, SongSection } from './types.ts'

const SECTION_NAMES: [string, string][] = [
  ['v', 'Strophe'],
  ['c', 'Refrain'],
  ['p', 'Pre-Refrain'],
  ['b', 'Bridge'],
  ['i', 'Intro'],
  ['e', 'Schluss'],
  ['o', 'Sonstiges']
]

/** "v1" → "Strophe 1", "c" → "Refrain", "c2" → "Refrain 2" */
export function sectionLabel(key: string): string {
  const m = /^([a-z]+)(\d*)([a-z]?)$/i.exec(key)
  if (!m) return key
  const found = SECTION_NAMES.find(([k]) => k === m[1].toLowerCase())
  if (!found) return key
  return [found[1], m[2], m[3]].filter(Boolean).join(' ')
}

/** "Strophe 1" → "v1", "Refrain" → "c", "Chorus 2" → "c2". Unbekannte Namen → undefined */
export function sectionKey(label: string): string | undefined {
  const l = label.trim().toLowerCase()
  const aliases: [RegExp, string][] = [
    [/^(strophe|vers|verse|str\.?)\s*(\d*)\s*([a-z]?)$/, 'v'],
    [/^(refrain|chorus|ref\.?)\s*(\d*)\s*([a-z]?)$/, 'c'],
    [/^(pre-?refrain|pre-?chorus|prechorus)\s*(\d*)\s*([a-z]?)$/, 'p'],
    [/^(bridge|brücke)\s*(\d*)\s*([a-z]?)$/, 'b'],
    [/^(intro|einleitung)\s*(\d*)\s*([a-z]?)$/, 'i'],
    [/^(schluss|ende|outro|ending)\s*(\d*)\s*([a-z]?)$/, 'e'],
    [/^(sonstiges|misc|other)\s*(\d*)\s*([a-z]?)$/, 'o']
  ]
  for (const [re, k] of aliases) {
    const m = re.exec(l)
    if (m) return k + (m[2] || '') + (m[3] || '')
  }
  if (/^[vcpbieo]\d*[a-z]?$/.test(l)) return l
  return undefined
}

/**
 * Editor-Format:
 *   [Strophe 1]
 *   Zeile 1
 *   Zeile 2
 *   (Leerzeile = neue Folie)
 *   [Refrain]
 *   ...
 */
export function sectionsToText(sections: SongSection[]): string {
  return sections
    .map((s) => `[${sectionLabel(s.key)}]\n` + s.slides.map((t) => t.trim()).join('\n\n'))
    .join('\n\n')
}

export function textToSections(text: string): SongSection[] {
  const sections: SongSection[] = []
  let current: SongSection | null = null
  let buffer: string[] = []
  const used = new Set<string>()

  const flushSlide = (): void => {
    const t = buffer.join('\n').trim()
    buffer = []
    if (!t) return
    if (!current) {
      current = { key: uniqueKey('v1'), slides: [] }
      sections.push(current)
    }
    current.slides.push(t)
  }
  const uniqueKey = (k: string): string => {
    if (!used.has(k)) {
      used.add(k)
      return k
    }
    const m = /^([a-z]+)(\d*)$/.exec(k)
    const base = m ? m[1] : k
    let n = m && m[2] ? parseInt(m[2], 10) + 1 : 2
    while (used.has(base + n)) n++
    used.add(base + n)
    return base + n
  }

  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.replace(/\s+$/, '')
    const header = /^\s*\[(.+)\]\s*$/.exec(line)
    if (header) {
      flushSlide()
      const key = sectionKey(header[1]) ?? 'o'
      current = { key: uniqueKey(key), slides: [] }
      sections.push(current)
    } else if (line.trim() === '' || line.trim() === '---') {
      flushSlide()
    } else {
      buffer.push(line)
    }
  }
  flushSlide()
  return sections.filter((s) => s.slides.length > 0)
}

/** Liefert die Abschnitte in Vortragsreihenfolge */
export function orderedSections(song: Song): SongSection[] {
  if (!song.verseOrder.length) return song.sections
  const map = new Map(song.sections.map((s) => [s.key.toLowerCase(), s]))
  const out: SongSection[] = []
  for (const k of song.verseOrder) {
    const s = map.get(k.toLowerCase())
    if (s) out.push(s)
  }
  return out.length ? out : song.sections
}

// ---------------------------------------------------------------- OpenLyrics

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(parseInt(n, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&')
}

export function songToOpenLyrics(song: Song): string {
  const props: string[] = []
  props.push(`    <titles>\n      <title>${esc(song.title)}</title>\n    </titles>`)
  if (song.author.trim()) {
    props.push(
      '    <authors>\n' +
        song.author
          .split(/[,;]/)
          .map((a) => a.trim())
          .filter(Boolean)
          .map((a) => `      <author>${esc(a)}</author>`)
          .join('\n') +
        '\n    </authors>'
    )
  }
  if (song.copyright.trim()) props.push(`    <copyright>${esc(song.copyright)}</copyright>`)
  if (song.ccli.trim()) props.push(`    <ccliNo>${esc(song.ccli)}</ccliNo>`)
  if (song.songbooks?.length)
    props.push(
      '    <songbooks>\n' +
        song.songbooks.map((b) => `      <songbook name="${esc(b.name)}"${b.entry ? ` entry="${esc(b.entry)}"` : ''}/>`).join('\n') +
        '\n    </songbooks>'
    )
  if (song.verseOrder.length) props.push(`    <verseOrder>${esc(song.verseOrder.join(' '))}</verseOrder>`)
  if (song.keywords.trim()) props.push(`    <keywords>${esc(song.keywords)}</keywords>`)

  const verses = song.sections
    .map((s) => {
      const lines = s.slides
        .map((t) => `      <lines>${t.split('\n').map(esc).join('<br/>')}</lines>`)
        .join('\n')
      return `    <verse name="${esc(s.key)}">\n${lines}\n    </verse>`
    })
    .join('\n')

  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<song xmlns="http://openlyrics.info/namespace/2009/song" version="0.9" createdIn="Presenter-Pro" modifiedIn="Presenter-Pro" modifiedDate="${esc(song.updatedAt)}">\n` +
    `  <properties>\n${props.join('\n')}\n  </properties>\n` +
    `  <lyrics>\n${verses}\n  </lyrics>\n</song>\n`
  )
}

function firstTag(xml: string, tag: string): string {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i').exec(xml)
  return m ? decodeXml(stripTags(m[1])).trim() : ''
}
function allTags(xml: string, tag: string): string[] {
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'gi')
  const out: string[] = []
  let m: RegExpExecArray | null
  while ((m = re.exec(xml))) out.push(decodeXml(stripTags(m[1])).trim())
  return out
}
function stripTags(s: string): string {
  return s.replace(/<[^>]+>/g, '')
}

export function openLyricsToSong(xml: string, id: string): Song {
  const lyrics = /<lyrics[^>]*>([\s\S]*?)<\/lyrics>/i.exec(xml)?.[1] ?? ''
  const sections: SongSection[] = []
  const verseRe = /<verse\b([^>]*)>([\s\S]*?)<\/verse>/gi
  let vm: RegExpExecArray | null
  while ((vm = verseRe.exec(lyrics))) {
    const name = /name\s*=\s*"([^"]*)"/i.exec(vm[1])?.[1] ?? `v${sections.length + 1}`
    const slides: string[] = []
    const linesRe = /<lines\b[^>]*>([\s\S]*?)<\/lines>/gi
    let lm: RegExpExecArray | null
    while ((lm = linesRe.exec(vm[2]))) {
      const text = decodeXml(
        lm[1]
          .replace(/<comment>[\s\S]*?<\/comment>/gi, '')
          .replace(/\s*<br\s*\/?>\s*/gi, '\n')
          .replace(/<[^>]+>/g, '')
      )
        .split('\n')
        .map((l) => l.trim().replace(/\s+/g, ' '))
        .join('\n')
        .trim()
      if (text) slides.push(text)
    }
    if (slides.length) sections.push({ key: name.toLowerCase(), slides })
  }
  const order = firstTag(xml, 'verseOrder')
  return {
    id,
    title: allTags(xml, 'title')[0] || id,
    author: allTags(xml, 'author').join(', '),
    copyright: firstTag(xml, 'copyright'),
    ccli: firstTag(xml, 'ccliNo'),
    songbooks: [...xml.matchAll(/<songbook\b([^>]*?)\/?>/gi)]
      .map((m) => ({ name: decodeXml(/name\s*=\s*"([^"]*)"/i.exec(m[1])?.[1] ?? '').trim(), entry: decodeXml(/entry\s*=\s*"([^"]*)"/i.exec(m[1])?.[1] ?? '').trim() }))
      .filter((b) => b.name),
    keywords: firstTag(xml, 'keywords'),
    verseOrder: order ? order.split(/\s+/).filter(Boolean) : [],
    sections,
    updatedAt: /modifiedDate\s*=\s*"([^"]*)"/i.exec(xml)?.[1] ?? new Date(0).toISOString()
  }
}

// ---------------------------------------------------------------- SongBeamer (.sng)

export function sngToSong(text: string, id: string): Song {
  const lines = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n')
  const meta: Record<string, string> = {}
  let i = 0
  for (; i < lines.length; i++) {
    const m = /^#([^=]+)=(.*)$/.exec(lines[i])
    if (!m) break
    meta[m[1].trim().toLowerCase()] = m[2].trim()
  }
  const blocks: string[][] = [[]]
  for (; i < lines.length; i++) {
    if (/^---?\s*$/.test(lines[i].trim())) blocks.push([])
    else blocks[blocks.length - 1].push(lines[i])
  }
  const sections: SongSection[] = []
  let current: SongSection | null = null
  const used = new Map<string, number>()
  for (const block of blocks) {
    const nonEmpty = block.filter((l) => l.trim() !== '')
    if (!nonEmpty.length) continue
    const key = sectionKey(nonEmpty[0].replace(/[:.]$/, ''))
    let body = nonEmpty
    if (key) {
      body = nonEmpty.slice(1)
      let k = key
      if (used.has(k)) {
        used.set(k, used.get(k)! + 1)
        k = `${k}${used.get(k)}`
      } else used.set(k, 1)
      current = { key: k, slides: [] }
      sections.push(current)
    } else if (!current) {
      current = { key: 'v1', slides: [] }
      used.set('v1', 1)
      sections.push(current)
    }
    const t = body.join('\n').trim()
    if (t) current.slides.push(t)
  }
  return {
    id,
    title: meta['title'] || id,
    author: [meta['author'], meta['melody']].filter(Boolean).join(', '),
    copyright: meta['(c)'] || '',
    ccli: meta['ccli'] || '',
    keywords: '',
    songbooks: [],
    verseOrder: [],
    sections: sections.filter((s) => s.slides.length),
    updatedAt: new Date().toISOString()
  }
}

// ---------------------------------------------------------------- TXT mit Kopfzeilen (Vorlage)

/** Vorlage für den TXT-Import – wird auch in der App zum Speichern angeboten */
export const SONG_TXT_TEMPLATE = `Titel: [Liedtitel]
Autor(en): [Text: Name · Musik: Name]
Copyright: [© Jahr Verlag]
CCLI-Nr.: [Nummer oder leer]
Liedermappe: [Name der Mappe oder leer]
Nr.: [Nummer in der Mappe oder leer]
Reihenfolge: v1 c v2 c b c e

[Strophe 1]
Erste Folie, Zeile 1
Erste Folie, Zeile 2

Zweite Folie, Zeile 1
Zweite Folie, Zeile 2

[Refrain]
Refrain, Folie 1

Refrain, Folie 2

[Strophe 2]
Strophe 2, Folie 1

Strophe 2, Folie 2

[Bridge]
Bridge, Folie 1

[Schluss]
Schluss, Folie 1
`

const HEADER_RE =
  /^\s*(titel|title|autor\(en\)|autoren|autor|author|authors|copyright|ccli(?:[-\s]?(?:nr\.?|nummer|number|no\.?))?|reihenfolge|verse\s?order|order|stichw(?:ö|oe)rter|keywords|liedermappe|mappe|liederbuch|songbook|nr\.?|nummer|number)\s*:\s*(.*)$/i

type HeaderKey = 'title' | 'author' | 'copyright' | 'ccli' | 'order' | 'keywords' | 'book' | 'entry'
function headerKey(k: string): HeaderKey {
  const l = k.toLowerCase()
  if (l.startsWith('tit')) return 'title'
  if (l.startsWith('aut')) return 'author'
  if (l.startsWith('copy')) return 'copyright'
  if (l.startsWith('ccli')) return 'ccli'
  if (l.startsWith('stich') || l.startsWith('key')) return 'keywords'
  if (l.includes('mappe') || l.includes('buch') || l.startsWith('songbook')) return 'book'
  if (l.startsWith('nr') || l.startsWith('num')) return 'entry'
  return 'order'
}

/** Platzhalter wie „[Liedtitel]“ gelten als leer */
const cleanValue = (v: string): string => (/^\s*\[.*\]\s*$/.test(v) ? '' : v.trim())

/** "v1 c v2 c", "v1, c, v2", "Strophe 1, Refrain, Strophe 2" → ["v1","c","v2",…] */
export function parseVerseOrder(input: string): string[] {
  const re = /(strophe|vers|verse|refrain|chorus|ref\.?|pre-?refrain|pre-?chorus|bridge|intro|schluss|ende|outro|ending)\s*(\d*)|\b([vcpbieo]\d*[a-z]?)\b/gi
  const out: string[] = []
  for (const m of input.matchAll(re)) {
    const key = m[3] ? m[3].toLowerCase() : sectionKey(`${m[1]} ${m[2]}`.trim())
    if (key) out.push(key)
  }
  return out
}

/**
 * Liest eine TXT-Datei im Vorlagen-Format. Eine Datei darf mehrere Lieder enthalten:
 * jedes weitere „Titel:“ beginnt ein neues Lied. Ohne Kopfzeilen gilt: erste Zeile = Titel
 * (wenn danach eine Leerzeile folgt), sonst der Dateiname.
 */
export function txtToSongs(text: string, fallbackTitle: string): Song[] {
  const lines = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n')
  interface Draft { head: Partial<Record<HeaderKey, string>>; body: string[]; inBody: boolean }
  const drafts: Draft[] = []
  let cur: Draft = { head: {}, body: [], inBody: false }
  const hasContent = (d: Draft): boolean => d.body.some((l) => l.trim()) || Object.keys(d.head).length > 0

  for (const line of lines) {
    const h = HEADER_RE.exec(line)
    if (h && (!cur.inBody || headerKey(h[1]) === 'title')) {
      const key = headerKey(h[1])
      if (key === 'title' && hasContent(cur) && (cur.inBody || cur.head.title !== undefined)) {
        drafts.push(cur)
        cur = { head: {}, body: [], inBody: false }
      }
      cur.head[key] = cleanValue(h[2])
      continue
    }
    if (line.trim()) cur.inBody = true
    cur.body.push(line)
  }
  drafts.push(cur)

  return drafts
    .filter((d) => d.body.some((l) => l.trim()))
    .map((d) => {
      let body = d.body.join('\n').trim()
      let title = d.head.title || ''
      if (!Object.keys(d.head).length) {
        // Altes Format: erste Zeile = Titel, wenn danach eine Leerzeile folgt
        const ls = body.split('\n')
        if (ls.length > 2 && ls[1].trim() === '' && !/^\s*\[/.test(ls[0])) {
          title = ls[0].trim()
          body = ls.slice(2).join('\n')
        }
      }
      return {
        ...emptySong(''),
        title: title || fallbackTitle,
        author: d.head.author ?? '',
        copyright: d.head.copyright ?? '',
        ccli: d.head.ccli ?? '',
        keywords: d.head.keywords ?? '',
        verseOrder: d.head.order ? parseVerseOrder(d.head.order) : [],
        // Nr. ohne Mappenname: Name kommt beim Import in eine Mappe dazu
        songbooks: d.head.book || d.head.entry ? [{ name: d.head.book ?? '', entry: d.head.entry ?? '' }] : [],
        sections: textToSections(body)
      }
    })
}

/** Für Kompatibilität: ein Lied aus Klartext */
export function plainTextToSong(text: string, id: string, fallbackTitle: string): Song {
  const songs = txtToSongs(text, fallbackTitle)
  return { ...(songs[0] ?? { ...emptySong(''), title: fallbackTitle }), id }
}

/** Lied → TXT im Vorlagen-Format (für Export / Bearbeitung in anderen Programmen) */
export function songToTxt(song: Song): string {
  const head = [
    `Titel: ${song.title}`,
    `Autor(en): ${song.author}`,
    `Copyright: ${song.copyright}`,
    `CCLI-Nr.: ${song.ccli}`,
    `Reihenfolge: ${song.verseOrder.join(' ')}`,
    ...(song.songbooks[0] ? [`Liedermappe: ${song.songbooks[0].name}`, `Nr.: ${song.songbooks[0].entry}`] : [])
  ]
  return `${head.join('\n')}\n\n${sectionsToText(song.sections)}\n`
}

export function emptySong(id: string): Song {
  return {
    id,
    title: 'Neues Lied',
    author: '',
    copyright: '',
    ccli: '',
    keywords: '',
    songbooks: [],
    verseOrder: [],
    sections: [],
    updatedAt: new Date().toISOString()
  }
}
