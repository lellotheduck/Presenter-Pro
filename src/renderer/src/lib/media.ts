// Dateipfade → URLs des lokalen Servers (nur im Steuerfenster)
const cache = new Map<string, string>()
let base = ''
const listeners = new Set<() => void>()

export async function registerMedia(paths: string[]): Promise<void> {
  const missing = [...new Set(paths.filter((p) => p && !cache.has(p)))]
  if (!missing.length || !window.api) return
  const r = await window.api.mediaUrls(missing)
  base = r.base
  for (const [p, u] of Object.entries(r.urls)) cache.set(p, u)
  listeners.forEach((l) => l())
}

export function mediaSrc(path: string | undefined): string | undefined {
  if (!path) return undefined
  const u = cache.get(path)
  if (!u) {
    void registerMedia([path])
    return undefined
  }
  return base + u
}

export function getBase(): string {
  return base
}

export async function ensureBase(): Promise<string> {
  if (!base && window.api) base = (await window.api.mediaUrls([])).base
  return base
}

export function onMediaChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
