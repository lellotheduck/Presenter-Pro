// Kamera-Fotos: gespeichert in <Bibliothek>/Fotos, das aktuelle Foto geht an /obs/foto (und Szenen mit Foto-Ebene).
import { readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PhotoInfo } from '@shared/types'
import { libDir } from './library'

const IMG = /\.(jpe?g|png|webp)$/i

function stamp(d = new Date()): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`
}

export function photoPath(name: string): string {
  if (!IMG.test(name) || /[\\/]/.test(name) || name.startsWith('.')) throw new Error(`Ungültiger Dateiname: ${name}`)
  return join(libDir('photos'), name)
}

export function savePhoto(bytes: Uint8Array, ext = 'jpg'): PhotoInfo {
  let name = `Foto ${stamp()}.${ext}`
  for (let n = 2; ; n++) {
    try {
      statSync(join(libDir('photos'), name))
      name = `Foto ${stamp()} (${n}).${ext}`
    } catch {
      break
    }
  }
  writeFileSync(join(libDir('photos'), name), bytes)
  return { name, takenAt: new Date().toISOString(), size: bytes.length }
}

export function listPhotos(limit = 100): PhotoInfo[] {
  return readdirSync(libDir('photos'))
    .filter((f) => IMG.test(f) && !f.startsWith('.'))
    .map((f) => {
      const st = statSync(join(libDir('photos'), f))
      return { name: f, takenAt: st.mtime.toISOString(), size: st.size }
    })
    .sort((a, b) => b.takenAt.localeCompare(a.takenAt))
    .slice(0, limit)
}

export function deletePhoto(name: string): void {
  rmSync(photoPath(name), { force: true })
}
