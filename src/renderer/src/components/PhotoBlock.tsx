import type React from 'react'
// Darstellung des gesendeten Kamera-Fotos (OBS-Link /obs/foto und Szenen-Ebene „Kamera-Foto“)
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PhotoState } from '@shared/types'
import { usePhotoState } from '../lib/photo'

function url(base: string, u: string): string {
  return /^(https?:|data:|blob:|file:)/.test(u) ? u : base + u
}

export function PhotoBlock({ base, override }: { base: string; override?: PhotoState | null }) {
  const live = usePhotoState()
  const st = override ?? live
  const [shown, setShown] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [ar, setAr] = useState(2)
  // Ohne Serveradresse (Steuerfenster beim Start) noch nichts laden
  const src = st?.visible && st.url && (base || /^https?:/.test(st.url)) ? url(base, st.url) : null

  // Neues Foto erst einblenden, wenn es geladen ist
  useEffect(() => {
    if (!src) {
      setShown(null)
      return
    }
    setReady(false)
    const img = new Image()
    img.onload = () => {
      setAr(img.naturalWidth / img.naturalHeight || 2)
      setShown(src)
      requestAnimationFrame(() => setReady(true))
    }
    img.src = src
  }, [src])

  if (!st || !shown) return null
  const cfg = st.config
  if (cfg.display === 'pan') {
    return <PanView src={shown} ar={ar} seconds={cfg.panSeconds} ready={ready} />
  }
  return <img className="photo-img" src={shown} style={{ objectFit: cfg.display, opacity: ready ? 1 : 0 }} draggable={false} />
}

/** 360°-Panorama: Bild läuft endlos waagerecht durch (nahtlos bei 360°-Aufnahmen) */
function PanView({ src, ar, seconds, ready }: { src: string; ar: number; seconds: number; ready: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [h, setH] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = (): void => setH(el.clientHeight)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div
      ref={ref}
      className="photo-pan"
      style={
        {
          backgroundImage: `url("${src}")`,
          animationDuration: `${Math.max(5, seconds)}s`,
          opacity: ready ? 1 : 0,
          '--pan-w': `${Math.round(h * ar)}px`
        } as React.CSSProperties
      }
    />
  )
}
