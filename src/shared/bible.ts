// Bibelstellen: Bücher, Abkürzungen, Parser für Angaben wie "Joh 3,16-18" und Formatierung.
import type { BibleVerse } from './types.ts'

/** [Nummer, Name, Abkürzung, weitere Schreibweisen …] – Namen nach Lutherbibel, Abkürzungen nach Loccumer Richtlinien */
const BOOKS: [number, string, string, ...string[]][] = [
  [1, '1. Mose', '1Mo', 'gen', 'genesis', '1mos'],
  [2, '2. Mose', '2Mo', 'ex', 'exodus', '2mos'],
  [3, '3. Mose', '3Mo', 'lev', 'levitikus', '3mos'],
  [4, '4. Mose', '4Mo', 'num', 'numeri', '4mos'],
  [5, '5. Mose', '5Mo', 'dtn', 'dt', 'deuteronomium', '5mos'],
  [6, 'Josua', 'Jos'],
  [7, 'Richter', 'Ri'],
  [8, 'Rut', 'Rut', 'ruth'],
  [9, '1. Samuel', '1Sam', '1sa'],
  [10, '2. Samuel', '2Sam', '2sa'],
  [11, '1. Könige', '1Kön', '1kge'],
  [12, '2. Könige', '2Kön', '2kge'],
  [13, '1. Chronik', '1Chr'],
  [14, '2. Chronik', '2Chr'],
  [15, 'Esra', 'Esr'],
  [16, 'Nehemia', 'Neh'],
  [17, 'Ester', 'Est', 'esther'],
  [18, 'Hiob', 'Hi', 'ijob', 'job'],
  [19, 'Psalm', 'Ps', 'psalmen', 'psa'],
  [20, 'Sprüche', 'Spr', 'sprichwörter', 'prov'],
  [21, 'Prediger', 'Pred', 'koh', 'kohelet', 'pre'],
  [22, 'Hoheslied', 'Hld', 'hoh', 'hohelied'],
  [23, 'Jesaja', 'Jes'],
  [24, 'Jeremia', 'Jer'],
  [25, 'Klagelieder', 'Klgl', 'kla'],
  [26, 'Hesekiel', 'Hes', 'ez', 'ezechiel'],
  [27, 'Daniel', 'Dan', 'da'],
  [28, 'Hosea', 'Hos'],
  [29, 'Joel', 'Joel', 'joe'],
  [30, 'Amos', 'Am'],
  [31, 'Obadja', 'Obd', 'ob'],
  [32, 'Jona', 'Jona', 'jon'],
  [33, 'Micha', 'Mi', 'mic', 'mich'],
  [34, 'Nahum', 'Nah', 'na'],
  [35, 'Habakuk', 'Hab'],
  [36, 'Zefanja', 'Zef', 'zephanja'],
  [37, 'Haggai', 'Hag'],
  [38, 'Sacharja', 'Sach', 'sac'],
  [39, 'Maleachi', 'Mal'],
  [40, 'Matthäus', 'Mt', 'matth', 'mat'],
  [41, 'Markus', 'Mk', 'mark', 'mar'],
  [42, 'Lukas', 'Lk', 'luk'],
  [43, 'Johannes', 'Joh'],
  [44, 'Apostelgeschichte', 'Apg'],
  [45, 'Römer', 'Röm'],
  [46, '1. Korinther', '1Kor'],
  [47, '2. Korinther', '2Kor'],
  [48, 'Galater', 'Gal'],
  [49, 'Epheser', 'Eph'],
  [50, 'Philipper', 'Phil'],
  [51, 'Kolosser', 'Kol'],
  [52, '1. Thessalonicher', '1Thess', '1th'],
  [53, '2. Thessalonicher', '2Thess', '2th'],
  [54, '1. Timotheus', '1Tim'],
  [55, '2. Timotheus', '2Tim'],
  [56, 'Titus', 'Tit'],
  [57, 'Philemon', 'Phlm', 'phim'],
  [58, 'Hebräer', 'Hebr', 'heb'],
  [59, 'Jakobus', 'Jak'],
  [60, '1. Petrus', '1Petr', '1pt', '1pe'],
  [61, '2. Petrus', '2Petr', '2pt', '2pe'],
  [62, '1. Johannes', '1Joh', '1jo'],
  [63, '2. Johannes', '2Joh', '2jo'],
  [64, '3. Johannes', '3Joh', '3jo'],
  [65, 'Judas', 'Jud'],
  [66, 'Offenbarung', 'Offb', 'off', 'apk', 'apokalypse']
]

/** Vereinheitlicht Schreibweisen: "1. Kön" → "1kon", "Roemer" → "romer" */
function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[.\s]/g, '')
    .replace(/ä|ae/g, 'a')
    .replace(/ö|oe/g, 'o')
    .replace(/ü|ue/g, 'u')
    .replace(/ß/g, 'ss')
}

const ALIASES = new Map<string, number>()
for (const [n, name, short, ...more] of BOOKS) for (const a of [name, short, ...more]) ALIASES.set(norm(a), n)

export function bookName(n: number): string {
  return BOOKS[n - 1]?.[1] ?? `Buch ${n}`
}
export function bookShort(n: number): string {
  return BOOKS[n - 1]?.[2] ?? String(n)
}
export const BOOK_COUNT = BOOKS.length

/** Findet ein Buch anhand eines Namens oder einer Abkürzung */
export function findBook(input: string): number | null {
  const k = norm(input)
  if (!k) return null
  const exact = ALIASES.get(k)
  if (exact) return exact
  // Präfix eines vollen Namens, z. B. "Offenb" → Offenbarung
  for (const [n, name] of BOOKS) if (norm(name).startsWith(k)) return n
  return null
}

/** Ein zusammenhängender Abschnitt; to = Infinity bedeutet „bis Kapitelende“ */
export interface RefSegment { chapter: number; from: number; to: number }
export interface ParsedRef { book: number; segments: RefSegment[] }

export function parseReference(input: string): ParsedRef | { error: string } {
  const m = /^\s*((?:[1-3]\s*\.?\s*)?[^\d,:;]+?)\s*(\d+)\s*(?:[-–]\s*(\d+)\s*$|[,:]\s*(.+))?\s*$/.exec(input)
  if (!m) return { error: 'Bitte z. B. „Joh 3,16“ oder „Ps 23“ eingeben.' }
  const book = findBook(m[1])
  if (!book) return { error: `Unbekanntes Buch: „${m[1].trim()}“` }
  const chapter = parseInt(m[2], 10)
  if (m[3]) {
    // Kapitelbereich: "Ps 23-24"
    const c2 = parseInt(m[3], 10)
    const segments: RefSegment[] = []
    for (let c = chapter; c <= c2; c++) segments.push({ chapter: c, from: 1, to: Infinity })
    return { book, segments }
  }
  if (!m[4]) return { book, segments: [{ chapter, from: 1, to: Infinity }] }

  const segments: RefSegment[] = []
  let current = chapter
  const groups = m[4].split(';').map((g) => g.trim()).filter(Boolean)
  for (let gi = 0; gi < groups.length; gi++) {
    let group = groups[gi]
    // Weitere Gruppen dürfen ein neues Kapitel nennen: "Joh 3,16; 4,2"
    const newChap = gi > 0 ? /^(\d+)\s*[,:]\s*(.+)$/.exec(group) : null
    if (newChap) {
      current = parseInt(newChap[1], 10)
      group = newChap[2]
    }
    for (const raw of group.split('.').map((p) => p.trim()).filter(Boolean)) {
      let p: RegExpExecArray | null
      if ((p = /^(\d+)\s*ff$/i.exec(raw))) segments.push({ chapter: current, from: +p[1], to: Infinity })
      else if ((p = /^(\d+)\s*f$/i.exec(raw))) segments.push({ chapter: current, from: +p[1], to: +p[1] + 1 })
      else if ((p = /^(\d+)\s*[-–]\s*(\d+)\s*[,:]\s*(\d+)$/.exec(raw))) {
        // über Kapitelgrenze: "Joh 3,36-4,2"
        const c2 = +p[2]
        segments.push({ chapter: current, from: +p[1], to: Infinity })
        for (let c = current + 1; c < c2; c++) segments.push({ chapter: c, from: 1, to: Infinity })
        segments.push({ chapter: c2, from: 1, to: +p[3] })
        current = c2
      } else if ((p = /^(\d+)\s*[-–]\s*(\d+)$/.exec(raw))) {
        const a = +p[1]
        const b = +p[2]
        segments.push({ chapter: current, from: Math.min(a, b), to: Math.max(a, b) })
      } else if ((p = /^(\d+)$/.exec(raw))) segments.push({ chapter: current, from: +p[1], to: +p[1] })
      else return { error: `Versangabe nicht verstanden: „${raw}“` }
    }
  }
  return { book, segments }
}

/** "Johannes 3,16–18", "Johannes 3,16.18", "Johannes 3,36–4,2" */
export function formatReference(verses: Pick<BibleVerse, 'book' | 'chapter' | 'verse'>[], short = false): string {
  if (!verses.length) return ''
  const book = verses[0].book
  const name = short ? bookShort(book) : bookName(book)
  const runs: { c1: number; v1: number; c2: number; v2: number }[] = []
  for (const v of verses) {
    const last = runs[runs.length - 1]
    const contiguous =
      last && ((v.chapter === last.c2 && v.verse === last.v2 + 1) || (v.chapter === last.c2 + 1 && v.verse === 1))
    if (contiguous) {
      last.c2 = v.chapter
      last.v2 = v.verse
    } else runs.push({ c1: v.chapter, v1: v.verse, c2: v.chapter, v2: v.verse })
  }
  let out = ''
  let prevChapter = -1
  runs.forEach((r, i) => {
    const start = r.c1 === prevChapter ? `.${r.v1}` : `${i ? '; ' : ''}${r.c1},${r.v1}`
    const end = r.c1 === r.c2 && r.v1 === r.v2 ? '' : r.c1 === r.c2 ? `–${r.v2}` : `–${r.c2},${r.v2}`
    out += start + end
    prevChapter = r.c2
  })
  return `${name} ${out}`
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
export const superscript = (n: number): string =>
  String(n)
    .split('')
    .map((d) => SUP[+d])
    .join('')

export function buildBibleSlides(
  verses: BibleVerse[],
  opts: { versesPerSlide: number; showNumbers: boolean; translation?: string }
): { text: string; caption: string }[] {
  const per = opts.versesPerSlide > 0 ? opts.versesPerSlide : verses.length || 1
  const out: { text: string; caption: string }[] = []
  for (let i = 0; i < verses.length; i += per) {
    const chunk = verses.slice(i, i + per)
    const text = chunk.map((v) => (opts.showNumbers ? `${superscript(v.verse)} ${v.text}` : v.text)).join(' ')
    const caption = formatReference(chunk) + (opts.translation ? ` (${opts.translation})` : '')
    out.push({ text, caption })
  }
  return out
}
