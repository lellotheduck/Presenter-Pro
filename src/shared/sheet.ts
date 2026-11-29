// Noten: Erkennung von Notenzeilen (Systemen) auf einer Seite und Aufteilung in „rollende“ Folien.
import type { SheetBook, SheetLine, SheetSystem } from './types.ts'

export interface Box { x: number; y: number; w: number; h: number }

interface Staff { top: number; bottom: number }

/**
 * Erkennt Notenzeilen auf einem Graustufenbild (0 = schwarz, 255 = weiß).
 * Vorgehen:
 *  1. Notenlinien finden: Bildzeilen, die über einen großen Teil der Breite dunkel sind.
 *  2. Linien zu Notensystemen (5 Linien) gruppieren.
 *  3. Notensysteme, die durch einen senkrechten Strich (Taktstrich/Klammer) verbunden sind,
 *     bilden eine Notenzeile (z. B. Klavier mit zwei Systemen, Chor + Begleitung).
 *  4. Grenzen zwischen Notenzeilen in die größte weiße Lücke legen – Liedtext unter
 *     den Noten und Akkorde darüber bleiben so bei ihrer Zeile.
 * Gibt Rechtecke in Pixeln zurück. Leere Liste = keine Noten erkannt.
 */
export function detectSystems(gray: Uint8Array, W: number, H: number, threshold = 150): Box[] {
  const dark = (x: number, y: number): boolean => gray[y * W + x] < threshold

  // Dunkle Pixel pro Bildzeile und Inhaltsbreite
  const rowDark = new Uint32Array(H)
  let left = W
  let right = -1
  for (let y = 0; y < H; y++) {
    let c = 0
    const o = y * W
    for (let x = 0; x < W; x++) {
      if (gray[o + x] < threshold) {
        c++
        if (x < left) left = x
        if (x > right) right = x
      }
    }
    rowDark[y] = c
  }
  if (right < 0) return []
  const contentW = right - left + 1

  // Längste zusammenhängende dunkle Strecke pro Zeile (Notenlinien sind durchgehend)
  const isLineRow = new Uint8Array(H)
  for (let y = 0; y < H; y++) {
    if (rowDark[y] < contentW * 0.35) continue
    let run = 0
    let best = 0
    let gaps = 0
    const o = y * W
    for (let x = left; x <= right; x++) {
      if (gray[o + x] < threshold) {
        run++
        gaps = 0
      } else if (run > 0 && ++gaps <= 2) {
        run++ // kleine Lücken (Scan, Antialiasing) überbrücken
      } else {
        best = Math.max(best, run)
        run = 0
        gaps = 0
      }
    }
    best = Math.max(best, run)
    if (best >= contentW * 0.3) isLineRow[y] = 1
  }

  // Linien (zusammenhängende Linienzeilen) mit Mittelpunkt
  const lines: { top: number; bottom: number; mid: number }[] = []
  for (let y = 0; y < H; y++) {
    if (!isLineRow[y]) continue
    const top = y
    while (y + 1 < H && isLineRow[y + 1]) y++
    // sehr dicke „Linien“ (z. B. schwarze Balken, Rahmen) ignorieren
    if (y - top > H * 0.01) continue
    lines.push({ top, bottom: y, mid: (top + y) / 2 })
  }
  if (lines.length < 3) return []

  // Linienabstand schätzen: häufigster kleiner Abstand
  const gaps = lines.slice(1).map((l, i) => l.mid - lines[i].mid).sort((a, b) => a - b)
  const spacing = gaps[Math.floor(gaps.length * 0.3)] || gaps[0]

  // Linien zu Notensystemen gruppieren
  const staves: Staff[] = []
  let group = [lines[0]]
  const flush = (): void => {
    if (group.length >= 3) staves.push({ top: group[0].top, bottom: group[group.length - 1].bottom })
    group = []
  }
  for (let i = 1; i < lines.length; i++) {
    const d = lines[i].mid - lines[i - 1].mid
    if (d <= spacing * 1.6 && group.length < 6) group.push(lines[i])
    else {
      flush()
      group = [lines[i]]
    }
  }
  flush()
  if (!staves.length) return []
  const staffH = Math.max(...staves.map((s) => s.bottom - s.top))

  // Notensysteme zu Notenzeilen verbinden, wenn ein senkrechter Strich sie verbindet
  const connected = (a: Staff, b: Staff): boolean => {
    if (b.top - a.bottom > staffH * 4) return false
    for (let x = left; x <= right; x++) {
      let ok = true
      let miss = 0
      for (let y = a.bottom; y <= b.top; y++) {
        if (!dark(x, y) && ++miss > 2) {
          ok = false
          break
        }
      }
      if (ok) return true
    }
    return false
  }
  const cores: Staff[] = []
  for (const st of staves) {
    const last = cores[cores.length - 1]
    if (last && connected(last, st)) last.bottom = st.bottom
    else cores.push({ ...st })
  }

  const blank = (y: number): boolean => rowDark[y] <= Math.max(2, W * 0.002)

  // Grenzen zwischen Notenzeilen: Mitte der längsten weißen Lücke
  const splits: number[] = []
  for (let i = 0; i < cores.length - 1; i++) {
    const a = cores[i].bottom + 1
    const b = cores[i + 1].top - 1
    let bestLen = 0
    let bestMid = -1
    let runStart = -1
    for (let y = a; y <= b + 1; y++) {
      if (y <= b && blank(y)) {
        if (runStart < 0) runStart = y
      } else if (runStart >= 0) {
        const len = y - runStart
        if (len > bestLen) {
          bestLen = len
          bestMid = Math.floor((runStart + y - 1) / 2)
        }
        runStart = -1
      }
    }
    if (bestMid < 0) {
      // keine weiße Lücke: Zeile mit der wenigsten Tinte
      let min = Infinity
      for (let y = a + Math.floor((b - a) * 0.1); y <= b - Math.floor((b - a) * 0.1); y++)
        if (rowDark[y] < min) {
          min = rowDark[y]
          bestMid = y
        }
      if (bestMid < 0) bestMid = Math.floor((a + b) / 2)
    }
    splits.push(bestMid)
  }

  // Inhalt über der ersten und unter der letzten Zeile begrenzt dazunehmen
  const extend = (from: number, dir: -1 | 1, maxDist: number, maxBlank: number): number => {
    let edge = from
    let blankRun = 0
    for (let y = from + dir; y >= 0 && y < H && Math.abs(y - from) <= maxDist; y += dir) {
      if (blank(y)) {
        if (++blankRun >= maxBlank) break
      } else {
        blankRun = 0
        edge = y
      }
    }
    return edge
  }

  const boxes: Box[] = []
  for (let i = 0; i < cores.length; i++) {
    const top = i === 0 ? extend(cores[0].top, -1, staffH * 1.3, staffH * 0.6) : splits[i - 1] + 1
    const bottom = i === cores.length - 1 ? extend(cores[i].bottom, 1, staffH * 5, staffH * 0.9) : splits[i]
    // horizontale Ausdehnung innerhalb der Zeile
    let l = W
    let r = -1
    for (let y = top; y <= bottom; y++) {
      const o = y * W
      for (let x = 0; x < W; x++)
        if (gray[o + x] < threshold) {
          if (x < l) l = x
          break
        }
      for (let x = W - 1; x >= 0; x--)
        if (gray[o + x] < threshold) {
          if (x > r) r = x
          break
        }
    }
    if (r < 0) continue
    const pad = Math.round(W * 0.008)
    const padY = Math.round(staffH * 0.15)
    const y0 = Math.max(0, top - (i === 0 ? padY : 0))
    const y1 = Math.min(H - 1, bottom + (i === cores.length - 1 ? padY : 0))
    boxes.push({ x: Math.max(0, l - pad), y: y0, w: Math.min(W - 1, r + pad) - Math.max(0, l - pad) + 1, h: y1 - y0 + 1 })
  }
  return boxes
}

/** Fallback: Inhaltsbereich der ganzen Seite (wenn keine Notenlinien erkannt wurden) */
export function contentBox(gray: Uint8Array, W: number, H: number, threshold = 150): Box | null {
  let l = W
  let r = -1
  let t = H
  let b = -1
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (gray[y * W + x] < threshold) {
        if (x < l) l = x
        if (x > r) r = x
        if (y < t) t = y
        if (y > b) b = y
      }
  if (r < 0) return null
  const p = Math.round(W * 0.01)
  return { x: Math.max(0, l - p), y: Math.max(0, t - p), w: Math.min(W, r + p) - Math.max(0, l - p), h: Math.min(H, b + p) - Math.max(0, t - p) }
}

// ------------------------------------------------------------------ Lieder & Folien

/** Notenzeilen eines Liedes (vom Liedanfang bis vor das nächste Lied) */
export function songSystems(book: SheetBook, songId: string): SheetSystem[] {
  const starts = book.songs
    .map((s) => ({ id: s.id, idx: book.systems.findIndex((x) => x.id === s.startSystemId) }))
    .filter((s) => s.idx >= 0)
    .sort((a, b) => a.idx - b.idx)
  const i = starts.findIndex((s) => s.id === songId)
  if (i < 0) return []
  const end = i + 1 < starts.length ? starts[i + 1].idx : book.systems.length
  return book.systems.slice(starts[i].idx, end)
}

/** Anzeige-Fläche (Anteil der 16:9-Ausgabe) und Abstand zwischen den Zeilen */
const AREA_W = 16 * 0.96
const AREA_H = 9 * 0.94
export const SHEET_GAP = 0.025 // Anteil der Höhe

/**
 * Rollende Fenster: Folie i zeigt die Zeilen i … i+n-1, n = so viele wie lesbar passen.
 * Bei „Weiter“ fällt oben eine Zeile weg und unten kommt eine dazu.
 */
export function sheetWindows(lines: Pick<SheetLine, 'w' | 'h' | 'ar'>[], maxSystems = 0): { start: number; count: number }[] {
  const n = lines.length
  if (!n) return []
  const widths = lines.map((l) => l.w * l.ar)
  const unit = AREA_W / Math.max(...widths) // gleiche Skalierung für alle Zeilen
  const heights = lines.map((l) => l.h * unit)
  const gap = AREA_H * SHEET_GAP
  const fit = (i: number): number => {
    let sum = 0
    let k = 0
    while (i + k < n) {
      const next = sum + heights[i + k] + (k ? gap : 0)
      if (k > 0 && next > AREA_H) break
      sum = next
      k++
      if (maxSystems > 0 && k >= maxSystems) break
    }
    return Math.max(1, k)
  }
  const out: { start: number; count: number }[] = []
  for (let i = 0; i < n; i++) {
    const c = fit(i)
    out.push({ start: i, count: c })
    if (i + c >= n) break
  }
  return out
}
