// Zeichnet die per LibreOffice/Keynote erzeugte PDF-Datei Seite für Seite als PNG.
import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { PptxInfo } from '@shared/types'
import { ensureBase } from './media'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

const pending = new Map<string, Promise<PptxInfo>>()

export function loadPptxSlides(path: string, force = false, onProgress?: (msg: string) => void): Promise<PptxInfo> {
  const key = path + (force ? ':force' : '')
  if (!pending.has(key)) {
    pending.set(
      key,
      doLoad(path, force, onProgress).finally(() => pending.delete(key))
    )
  }
  return pending.get(key)!
}

async function doLoad(path: string, force: boolean, onProgress?: (msg: string) => void): Promise<PptxInfo> {
  const api = window.api!
  onProgress?.('Folien werden aus der PowerPoint-Datei erzeugt …')
  const r = await api.loadPptx(path, force)
  if (r.status === 'ready') return r.info
  if (r.status === 'error') return { path, mtimeMs: 0, slides: [], error: r.error }

  const base = await ensureBase()
  const { urls } = await api.mediaUrls([r.pdfPath])
  const data = await (await fetch(base + urls[r.pdfPath])).arrayBuffer()
  const pdf = await pdfjs.getDocument({ data }).promise
  const pngs: Uint8Array[] = []
  for (let i = 1; i <= pdf.numPages; i++) {
    onProgress?.(`Folie ${i} von ${pdf.numPages} …`)
    const page = await pdf.getPage(i)
    const vp1 = page.getViewport({ scale: 1 })
    const scale = 1920 / vp1.width
    const vp = page.getViewport({ scale })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(vp.width)
    canvas.height = Math.round(vp.height)
    await page.render({ canvas, viewport: vp }).promise
    const blob = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), 'image/png'))
    pngs.push(new Uint8Array(await blob.arrayBuffer()))
    page.cleanup()
  }
  await pdf.destroy()
  // Je nach Programm sind ausgeblendete Folien im PDF enthalten oder nicht – passende Notizen wählen
  const notes = pngs.length === r.notes.length ? r.notes : pngs.length === r.notesAll.length ? r.notesAll : r.notes
  return api.savePptx(path, r.mtimeMs, notes, pngs)
}
