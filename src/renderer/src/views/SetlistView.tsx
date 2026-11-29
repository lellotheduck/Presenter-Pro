import { useEffect, useMemo, useState } from 'react'
import type { Setlist } from '@shared/types'
import { newId } from '@shared/defaults'
import { songSlides } from '@shared/slides'
import { useStore } from '../store'
import { SongPicker } from '../components/SongPicker'
import { PromptModal } from '../components/Modal'
import { SlideThumb } from '../components/SlideThumb'
import { OutputView } from '../components/OutputView'
import { getBase } from '../lib/media'

/** Liederlisten: im Vorfeld zusammenstellen, im Gottesdienst nacheinander abspielen – eigene Ausgabe für OBS */
export function SetlistView() {
  const store = useStore()
  const { setlists, setlist, openSetlist, updateSetlist, listPos, listHidden, listGo, listCommand, listFrame, songs, songsList, scenes, settings, notify, event, updateEvent } = store
  const [prompt, setPrompt] = useState<null | 'new' | 'rename'>(null)
  const [picker, setPicker] = useState(false)
  const [sel, setSel] = useState<number | null>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const [port, setPort] = useState(5055)
  const [lan, setLan] = useState<string | null>(null)

  useEffect(() => {
    void window.api!.serverInfo().then((i) => {
      setPort(i.port)
      setLan(i.addresses.find((a) => a !== '127.0.0.1') ?? null)
    })
    if (!setlist && setlists[0]) void openSetlist(setlists[0].id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const create = async (name: string): Promise<void> => {
    const l: Setlist = { id: newId('sl'), name, date: new Date().toISOString().slice(0, 10), entries: [], updatedAt: '' }
    await window.api!.saveSetlist(l)
    useStore.setState({ setlists: await window.api!.listSetlists() })
    await openSetlist(l.id)
  }

  const remove = async (): Promise<void> => {
    if (!setlist || !confirm(`Liederliste „${setlist.name}“ löschen? Die Lieder selbst bleiben erhalten.`)) return
    await window.api!.deleteSetlist(setlist.id)
    const lists = await window.api!.listSetlists()
    useStore.setState({ setlists: lists, setlist: null, listPos: null })
    if (lists[0]) await openSetlist(lists[0].id)
    else useStore.getState().pushList()
  }

  const addSong = (songId: string): void => {
    const entry = { id: newId('e'), songId }
    updateSetlist((l) => ({ ...l, entries: [...l.entries, entry] }))
    void store.ensureItemLoaded({ id: entry.id, type: 'song', title: '', notes: '', songId })
  }

  const move = (from: number, to: number): void => {
    if (from === to) return
    updateSetlist((l) => {
      const e = [...l.entries]
      const [x] = e.splice(from, 1)
      e.splice(to, 0, x)
      return { ...l, entries: e }
    })
    // Live-Position mitführen
    if (listPos) {
      let p = listPos.entry
      if (p === from) p = to
      else if (from < p && to >= p) p--
      else if (from > p && to <= p) p++
      useStore.setState({ listPos: { ...listPos, entry: p } })
    }
  }

  const toEvent = (): void => {
    if (!setlist || !event) return notify('Kein Ereignis geöffnet.', 'error')
    updateEvent((e) => ({
      ...e,
      items: [
        ...e.items,
        { id: newId('i'), type: 'header', title: setlist.name, notes: '' },
        ...setlist.entries.map((x) => ({ id: newId('i'), type: 'song' as const, title: songs.get(x.songId)?.title ?? x.songId, notes: '', songId: x.songId }))
      ]
    }))
    notify(`${setlist.entries.length} Lieder in „${event.name}“ übernommen`)
  }

  const showIdx = sel ?? listPos?.entry ?? 0
  const showEntry = setlist?.entries[showIdx]
  const showSong = showEntry ? songs.get(showEntry.songId) : undefined
  const slides = useMemo(() => (showSong && showEntry ? songSlides(showSong, showEntry.id) : []), [showSong, showEntry])
  const scene = scenes.find((s) => s.id === (settings?.obsBlocks.liederliste?.sceneId || 'bauchbinde')) ?? scenes[0]
  const link = `http://127.0.0.1:${port}/obs/liederliste`
  const liveSong = setlist && listPos ? songs.get(setlist.entries[listPos.entry]?.songId) : undefined
  const nr = (songId: string): string => songsList.find((s) => s.id === songId)?.songbooks.map((b) => `${b.name} ${b.entry}`.trim()).join(', ') ?? ''

  return (
    <div className="setlist-view">
      <aside className="panel sl-lists">
        <div className="panel-head">
          <strong>Liederlisten</strong>
          <span className="spacer" />
          <button className="icon" title="Neue Liederliste" onClick={() => setPrompt('new')}>＋</button>
        </div>
        <div className="list">
          {setlists.map((l) => (
            <button key={l.id} className={`list-row ${setlist?.id === l.id ? 'selected' : ''}`} onClick={() => void openSetlist(l.id)}>
              <strong>{l.name}</strong>
              <span className="muted">{l.count} Lieder</span>
            </button>
          ))}
          {!setlists.length && <p className="empty">Noch keine Liederliste. Lege mit ＋ eine an, z. B. „Lobpreis 7.12.“</p>}
        </div>
        <p className="hint pad">
          Liederlisten stellst du im Vorfeld zusammen. Beim Abspielen laufen sie auf einer <b>eigenen Ausgabe</b> – unabhängig vom Ablauf.
        </p>
      </aside>

      <section className="panel sl-edit">
        {setlist ? (
          <>
            <div className="row gap sl-head">
              <input className="title-input" value={setlist.name} onChange={(e) => updateSetlist((l) => ({ ...l, name: e.target.value }))} />
              <input type="date" value={setlist.date} onChange={(e) => updateSetlist((l) => ({ ...l, date: e.target.value }))} />
              <button className="small danger-text" onClick={() => void remove()}>Löschen</button>
            </div>
            <div className="sl-entries">
              {setlist.entries.map((e, i) => {
                const song = songs.get(e.songId)
                const isLive = listPos?.entry === i && !listHidden
                return (
                  <div
                    key={e.id}
                    className={`sl-entry ${showIdx === i ? 'selected' : ''} ${isLive ? 'live' : ''} ${drag === i ? 'dragging' : ''}`}
                    draggable
                    onDragStart={() => setDrag(i)}
                    onDragOver={(ev) => ev.preventDefault()}
                    onDrop={() => {
                      if (drag !== null) move(drag, i)
                      setDrag(null)
                    }}
                    onDragEnd={() => setDrag(null)}
                    onClick={() => setSel(i)}
                    onDoubleClick={() => listGo(i, 0)}
                  >
                    <span className="sl-num">{i + 1}</span>
                    <span className="grow">
                      <strong>{song?.title ?? 'Lied nicht gefunden'}</strong>
                      <span className="muted small-text">{nr(e.songId) || song?.sections[0]?.slides[0]?.split('\n')[0] || ''}</span>
                    </span>
                    {isLive && <span className="badge live">LIVE</span>}
                    <button className="icon tiny" title="Starten" onClick={(ev) => { ev.stopPropagation(); listGo(i, 0) }}>▶</button>
                    <button
                      className="icon tiny"
                      title="Aus der Liste entfernen"
                      onClick={(ev) => {
                        ev.stopPropagation()
                        updateSetlist((l) => ({ ...l, entries: l.entries.filter((x) => x.id !== e.id) }))
                        if (listPos && listPos.entry >= i) useStore.setState({ listPos: listPos.entry === i ? null : { ...listPos, entry: listPos.entry - 1 } })
                      }}
                    >
                      ✕
                    </button>
                  </div>
                )
              })}
              {!setlist.entries.length && <p className="empty">Noch leer – füge Lieder hinzu.</p>}
            </div>
            <div className="row gap pad">
              <button className="primary" onClick={() => setPicker(true)}>＋ Lied hinzufügen</button>
              <span className="spacer" />
              <button className="small" onClick={toEvent} disabled={!event || !setlist.entries.length} title="Alle Lieder als Elemente in den aktuellen Ablauf übernehmen">
                In den Ablauf übernehmen
              </button>
            </div>
          </>
        ) : (
          <p className="empty center">Wähle links eine Liederliste oder lege eine neue an.</p>
        )}
      </section>

      <aside className="panel sl-player">
        <div className="live-title">
          <span className="live-dot" /> LIEDERLISTE
          <span className="live-pos">{liveSong && listPos ? `${liveSong.title} · ${listPos.slide + 1}` : 'nichts aktiv'}{listHidden ? ' · ausgeblendet' : ''}</span>
        </div>
        <div className="live-preview">{listFrame && <OutputView frame={listFrame} base={getBase()} preview />}</div>
        <div className="sl-controls">
          <button onClick={() => listCommand('listPrevSong')} title="Voriges Lied">⏮ Lied</button>
          <button onClick={() => listCommand('listPrev')} title="Vorige Folie (←)">◀ Folie</button>
          <button className="primary" onClick={() => listCommand('listNext')} title="Nächste Folie (→ / Leertaste)">Folie ▶</button>
          <button onClick={() => listCommand('listNextSong')} title="Nächstes Lied">Lied ⏭</button>
        </div>
        <button className={listHidden ? 'active warn' : ''} onClick={() => listCommand('listClear')}>{listHidden ? 'Ausgeblendet – wieder einblenden' : 'Text ausblenden'}</button>

        {showSong && (
          <>
            <div className="box-title">{showIdx + 1}. {showSong.title}</div>
            <div className="sl-slides">
              {slides.map((s, i) => (
                <SlideThumb key={s.id} slide={s} scene={scene} index={i} live={listPos?.entry === showIdx && listPos.slide === i && !listHidden} onClick={() => listGo(showIdx, i)} />
              ))}
            </div>
          </>
        )}

        <div className="card-lite">
          <div className="box-title">Ausgabe für OBS</div>
          <div className="url-row">
            <code className="grow">{link}</code>
            <button className="small" onClick={() => { void navigator.clipboard.writeText(link); notify('Kopiert') }}>Kopieren</button>
          </div>
          {lan && <div className="muted small-text">Anderer Rechner: http://{lan}:{port}/obs/liederliste</div>}
          <p className="hint">Layout und Transparenz unter OBS-Ausgaben → „Liederliste“. Steuerung: Pfeiltasten hier, Stream Deck („Liederliste“-Tasten) oder /api/liste/weiter.</p>
        </div>
      </aside>

      {prompt === 'new' && <PromptModal title="Neue Liederliste" label="Name" initial={`Lobpreis ${new Date().toLocaleDateString('de-DE')}`} confirm="Anlegen" onSubmit={(v) => void create(v)} onClose={() => setPrompt(null)} />}
      {picker && <SongPicker keepOpen onPick={(s) => { addSong(s.id); notify(`„${s.title}“ hinzugefügt`) }} onClose={() => setPicker(false)} />}
    </div>
  )
}
