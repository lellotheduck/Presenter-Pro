import { test } from 'node:test'
import assert from 'node:assert/strict'
import { detectSystems, sheetWindows } from '../src/shared/sheet.ts'

/** Zeichnet eine künstliche Notenseite */
function page(W: number, H: number) {
  const g = new Uint8Array(W * H).fill(255)
  const rect = (x: number, y: number, w: number, h: number): void => {
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) g[yy * W + xx] = 0
  }
  const text = (x: number, y: number, w: number, h: number): void => {
    for (let xx = x; xx < x + w; xx += 14) rect(xx, y, 9, h) // „Wörter“
  }
  const staff = (y: number, sp = 16): number => {
    for (let i = 0; i < 5; i++) rect(100, y + i * sp, W - 200, 2)
    rect(100, y, 3, 4 * sp + 2) // Taktstrich links
    for (let k = 0; k < 12; k++) rect(160 + k * 120, y + 10, 14, 12) // Notenköpfe
    return y + 4 * sp + 2
  }
  return { g, rect, text, staff }
}

test('Notenzeilen mit Akkorden darüber und Liedtext darunter', () => {
  const W = 1600
  const H = 2200
  const { g, text, staff } = page(W, H)
  text(500, 60, 600, 50) // Titel
  const tops: number[] = []
  for (let s = 0; s < 4; s++) {
    const y = 260 + s * 460
    text(150, y - 50, 300, 22) // Akkorde
    tops.push(y)
    const b = staff(y)
    text(110, b + 40, 1300, 22) // Strophe 1
    text(110, b + 75, 1300, 22) // Strophe 2
  }
  text(780, 2120, 40, 20) // Seitenzahl
  const boxes = detectSystems(g, W, H)
  assert.equal(boxes.length, 4)
  // Jede Zeile enthält Akkorde, Notenlinien und beide Textzeilen; nicht den Titel, nicht die Seitenzahl
  boxes.forEach((b, i) => {
    assert.ok(b.y <= tops[i] - 50, `Zeile ${i}: Akkorde fehlen (${b.y})`)
    assert.ok(b.y + b.h >= tops[i] + 66 + 75 + 22, `Zeile ${i}: Liedtext fehlt`)
  })
  assert.ok(boxes[0].y > 110, 'Titel darf nicht dabei sein')
  assert.ok(boxes[3].y + boxes[3].h < 2120, 'Seitenzahl darf nicht dabei sein')
})

test('Klavier: zwei verbundene Systeme sind eine Notenzeile', () => {
  const W = 1400
  const H = 1400
  const { g, rect, staff } = page(W, H)
  for (let s = 0; s < 3; s++) {
    const y = 150 + s * 400
    const b1 = staff(y)
    const y2 = b1 + 60
    staff(y2)
    rect(100, b1, 3, y2 - b1) // Klammer/Taktstrich verbindet beide Systeme
  }
  assert.equal(detectSystems(g, W, H).length, 3)
})

test('Seite ohne Noten', () => {
  const { g, text } = page(800, 1000)
  text(100, 100, 500, 30)
  assert.equal(detectSystems(g, 800, 1000).length, 0)
})

test('Rollende Fenster: oben fällt eine Zeile weg, unten kommt eine dazu', () => {
  // 6 gleich hohe, flache Zeilen: 3 passen gleichzeitig
  const lines = Array.from({ length: 6 }, () => ({ w: 0.9, h: 0.1, ar: 0.707 }))
  const win = sheetWindows(lines)
  assert.deepEqual(win.map((w) => w.start), [0, 1, 2, 3])
  assert.ok(win.every((w) => w.count === 3))
  assert.equal(win[win.length - 1].start + win[win.length - 1].count, 6)
  // Begrenzung auf 2 Zeilen
  assert.ok(sheetWindows(lines, 2).every((w) => w.count === 2))
  // komplexe (hohe) Zeilen: weniger pro Folie
  const tall = Array.from({ length: 4 }, () => ({ w: 0.9, h: 0.3, ar: 0.707 }))
  assert.ok(sheetWindows(tall)[0].count < 3)
})
