import { useEffect, useMemo, useReducer } from 'react'
import type { LiveFrame, Scene, SceneLayer, Slide, SlideContent } from '@shared/types'
import { OutputView } from './OutputView'
import { getBase, mediaSrc, onMediaChange, registerMedia } from '../lib/media'

export function useMediaVersion(paths: (string | undefined)[]): number {
  const [v, bump] = useReducer((x: number) => x + 1, 0)
  const key = paths.filter(Boolean).join('|')
  useEffect(() => onMediaChange(bump), [])
  useEffect(() => {
    void registerMedia(paths.filter((p): p is string => !!p))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return v
}

/** Baut ein Live-Bild lokal (für Vorschauen ohne Umweg über den Hauptprozess) */
export function localFrame(content: SlideContent, layers: SceneLayer[], key: string, extra: Partial<LiveFrame> = {}): LiveFrame {
  const resolve = (p?: string): string => (p ? (mediaSrc(p) ?? '') : '')
  return {
    sceneId: null,
    layers: layers.map(({ path, ...l }) => ({ ...l, src: path ? resolve(path) : undefined })),
    content:
      content.kind === 'sheet'
        ? { ...content, lines: content.lines.map((l) => ({ ...l, src: resolve(l.src) })) }
        : content.kind === 'image'
        ? { kind: 'image', url: resolve(content.path) }
        : content.kind === 'video'
          ? { kind: 'video', url: resolve(content.path), loop: content.loop }
          : content,
    contentKey: key,
    blackout: false,
    hideContent: false,
    hideMedia: false,
    transitionMs: 0,
    ...extra
  }
}

function contentPath(c: SlideContent): string | undefined {
  return c.kind === 'image' || c.kind === 'video' ? c.path : undefined
}
export function contentPaths(c: SlideContent): string[] {
  if (c.kind === 'sheet') return [...new Set(c.lines.map((l) => l.src).filter(Boolean))]
  const p = contentPath(c)
  return p ? [p] : []
}

/** Nur die Inhaltsebene der Szene (Position + Textstil), ohne Hintergründe – schnell für viele Kacheln */
export function thumbLayers(scene: Scene | undefined): SceneLayer[] {
  return scene?.layers.filter((l) => l.type === 'content' || l.type === 'caption') ?? []
}

export function SlideThumb(props: {
  slide: Slide
  scene?: Scene
  live?: boolean
  selected?: boolean
  index: number
  onClick?: () => void
  /** alle Ebenen der Szene zeigen (Hintergrund usw.) */
  fullScene?: boolean
}) {
  const { slide, scene } = props
  const path = contentPath(slide.content)
  const layers = props.fullScene ? (scene?.layers ?? []).filter((l) => l.type !== 'camera' && l.type !== 'web') : thumbLayers(scene)
  const v = useMediaVersion([...contentPaths(slide.content), ...layers.map((l) => l.path)])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const frame = useMemo(() => localFrame(slide.content, layers, slide.id), [slide, scene, v, props.fullScene])
  return (
    <button className={`slide-thumb ${props.live ? 'live' : ''} ${props.selected ? 'selected' : ''}`} onClick={props.onClick} title={slide.notes || slide.label}>
      <div className="thumb-media">
        {slide.content.kind === 'video' ? (
          <div className="thumb-video">🎬 {path?.split(/[\\/]/).pop()}</div>
        ) : (
          <OutputView frame={frame} base={getBase()} preview />
        )}
      </div>
      <div className="thumb-label" data-group={slide.group}>
        <span className="thumb-index">{props.index + 1}</span>
        <span className="thumb-text">{slide.label}</span>
        {slide.notes && <span className="thumb-note" title={slide.notes}>✎</span>}
      </div>
    </button>
  )
}
