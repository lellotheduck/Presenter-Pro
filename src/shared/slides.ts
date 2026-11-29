import type { EventItem, PptxInfo, SheetBook, SheetLine, Slide, Song } from './types.ts'
import { sheetWindows, songSystems } from './sheet.ts'
import { orderedSections, sectionLabel } from './songs.ts'

const VIDEO_EXT = /\.(mp4|m4v|mov|webm|mkv|avi)$/i
export const isVideo = (p: string): boolean => VIDEO_EXT.test(p)
export const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'heic', 'tif', 'tiff', 'svg']
export const VIDEO_EXTS = ['mp4', 'm4v', 'mov', 'webm', 'mkv']

export function songSlides(song: Song, itemId: string): Slide[] {
  const out: Slide[] = []
  const counts = new Map<string, number>()
  for (const section of orderedSections(song)) {
    const n = (counts.get(section.key) ?? 0) + 1
    counts.set(section.key, n)
    const group = sectionLabel(section.key)
    section.slides.forEach((text, i) => {
      out.push({
        id: `${itemId}:${section.key}:${n}:${i}`,
        label: section.slides.length > 1 ? `${group} (${i + 1}/${section.slides.length})` : group,
        group,
        content: { kind: 'text', text },
        notes: ''
      })
    })
  }
  return out
}

export interface SlideContext {
  songs: Map<string, Song>
  pptx: Map<string, PptxInfo>
  sheets?: Map<string, SheetBook>
  /** Seitenbilder je Notenbuch: Seitenindex → Dateipfad */
  sheetPages?: Map<string, Record<number, string>>
}

/** Notenzeilen eines Liedes mit Seitenbild und Seitenverhältnis */
export function sheetLines(book: SheetBook, songId: string, pages: Record<number, string> = {}): SheetLine[] {
  return songSystems(book, songId).map((s) => {
    const p = book.pages[s.page]
    return { src: pages[s.page] ?? '', x: s.x, y: s.y, w: s.w, h: s.h, ar: p ? p.w / p.h : 0.707 }
  })
}

export function itemSlides(item: EventItem, ctx: SlideContext): Slide[] {
  switch (item.type) {
    case 'song': {
      const song = ctx.songs.get(item.songId)
      if (!song) return []
      return songSlides(song, item.id)
    }
    case 'pptx': {
      const info = ctx.pptx.get(item.path)
      if (!info) return []
      return info.slides.map((s, i) => ({
        id: `${item.id}:${i}`,
        label: `Folie ${i + 1}`,
        content: { kind: 'image', path: s.image },
        notes: s.notes
      }))
    }
    case 'media':
      return [
        {
          id: `${item.id}:0`,
          label: isVideo(item.path) ? 'Video' : 'Bild',
          content: isVideo(item.path)
            ? { kind: 'video', path: item.path, loop: item.loop }
            : { kind: 'image', path: item.path },
          notes: ''
        }
      ]
    case 'text':
      return item.slides.map((s, i) => ({
        id: `${item.id}:${i}`,
        label: `Text ${i + 1}`,
        content: { kind: 'text', text: s.text },
        notes: s.notes
      }))
    case 'bible':
      return item.slides.map((s, i) => ({
        id: `${item.id}:${i}`,
        label: s.caption || `Vers ${i + 1}`,
        group: 'Bibel',
        content: { kind: 'text', text: s.text, caption: s.caption },
        notes: ''
      }))
    case 'sheet': {
      const book = ctx.sheets?.get(item.bookId)
      if (!book) return []
      const lines = sheetLines(book, item.songId, ctx.sheetPages?.get(item.bookId))
      return sheetWindows(lines, item.maxSystems).map((w, i) => ({
        id: `${item.id}:${i}`,
        label: w.count > 1 ? `Zeile ${w.start + 1}–${w.start + w.count}` : `Zeile ${w.start + 1}`,
        group: 'Noten',
        content: { kind: 'sheet', lines, start: w.start, count: w.count },
        notes: ''
      }))
    }
    case 'scene':
      return [{ id: `${item.id}:0`, label: 'Szene', content: { kind: 'blank' }, notes: '' }]
    case 'header':
      return []
  }
}

export function slideText(s: Slide | undefined): string {
  if (!s) return ''
  if (s.content.kind === 'sheet') return `[Noten · ${s.label}]`
  if (s.content.kind === 'text') return s.content.caption ? `${s.content.text}\n— ${s.content.caption}` : s.content.text
  return `[${s.label}]`
}

export function fileName(p: string): string {
  return p.split(/[\\/]/).pop() ?? p
}

export function baseName(p: string): string {
  return fileName(p).replace(/\.[^.]+$/, '')
}
