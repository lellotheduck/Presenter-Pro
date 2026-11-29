// Noten-Anzeige: Notenzeilen untereinander; beim Weiterschalten rollt alles nach oben –
// oben verschwindet eine Zeile, unten erscheint die nächste.
import { useLayoutEffect, useRef, useState } from 'react'
import type { SheetLine } from '@shared/types'
import { SHEET_GAP } from '@shared/sheet'

function url(base: string, u: string): string {
  return /^(https?:|data:|blob:|file:)/.test(u) ? u : base + u
}

export function SheetStrip({ lines, start, count, base, ms = 450 }: { lines: SheetLine[]; start: number; count: number; base: string; ms?: number }) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 1920, h: 1080 })
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const update = (): void => setSize({ w: el.clientWidth || 1920, h: el.clientHeight || 1080 })
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  if (!lines.length) return <div ref={box} className="sheet-strip" />

  // Einheitliche Skalierung: breiteste Zeile füllt die Breite
  const maxW = Math.max(...lines.map((l) => l.w * l.ar))
  let unit = size.w / maxW
  const gap = size.h * SHEET_GAP
  const end = Math.min(lines.length, start + count)
  const windowH = lines.slice(start, end).reduce((a, l) => a + l.h * unit, 0) + gap * (end - start - 1)
  // passt das Fenster nicht in die Höhe, verkleinern
  if (windowH > size.h) unit *= size.h / windowH
  const heights = lines.map((l) => l.h * unit)
  const tops: number[] = []
  let y = 0
  for (const h of heights) {
    tops.push(y)
    y += h + gap
  }
  const visibleH = heights.slice(start, end).reduce((a, h) => a + h, 0) + gap * (end - start - 1)
  const offset = (size.h - visibleH) / 2 - tops[start]
  const contentW = maxW * unit
  const left0 = (size.w - contentW) / 2
  const t = `${ms}ms cubic-bezier(.4,0,.2,1)`

  return (
    <div ref={box} className="sheet-strip">
      <div className="sheet-track" style={{ transform: `translateY(${offset}px)`, transition: `transform ${t}` }}>
        {lines.map((l, i) => {
          const visible = i >= start && i < end
          const w = l.w * l.ar * unit
          return (
            <div
              key={i}
              className="sheet-line"
              style={{
                top: tops[i],
                left: left0,
                width: w,
                height: heights[i],
                opacity: visible ? 1 : 0,
                transition: `opacity ${t}, top ${t}, width ${t}, height ${t}, left ${t}`
              }}
            >
              {l.src && (
                <img
                  src={url(base, l.src)}
                  draggable={false}
                  style={{ position: 'absolute', width: l.ar * unit, height: unit, left: -l.x * l.ar * unit, top: -l.y * unit, maxWidth: 'none', transition: `all ${t}` }}
                />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
