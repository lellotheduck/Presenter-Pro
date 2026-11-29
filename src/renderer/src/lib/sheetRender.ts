// Noten-PDFs: Seiten zeichnen, Notenzeilen erkennen, Seitenbilder zwischenspeichern.
import * as pdfjs from 'pdfjs-dist'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { SheetBook, SheetSystem } from '@shared/types'
import { contentBox, detectSystems } from '@shared/sheet'
import { newId } from '@shared/defaults'
import { baseName } from '@shared/slides'
import { ensureBase } from './media'
import './pptxRender' // setzt den pdf.js-Worker

const RENDER_WIDTH = 2000

async function openPdf(pdfPath: string): Promise<PDFDocumentProxy> {
  const base = await ensureBase()
  const { urls } = await window.api!.mediaUrls([pdfPath])
  const data = await (await fetch(base + urls[pdfPath])).arrayBuffer()
  return pdfjs.getDocument({ data }).promise
}

async function renderPage(pdf: PDFDocumentProxy, index: number): Promise<{ canvas: HTMLCanvasElement; size: { w: number; h: number } }> {
  const page = await pdf.getPage(index + 1)
  const vp1 = page.getViewport({ scale: 1 })
  const vp = page.getViewport({ scale: RENDER_WIDTH / vp1.width })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(vp.width)
  canvas.height = Math.round(vp.height)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise
  page.cleanup()
  return { canvas, size: { w: vp1.width, h: vp1.height } }
}

function toGray(canvas: HTMLCanvasElement): Uint8Array {
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
  const g = new Uint8Array(canvas.width * canvas.height)
  for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000
  return g
}

const toPng = async (c: HTMLCanvasElement): Promise<Uint8Array> =>
  new Uint8Array(await (await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'))).arrayBuffer())

/** Notenzeilen einer gezeichneten Seite (als Anteile der Seite) */
export function systemsFromCanvas(canvas: HTMLCanvasElement, page: number, sensitivity = 150): SheetSystem[] {
  const W = canvas.width
  const H = canvas.height
  const gray = toGray(canvas)
  let boxes = detectSystems(gray, W, H, sensitivity)
  if (!boxes.length) {
    const c = contentBox(gray, W, H, sensitivity)
    boxes = c ? [c] : []
  }
  return boxes.map((b) => ({ id: newId('z'), page, x: b.x / W, y: b.y / H, w: b.w / W, h: b.h / H }))
}

/** Lesezeichen der PDF → Liedanfänge (Seitenindex + Titel) */
async function outlineStarts(pdf: PDFDocumentProxy): Promise<{ title: string; page: number }[]> {
  const outline = (await pdf.getOutline().catch(() => null)) ?? []
  const out: { title: string; page: number }[] = []
  for (const item of outline) {
    try {
      const dest = typeof item.dest === 'string' ? await pdf.getDestination(item.dest) : item.dest
      if (!dest?.[0]) continue
      const page = typeof dest[0] === 'number' ? dest[0] : await pdf.getPageIndex(dest[0])
      out.push({ title: item.title.trim(), page })
    } catch {
      /* Lesezeichen ohne Ziel ignorieren */
    }
  }
  return out.sort((a, b) => a.page - b.page)
}

/**
 * Importiert eine Noten-PDF.
 * mode 'single': ein Lied; 'book': Notenbuch – Liedanfänge aus Lesezeichen, sonst später festlegen.
 */
export async function importSheet(path: string, mode: 'single' | 'book', onProgress: (msg: string) => void): Promise<SheetBook> {
  const api = window.api!
  const { id, pdfPath } = await api.importSheetPdf(path)
  const pdf = await openPdf(pdfPath)
  const pages: { w: number; h: number }[] = []
  const systems: SheetSystem[] = []
  let batch: { page: number; png: Uint8Array }[] = []
  for (let i = 0; i < pdf.numPages; i++) {
    onProgress(`Seite ${i + 1} von ${pdf.numPages}: Notenzeilen werden erkannt …`)
    const { canvas, size } = await renderPage(pdf, i)
    pages.push(size)
    systems.push(...systemsFromCanvas(canvas, i))
    batch.push({ page: i, png: await toPng(canvas) })
    if (batch.length >= 8) {
      await api.saveSheetPages(id, batch)
      batch = []
    }
  }
  if (batch.length) await api.saveSheetPages(id, batch)

  const name = baseName(path)
  let songs: SheetBook['songs'] = []
  if (mode === 'book') {
    for (const o of await outlineStarts(pdf)) {
      const first = systems.find((s) => s.page >= o.page)
      if (first && !songs.some((s) => s.startSystemId === first.id)) songs.push({ id: newId('l'), title: o.title, startSystemId: first.id })
    }
  }
  await pdf.destroy()
  if (!systems.length) throw new Error('In der PDF wurden keine Inhalte gefunden.')
  if (!songs.length || songs[0].startSystemId !== systems[0].id) {
    songs.unshift({ id: newId('l'), title: mode === 'single' ? name : songs.length ? 'Vorwort / Anfang' : name, startSystemId: systems[0].id })
  }
  const book: SheetBook = { id, name, pages, systems, songs, updatedAt: '' }
  return api.saveSheetBook(book)
}

/** Sorgt dafür, dass die Seitenbilder vorhanden sind (z. B. nach Nextcloud-Sync auf anderem Rechner) */
const pending = new Map<string, Promise<Record<number, string>>>()
export function ensureSheetPages(bookId: string, pages: number[], onProgress?: (msg: string) => void): Promise<Record<number, string>> {
  const key = `${bookId}:${pages.join(',')}`
  if (!pending.has(key)) pending.set(key, doEnsure(bookId, pages, onProgress).finally(() => pending.delete(key)))
  return pending.get(key)!
}

async function doEnsure(bookId: string, pages: number[], onProgress?: (msg: string) => void): Promise<Record<number, string>> {
  const api = window.api!
  const st = await api.sheetPageStatus(bookId, pages)
  if (!st.missing.length) return st.have
  const pdf = await openPdf(st.pdfPath)
  const entries: { page: number; png: Uint8Array }[] = []
  for (const [k, p] of st.missing.entries()) {
    onProgress?.(`Notenseite ${k + 1} von ${st.missing.length} wird vorbereitet …`)
    if (p >= pdf.numPages) continue
    entries.push({ page: p, png: await toPng((await renderPage(pdf, p)).canvas) })
  }
  await pdf.destroy()
  return { ...st.have, ...(await api.saveSheetPages(bookId, entries)) }
}

/** Erkennt die Notenzeilen einer Seite neu (z. B. mit anderer Empfindlichkeit) */
export async function redetectPage(book: SheetBook, page: number, sensitivity: number): Promise<SheetBook> {
  const pages = await ensureSheetPages(book.id, [page])
  const base = await ensureBase()
  const { urls } = await window.api!.mediaUrls([pages[page]])
  const img = new Image()
  img.src = base + urls[pages[page]]
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0)
  const fresh = systemsFromCanvas(canvas, page, sensitivity)
  return replacePageSystems(book, page, fresh)
}

/** Ersetzt die Notenzeilen einer Seite; Liedanfänge auf dieser Seite wandern auf die erste neue Zeile */
export function replacePageSystems(book: SheetBook, page: number, fresh: SheetSystem[]): SheetBook {
  const old = new Set(book.systems.filter((s) => s.page === page).map((s) => s.id))
  const systems = [...book.systems.filter((s) => s.page !== page), ...fresh].sort((a, b) => a.page - b.page || a.y - b.y)
  const fallback = (oldId: string): string => {
    if (fresh[0]) return fresh[0].id
    const idx = book.systems.findIndex((s) => s.id === oldId)
    return book.systems.slice(idx).find((s) => !old.has(s.id))?.id ?? systems[systems.length - 1]?.id ?? oldId
  }
  const songs = book.songs.map((s) => (old.has(s.startSystemId) ? { ...s, startSystemId: fallback(s.startSystemId) } : s))
  return { ...book, systems, songs: dedupeSongs(songs) }
}

export function dedupeSongs(songs: SheetBook['songs']): SheetBook['songs'] {
  const seen = new Set<string>()
  return songs.filter((s) => (seen.has(s.startSystemId) ? false : (seen.add(s.startSystemId), true)))
}
