// Rendert ein Live-Bild (Szene + Inhalt) in 1920×1080 und skaliert es in den Container.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { formatRemaining, useCountdownState, useRemaining } from '../lib/countdown'
import { SheetStrip } from './SheetStrip'
import { PhotoBlock } from './PhotoBlock'
import { sinkRef } from '../lib/audioSink'
import type { LiveFrame, ResolvedContent, ResolvedLayer, TextStyle } from '@shared/types'
import { DEFAULT_TEXT_STYLE } from '@shared/defaults'

export const W = 1920
export const H = 1080

interface Props {
  frame: LiveFrame
  base: string
  /** Vorschau im Steuerfenster: Ton aus, Kamera/Webseite nur als Platzhalter wenn gewünscht */
  preview?: boolean
  transparent?: boolean
  className?: string
}

function url(base: string, u?: string): string | undefined {
  if (!u) return undefined
  return /^(https?:|data:|blob:|file:)/.test(u) ? u : base + u
}

export function OutputView({ frame, base, preview, transparent, className }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.1)

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const update = (): void => setScale(Math.min(el.clientWidth / W, el.clientHeight / H) || 0.01)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const hasContentLayer = frame.layers.some((l) => l.type === 'content' && l.visible)
  const inlineCaption = !frame.layers.some((l) => l.type === 'caption' && l.visible)
  const bg = transparent ? 'transparent' : '#000'

  return (
    <div ref={box} className={`output-box ${className ?? ''}`} style={{ background: bg }}>
      <div
        className="output-stage"
        style={{
          width: W,
          height: H,
          transform: `translate(-50%, -50%) scale(${scale})`,
          background: bg
        }}
      >
        {frame.layers.map((l) =>
          !l.visible ? null : l.type === 'content' ? (
            frame.hideContent ? null : (
              <LayerBox key={l.id} layer={l}>
                <ContentFade content={frame.content} contentKey={frame.contentKey} style={l.style} fit={l.fit} base={base} ms={frame.transitionMs} preview={preview} inlineCaption={inlineCaption} />
              </LayerBox>
            )
          ) : l.type === 'caption' ? (
            frame.hideContent ? null : (
              <LayerBox key={l.id} layer={l}>
                <CaptionLayer frame={frame} style={l.style} base={base} />
              </LayerBox>
            )
          ) : l.type === 'countdown' ? (
            <LayerBox key={l.id} layer={l}>
              <CountdownBlock />
            </LayerBox>
          ) : l.type === 'photo' ? (
            frame.hideMedia ? null : (
              <LayerBox key={l.id} layer={l}>
                <PhotoBlock base={base} />
              </LayerBox>
            )
          ) : frame.hideMedia && l.type !== 'color' && l.type !== 'text' ? null : (
            <LayerBox key={l.id} layer={l}>
              <MediaLayer layer={l} base={base} preview={preview} />
            </LayerBox>
          )
        )}
        {!hasContentLayer && !frame.hideContent && (
          <div className="layer" style={{ inset: 0 }}>
            <ContentFade content={frame.content} contentKey={frame.contentKey} style={DEFAULT_TEXT_STYLE} fit="contain" base={base} ms={frame.transitionMs} preview={preview} inlineCaption />
          </div>
        )}
        <div className="blackout" style={{ opacity: frame.blackout ? 1 : 0, background: transparent ? 'transparent' : '#000', transitionDuration: `${frame.transitionMs}ms` }} />
      </div>
    </div>
  )
}

/** Quellenangabe (z. B. Bibelstelle) der aktuellen Folie als eigene Ebene */
function CaptionLayer({ frame, style, base }: { frame: LiveFrame; style?: TextStyle; base: string }) {
  const content = useMemo<ResolvedContent>(
    () => (frame.content.kind === 'text' && frame.content.caption ? { kind: 'text', text: frame.content.caption } : { kind: 'blank' }),
    [frame.content]
  )
  return <ContentFade content={content} contentKey={frame.contentKey} style={style} fit="contain" base={base} ms={frame.transitionMs} />
}

/** Countdown – Texte und Stil kommen aus den Countdown-Einstellungen */
export function CountdownBlock() {
  const state = useCountdownState()
  const remaining = useRemaining()
  if (!state) return null
  const cfg = state.config
  const done = remaining === 0
  if (remaining === null) return null
  const style = cfg.style
  return (
    <div className="countdown-block" style={{ padding: style.padding, background: style.boxColor || 'transparent', justifyContent: style.valign === 'top' ? 'flex-start' : style.valign === 'bottom' ? 'flex-end' : 'center', alignItems: style.align === 'left' ? 'flex-start' : style.align === 'right' ? 'flex-end' : 'center' }}>
      {!done && cfg.title && <div style={{ ...textCss(style), fontSize: cfg.titleSize, fontWeight: 500 }}>{cfg.title}</div>}
      <div style={{ ...textCss(style), fontVariantNumeric: 'tabular-nums' }}>{done ? cfg.endText : formatRemaining(remaining)}</div>
    </div>
  )
}

export function textCss(style: TextStyle): CSSProperties {
  return {
    fontFamily: style.fontFamily,
    fontSize: style.fontSize,
    fontWeight: style.fontWeight,
    fontStyle: style.italic ? 'italic' : 'normal',
    color: style.color,
    textAlign: style.align,
    lineHeight: style.lineHeight,
    textShadow: style.shadow ? '0 4px 12px rgba(0,0,0,.85), 0 0 3px rgba(0,0,0,.9)' : 'none',
    WebkitTextStroke: style.outline ? `${style.outline}px #000` : undefined,
    paintOrder: 'stroke fill',
    textTransform: style.uppercase ? 'uppercase' : 'none',
    whiteSpace: 'pre-wrap'
  }
}

function LayerBox({ layer, children }: { layer: ResolvedLayer; children: ReactNode }) {
  return (
    <div
      className="layer"
      style={{ left: `${layer.x}%`, top: `${layer.y}%`, width: `${layer.w}%`, height: `${layer.h}%`, opacity: layer.opacity }}
    >
      {children}
    </div>
  )
}

function MediaLayer({ layer, base, preview }: { layer: ResolvedLayer; base: string; preview?: boolean }) {
  const fit: CSSProperties = { width: '100%', height: '100%', objectFit: layer.fit }
  switch (layer.type) {
    case 'color':
      return <div style={{ width: '100%', height: '100%', background: layer.color || '#000' }} />
    case 'image':
      return layer.src ? <img src={url(base, layer.src)} style={fit} draggable={false} /> : null
    case 'video':
      return layer.src ? (
        <video ref={preview ? undefined : sinkRef} src={url(base, layer.src)} style={fit} autoPlay loop={layer.loop ?? true} muted={preview || layer.muted} playsInline />
      ) : null
    case 'text':
      return <TextBlock text={layer.text ?? ''} style={layer.style ?? DEFAULT_TEXT_STYLE} />
    case 'web':
      return layer.url ? <iframe src={layer.url} style={{ ...fit, border: 0, background: 'transparent' }} /> : null
    case 'camera':
      return <Camera deviceId={layer.deviceId} fit={layer.fit} />
    default:
      return null
  }
}

function Camera({ deviceId, fit }: { deviceId?: string; fit: ResolvedLayer['fit'] }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let stream: MediaStream | null = null
    let cancelled = false
    // Ohne gewählte Kamera nichts öffnen – sonst springt die Standardkamera (z. B. MacBook) an
    if (!deviceId) {
      setError('keine Kamera gewählt')
      return
    }
    setError('')
    navigator.mediaDevices
      ?.getUserMedia({ video: { deviceId: { exact: deviceId }, width: 1920, height: 1080 }, audio: false })
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop())
        stream = s
        if (ref.current) ref.current.srcObject = s
      })
      .catch((e: Error) => setError(e.message))
    return () => {
      cancelled = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [deviceId])
  if (error) return <div className="layer-error">Kamera: {error}</div>
  return <video ref={ref} autoPlay muted playsInline style={{ width: '100%', height: '100%', objectFit: fit }} />
}

interface FadeItem { key: string; content: ResolvedContent; leaving: boolean }

/** Überblendung zwischen alter und neuer Folie */
function ContentFade(props: {
  content: ResolvedContent
  contentKey: string
  style?: TextStyle
  fit: ResolvedLayer['fit']
  base: string
  ms: number
  preview?: boolean
  inlineCaption?: boolean
}) {
  const [items, setItems] = useState<FadeItem[]>([{ key: props.contentKey, content: props.content, leaving: false }])
  useEffect(() => {
    setItems((prev) => {
      if (prev[prev.length - 1]?.key === props.contentKey) {
        return prev.map((p, i) => (i === prev.length - 1 ? { ...p, content: props.content } : p))
      }
      return [...prev.filter((p) => !p.leaving).map((p) => ({ ...p, leaving: true })), { key: props.contentKey, content: props.content, leaving: false }]
    })
    const t = setTimeout(() => setItems((prev) => prev.filter((p) => !p.leaving)), props.ms + 50)
    return () => clearTimeout(t)
  }, [props.contentKey, props.content, props.ms])

  return (
    <>
      {items.map((it) => (
        <FadeIn key={it.key} leaving={it.leaving} ms={props.ms}>
          <ContentRender content={it.content} style={props.style ?? DEFAULT_TEXT_STYLE} fit={props.fit} base={props.base} preview={props.preview} inlineCaption={props.inlineCaption} />
        </FadeIn>
      ))}
    </>
  )
}

function FadeIn({ leaving, ms, children }: { leaving: boolean; ms: number; children: ReactNode }) {
  const [shown, setShown] = useState(ms <= 0)
  useEffect(() => {
    const r = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(r)
  }, [])
  return (
    <div className="fade" style={{ opacity: shown && !leaving ? 1 : 0, transition: `opacity ${ms}ms ease` }}>
      {children}
    </div>
  )
}

function ContentRender({ content, style, fit, base, preview, inlineCaption }: { content: ResolvedContent; style: TextStyle; fit: ResolvedLayer['fit']; base: string; preview?: boolean; inlineCaption?: boolean }) {
  const css: CSSProperties = { width: '100%', height: '100%', objectFit: fit }
  switch (content.kind) {
    case 'sheet':
      return <SheetStrip lines={content.lines} start={content.start} count={content.count} base={base} ms={preview ? 0 : 450} />
    case 'text':
      return <TextBlock text={content.text} style={style} caption={inlineCaption ? content.caption : undefined} />
    case 'image':
      return <img src={url(base, content.url)} style={css} draggable={false} />
    case 'video':
      return <video ref={preview ? undefined : sinkRef} src={url(base, content.url)} style={css} autoPlay loop={content.loop} muted={preview} playsInline />
    default:
      return null
  }
}

/** Text mit automatischer Verkleinerung, falls er nicht in den Bereich passt */
export function TextBlock({ text, style, caption }: { text: string; style: TextStyle; caption?: string }) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(style.fontSize)

  useLayoutEffect(() => {
    const o = outer.current
    const i = inner.current
    if (!o || !i) return
    let s = style.fontSize
    i.style.fontSize = `${s}px`
    while (s > 12 && (i.scrollHeight > o.clientHeight - style.padding * 2 + 1 || i.scrollWidth > o.clientWidth - style.padding * 2 + 1)) {
      s = Math.floor(s * 0.92)
      i.style.fontSize = `${s}px`
    }
    setSize(s)
  }, [text, style, caption])

  const shadow = style.shadow ? '0 4px 12px rgba(0,0,0,.85), 0 0 3px rgba(0,0,0,.9)' : 'none'
  return (
    <div
      ref={outer}
      className="text-block"
      style={{
        padding: style.padding,
        justifyContent: style.valign === 'top' ? 'flex-start' : style.valign === 'bottom' ? 'flex-end' : 'center',
        alignItems: style.align === 'left' ? 'flex-start' : style.align === 'right' ? 'flex-end' : 'center',
        background: style.boxColor || 'transparent'
      }}
    >
      <div
        ref={inner}
        style={{
          fontFamily: style.fontFamily,
          fontSize: size,
          fontWeight: style.fontWeight,
          color: style.color,
          textAlign: style.align,
          lineHeight: style.lineHeight,
          textShadow: shadow,
          WebkitTextStroke: style.outline ? `${style.outline}px #000` : undefined,
          paintOrder: 'stroke fill',
          textTransform: style.uppercase ? 'uppercase' : 'none',
          fontStyle: style.italic ? 'italic' : 'normal',
          whiteSpace: 'pre-wrap',
          maxWidth: '100%'
        }}
      >
        {text}
        {caption && <div style={{ fontSize: '0.6em', fontStyle: 'italic', opacity: 0.85, marginTop: '0.6em' }}>{caption}</div>}
      </div>
    </div>
  )
}
