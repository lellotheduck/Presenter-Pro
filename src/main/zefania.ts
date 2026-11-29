// Liest Bibeln im Zefania-XML-Format (verbreitetes freies Format für Bibelmodule).
// Ohne Abhängigkeiten, damit es auch im Build-Skript nutzbar ist.

export interface BibleData {
  id: string
  name: string
  short: string
  /** books[buchnummer][kapitel-1][vers-1] = Text */
  books: Record<number, (string | null)[][]>
}

function decode(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(parseInt(n, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&')
}

const attr = (s: string, name: string): string | undefined => new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i').exec(s)?.[1]

/** Fügt den Inhalt einer (Teil-)Zefania-Datei zu `into` hinzu */
export function parseZefania(xml: string, into: BibleData): BibleData {
  const title = /<title>([^<]*)<\/title>/i.exec(xml)?.[1]
  const ident = /<identifier>([^<]*)<\/identifier>/i.exec(xml)?.[1]
  if (title && !into.name) into.name = decode(title).trim()
  if (ident && !into.short) into.short = decode(ident).trim()
  const bookRe = /<BIBLEBOOK\b([^>]*)>([\s\S]*?)<\/BIBLEBOOK>/gi
  let b: RegExpExecArray | null
  while ((b = bookRe.exec(xml))) {
    const bn = parseInt(attr(b[1], 'bnumber') ?? '', 10)
    if (!bn) continue
    const chapters = (into.books[bn] ??= [])
    const chRe = /<CHAPTER\b([^>]*)>([\s\S]*?)<\/CHAPTER>/gi
    let c: RegExpExecArray | null
    while ((c = chRe.exec(b[2]))) {
      const cn = parseInt(attr(c[1], 'cnumber') ?? '', 10)
      if (!cn) continue
      const verses = (chapters[cn - 1] ??= [])
      const vRe = /<VERS\b([^>]*)>([\s\S]*?)<\/VERS>/gi
      let v: RegExpExecArray | null
      while ((v = vRe.exec(c[2]))) {
        const vn = parseInt(attr(v[1], 'vnumber') ?? '', 10)
        if (!vn) continue
        const text = decode(
          v[2]
            .replace(/<NOTE\b[\s\S]*?<\/NOTE>/gi, '')
            .replace(/<BR\s*\/?>/gi, ' ')
            .replace(/<[^>]+>/g, '')
        )
          .replace(/\s+/g, ' ')
          .trim()
        verses[vn - 1] = text
      }
    }
  }
  // Lücken auffüllen (JSON-freundlich)
  for (const chapters of Object.values(into.books))
    for (let i = 0; i < chapters.length; i++) {
      chapters[i] ??= []
      for (let j = 0; j < chapters[i].length; j++) chapters[i][j] ??= null
    }
  return into
}

export function emptyBible(id: string): BibleData {
  return { id, name: '', short: '', books: {} }
}
