import { useEffect, useMemo, useState } from 'react'
import { liveItem, useStore } from '../store'
import { OutputView } from './OutputView'
import { getBase } from '../lib/media'
import { localFrame, thumbLayers, useMediaVersion } from './SlideThumb'
import type { Slide } from '@shared/types'
import { CountdownBox } from './CountdownBox'

export function LivePanel() {
  const store = useStore()
  const { liveFrame, command, scenes, activeSceneId, setScene, blackout, hideContent, hideMedia, live, message, setMessage } = store
  const item = liveItem(store)
  const slides = useMemo(() => store.slidesFor(item), [item, store.songs, store.pptx])
  const current = live ? slides[live.index] : undefined

  // Nächste Folie, auch im nächsten Element
  const next = useMemo((): Slide | undefined => {
    if (!item || !live) return undefined
    if (slides[live.index + 1]) return slides[live.index + 1]
    const playable = store.event?.items.filter((i) => i.type !== 'header') ?? []
    const pi = playable.findIndex((i) => i.id === item.id)
    for (let k = pi + 1; k < playable.length; k++) {
      const s = store.slidesFor(playable[k])[0]
      if (s) return s
    }
    return undefined
  }, [item, live, slides, store.event, store.songs, store.pptx])

  const scene = scenes.find((s) => s.id === activeSceneId)
  const nextPath = next && (next.content.kind === 'image' || next.content.kind === 'video') ? next.content.path : undefined
  const v = useMediaVersion([nextPath])
  const nextFrame = useMemo(() => (next ? localFrame(next.content, thumbLayers(scene), next.id) : null), [next, scene, v])
  const notes = [item?.notes, current?.notes].filter(Boolean).join('\n\n')

  return (
    <aside className="panel live-panel">
      <div className="live-title">
        <span className="live-dot" /> LIVE
        <span className="live-pos">{item ? `${item.title} · ${(live?.index ?? 0) + 1}/${slides.length}` : 'nichts aktiv'}</span>
      </div>
      <div className="live-preview">{liveFrame && <OutputView frame={liveFrame} base={getBase()} preview />}</div>

      <div className="live-controls">
        <button className="big" onClick={() => command('prev')} title="Zurück (←)">◀ Zurück</button>
        <button className="big primary" onClick={() => command('next')} title="Weiter (→ / Leertaste)">Weiter ▶</button>
      </div>
      <div className="live-toggles">
        <button className={hideContent ? 'active warn' : ''} onClick={() => command('clear')} title="Text/Folie ausblenden (C)">Text aus</button>
        <button className={hideMedia ? 'active warn' : ''} onClick={() => command('hideMedia')} title="Hintergründe/Medien ausblenden (M)">Medien aus</button>
        <button className={blackout ? 'active danger' : ''} onClick={() => command('black')} title="Schwarzbild (B)">Schwarz</button>
        <button onClick={() => command('clearAll')} title="Alles leeren (Esc)">Leeren</button>
      </div>

      <label className="inline full">
        Szene
        <select value={activeSceneId ?? ''} onChange={(e) => setScene(e.target.value || null)}>
          {scenes.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </label>

      <div className="next-box">
        <div className="box-title">Als Nächstes: {next?.label ?? '–'}</div>
        <div className="next-preview">{nextFrame && <OutputView frame={nextFrame} base={getBase()} preview />}</div>
      </div>

      <div className="notes-box">
        <div className="box-title">Notizen</div>
        <div className="notes-text">{notes || <span className="muted">Keine Notizen</span>}</div>
      </div>

      <div className="message-box">
        <div className="box-title">Nachricht an Bühnenansicht</div>
        <div className="row">
          <input value={message} placeholder="z. B. „Noch 5 Minuten“" onChange={(e) => useStore.setState({ message: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && setMessage(message)} />
          <button className="small" onClick={() => setMessage(message)}>Senden</button>
          <button className="small" onClick={() => setMessage('')}>✕</button>
        </div>
      </div>

      <CountdownBox />

      <Clock />
    </aside>
  )
}

function Clock() {
  const [now, setNow] = useState(new Date())
  const [start, setStart] = useState<number | null>(null)
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 500)
    return () => clearInterval(t)
  }, [])
  const elapsed = start ? Math.floor((now.getTime() - start) / 1000) : 0
  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0')
  const ss = String(elapsed % 60).padStart(2, '0')
  return (
    <div className="clock-row">
      <span className="clock">{now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span>
      <span className="timer">{mm}:{ss}</span>
      <button className="small" onClick={() => setStart(start ? null : Date.now())}>{start ? 'Stopp' : 'Stoppuhr'}</button>
    </div>
  )
}
