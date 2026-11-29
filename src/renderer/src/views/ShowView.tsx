import { useEffect, useMemo, useState } from 'react'
import type { EventItem, ShowEvent } from '@shared/types'
import { newId } from '@shared/defaults'
import { baseName, IMAGE_EXT, VIDEO_EXTS } from '@shared/slides'
import { selectedItem, useStore } from '../store'
import { SlideThumb } from '../components/SlideThumb'
import { LivePanel } from '../components/LivePanel'
import { SongPicker } from '../components/SongPicker'
import { Modal, PromptModal } from '../components/Modal'
import { BibleModal } from '../components/BibleModal'
import { SheetPicker } from '../components/SheetPicker'

const ICONS: Record<EventItem['type'], string> = { song: '♪', pptx: '▤', media: '▣', text: '¶', bible: '✝', sheet: '𝄞', scene: '▦', header: '—' }

export function ShowView() {
  return (
    <div className="show-view">
      <EventPanel />
      <SlidesPanel />
      <LivePanel />
    </div>
  )
}

// ------------------------------------------------------------------ linke Spalte: Ereignisse + Ablauf

function EventPanel() {
  const { eventsList, event, openEvent, updateEvent, selectedItemId, selectItem, live, notify } = useStore()
  const [prompt, setPrompt] = useState<null | 'new' | 'rename' | 'header'>(null)
  const [picker, setPicker] = useState(false)
  const [textEdit, setTextEdit] = useState(false)
  const [bibleAdd, setBibleAdd] = useState(false)
  const [sheetAdd, setSheetAdd] = useState(false)
  const [dragId, setDragId] = useState<string | null>(null)
  const [missing, setMissing] = useState<Record<string, boolean>>({})

  useEffect(() => {
    const paths = (event?.items ?? []).flatMap((i) => (i.type === 'pptx' || i.type === 'media' ? [i.path] : []))
    if (paths.length) void window.api!.filesExist(paths).then(setMissing)
  }, [event?.items])

  const createEvent = async (name: string): Promise<void> => {
    const ev: ShowEvent = { id: newId('e'), name, date: new Date().toISOString().slice(0, 10), items: [], updatedAt: '' }
    await window.api!.saveEvent(ev)
    await useStore.getState().refreshLibrary()
    await openEvent(ev.id)
  }

  const removeEvent = async (): Promise<void> => {
    if (!event || !confirm(`Ereignis „${event.name}“ wirklich löschen?`)) return
    await window.api!.deleteEvent(event.id)
    await openEvent(null)
    await useStore.getState().refreshLibrary()
    const first = useStore.getState().eventsList[0]
    if (first) await openEvent(first.id)
  }

  const addItems = (items: EventItem[]): void => {
    if (!event) return notify('Bitte zuerst ein Ereignis anlegen.', 'error')
    const idx = event.items.findIndex((i) => i.id === selectedItemId)
    updateEvent((e) => {
      const list = [...e.items]
      list.splice(idx >= 0 ? idx + 1 : list.length, 0, ...items)
      return { ...e, items: list }
    })
    items.forEach((i) => void useStore.getState().ensureItemLoaded(i))
    if (items[0]) selectItem(items[0].id)
  }

  const addPptx = async (): Promise<void> => {
    const files = await window.api!.openFiles({ title: 'PowerPoint', extensions: ['pptx', 'ppt', 'odp', 'key', 'pdf'], multi: true })
    addItems(files.map((path) => ({ id: newId('i'), type: 'pptx', title: baseName(path), notes: '', path })))
  }
  const addMedia = async (): Promise<void> => {
    const files = await window.api!.openFiles({ title: 'Bild oder Video', extensions: [...IMAGE_EXT, ...VIDEO_EXTS], multi: true })
    addItems(files.map((path) => ({ id: newId('i'), type: 'media', title: baseName(path), notes: '', path, loop: false })))
  }
  const addScene = (): void => {
    const sc = useStore.getState().scenes[0]
    addItems([{ id: newId('i'), type: 'scene', title: `Szene: ${sc?.name ?? ''}`, notes: '', sceneId: sc?.id }])
  }

  const onDrop = (targetId: string): void => {
    if (!dragId || dragId === targetId) return
    updateEvent((e) => {
      const list = [...e.items]
      const from = list.findIndex((i) => i.id === dragId)
      const [it] = list.splice(from, 1)
      const to = list.findIndex((i) => i.id === targetId)
      list.splice(from <= to ? to + 1 : to, 0, it)
      return { ...e, items: list }
    })
    setDragId(null)
  }

  return (
    <aside className="panel event-panel">
      <div className="panel-head">
        <select value={event?.id ?? ''} onChange={(e) => void openEvent(e.target.value)} className="event-select">
          {!eventsList.length && <option value="">– kein Ereignis –</option>}
          {eventsList.map((e) => (
            <option key={e.id} value={e.id}>
              {formatDate(e.date)} · {e.name}
            </option>
          ))}
        </select>
        <button className="icon" title="Neues Ereignis" onClick={() => setPrompt('new')}>＋</button>
      </div>
      {event && (
        <div className="event-meta">
          <input type="date" value={event.date} onChange={(e) => updateEvent((ev) => ({ ...ev, date: e.target.value }))} />
          <button className="small" onClick={() => setPrompt('rename')}>Umbenennen</button>
          <button className="small danger-text" onClick={() => void removeEvent()}>Löschen</button>
        </div>
      )}

      <div className="item-list">
        {event?.items.map((it, i) => (
          <div
            key={it.id}
            className={`item-row type-${it.type} ${it.id === selectedItemId ? 'selected' : ''} ${live?.itemId === it.id ? 'live' : ''} ${dragId === it.id ? 'dragging' : ''}`}
            draggable
            onDragStart={() => setDragId(it.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => onDrop(it.id)}
            onDragEnd={() => setDragId(null)}
            onClick={() => it.type !== 'header' && selectItem(it.id)}
            onDoubleClick={() => it.type !== 'header' && useStore.getState().goLive(it.id, 0)}
          >
            {it.type === 'header' ? (
              <span className="item-header-title">{it.title}</span>
            ) : (
              <>
                <span className="item-num">{i + 1}</span>
                <span className="item-icon">{ICONS[it.type]}</span>
                <span className="item-title">{it.title}</span>
                {(it.type === 'pptx' || it.type === 'media') && missing[it.path] === false && <span className="item-warn" title="Datei nicht gefunden">⚠</span>}
                {it.notes && <span className="item-note" title={it.notes}>✎</span>}
              </>
            )}
            <button
              className="icon tiny item-del"
              title="Entfernen"
              onClick={(e) => {
                e.stopPropagation()
                updateEvent((ev) => ({ ...ev, items: ev.items.filter((x) => x.id !== it.id) }))
              }}
            >
              ✕
            </button>
          </div>
        ))}
        {event && !event.items.length && <p className="empty">Noch leer. Füge unten Lieder, PowerPoints, Bilder oder Texte hinzu.</p>}
        {!event && <p className="empty">Lege mit ＋ ein Ereignis an, z. B. „Gottesdienst“.</p>}
      </div>

      <div className="add-grid">
        <button onClick={() => setPicker(true)}>♪ Lied</button>
        <button onClick={() => void addPptx()}>▤ PowerPoint</button>
        <button onClick={() => void addMedia()}>▣ Bild/Video</button>
        <button onClick={() => setSheetAdd(true)}>𝄞 Noten</button>
        <button onClick={() => setBibleAdd(true)}>✝ Bibel</button>
        <button onClick={() => setTextEdit(true)}>¶ Text</button>
        <button onClick={addScene}>▦ Szene</button>
        <button onClick={() => setPrompt('header')}>— Abschnitt</button>
      </div>

      {prompt === 'new' && <PromptModal title="Neues Ereignis" label="Name" initial="Gottesdienst" confirm="Anlegen" onSubmit={(v) => void createEvent(v)} onClose={() => setPrompt(null)} />}
      {prompt === 'rename' && event && (
        <PromptModal title="Ereignis umbenennen" label="Name" initial={event.name} onSubmit={(v) => updateEvent((e) => ({ ...e, name: v }))} onClose={() => setPrompt(null)} />
      )}
      {prompt === 'header' && (
        <PromptModal title="Abschnitt einfügen" label="Überschrift (z. B. „Predigt“)" onSubmit={(v) => addItems([{ id: newId('i'), type: 'header', title: v, notes: '' }])} onClose={() => setPrompt(null)} />
      )}
      {picker && (
        <SongPicker
          onPick={(s) => addItems([{ id: newId('i'), type: 'song', title: s.title, notes: '', songId: s.id }])}
          onClose={() => setPicker(false)}
        />
      )}
      {sheetAdd && (
        <SheetPicker
          onPick={(x) =>
            addItems([
              {
                id: newId('i'),
                type: 'sheet',
                title: x.title,
                notes: '',
                bookId: x.bookId,
                songId: x.songId,
                maxSystems: 0,
                sceneId: useStore.getState().scenes.some((sc) => sc.id === 'noten') ? 'noten' : undefined
              }
            ])
          }
          onClose={() => setSheetAdd(false)}
        />
      )}
      {bibleAdd && <BibleModal onSave={(it) => addItems([it])} onClose={() => setBibleAdd(false)} />}
      {textEdit && (
        <TextItemModal
          onSave={(title, slides) => addItems([{ id: newId('i'), type: 'text', title, notes: '', slides }])}
          onClose={() => setTextEdit(false)}
        />
      )}
    </aside>
  )
}

function formatDate(d: string): string {
  const [y, m, day] = d.split('-')
  return y && m && day ? `${day}.${m}.${y}` : d
}

// ------------------------------------------------------------------ mittlere Spalte: Folien

function SlidesPanel() {
  const store = useStore()
  const { scenes, live, goLive, updateEvent, pptxBusy, activeSceneId } = store
  const item = selectedItem(store)
  const slides = useMemo(() => store.slidesFor(item), [item, store.songs, store.pptx])
  const [edit, setEdit] = useState(false)
  const scene = scenes.find((s) => s.id === (item?.sceneId ?? activeSceneId)) ?? scenes[0]

  const patchItem = (patch: Partial<EventItem>): void => {
    if (!item) return
    updateEvent((e) => ({ ...e, items: e.items.map((i) => (i.id === item.id ? ({ ...i, ...patch } as EventItem) : i)) }))
  }

  if (!item) return <section className="panel slides-panel"><p className="empty center">Wähle links ein Element aus dem Ablauf.</p></section>

  const busy = item.type === 'pptx' ? pptxBusy.get(item.path) : item.type === 'sheet' ? pptxBusy.get(item.id) : undefined
  const pptxError = item.type === 'pptx' ? store.pptx.get(item.path)?.error : undefined

  return (
    <section className="panel slides-panel">
      <div className="slides-head">
        <input className="title-input" value={item.title} onChange={(e) => patchItem({ title: e.target.value })} />
        <label className="inline">
          Szene
          <select value={item.sceneId ?? ''} onChange={(e) => patchItem({ sceneId: e.target.value || undefined })}>
            <option value="">{item.type === 'scene' ? '– wählen –' : '(aktuelle beibehalten)'}</option>
            {scenes.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </label>
        {item.type === 'pptx' && (
          <>
            <button className="small" onClick={() => void store.ensureItemLoaded(item, true)} title="Folien neu aus der Original-Datei erzeugen">↻ Aktualisieren</button>
            <button className="small" onClick={() => void window.api!.openInPowerPoint(item.path)} title={item.path}>In PowerPoint öffnen</button>
          </>
        )}
        {item.type === 'media' && (
          <label className="inline"><input type="checkbox" checked={item.loop} onChange={(e) => patchItem({ loop: e.target.checked })} /> Schleife</label>
        )}
        {item.type === 'song' && <button className="small" onClick={() => { useStore.setState({ view: 'songs' }); sessionStorage.setItem('editSong', item.songId) }}>Lied bearbeiten</button>}
        {item.type === 'text' && <button className="small" onClick={() => setEdit(true)}>Text bearbeiten</button>}
        {item.type === 'sheet' && (
          <label className="inline">
            Notenzeilen
            <select value={item.maxSystems} onChange={(e) => patchItem({ maxSystems: Number(e.target.value) } as Partial<EventItem>)}>
              <option value={0}>automatisch (so viele wie passen)</option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>höchstens {n}</option>
              ))}
            </select>
          </label>
        )}
        {item.type === 'sheet' && <button className="small" onClick={() => { sessionStorage.setItem('editSheet', item.bookId); useStore.setState({ view: 'sheets' }) }}>Notenzeilen bearbeiten</button>}
        {item.type === 'bible' && <button className="small" onClick={() => setEdit(true)}>Bibelstelle bearbeiten</button>}
      </div>
      {(item.type === 'pptx' || item.type === 'media') && <div className="path-line" title={item.path} onClick={() => void window.api!.showItem(item.path)}>🔗 {item.path}</div>}

      <div className="slide-grid">
        {busy && <div className="busy">⏳ {busy}</div>}
        {pptxError && <div className="error-box">{pptxError}</div>}
        {item.type === 'song' && !slides.length && <div className="error-box">Lied nicht gefunden oder ohne Text.</div>}
        {slides.map((s, i) => (
          <SlideThumb key={s.id} slide={s} scene={scene} index={i} live={live?.itemId === item.id && live.index === i} onClick={() => goLive(item.id, i)} />
        ))}
      </div>

      <div className="notes-edit">
        <label>Notizen zu „{item.title}“ <span className="hint">(nur in der Bühnenansicht / im Steuerfenster sichtbar)</span></label>
        <textarea value={item.notes} placeholder="z. B. „Nach Strophe 2 Pause für Gebet“" onChange={(e) => patchItem({ notes: e.target.value })} rows={3} />
      </div>

      {edit && item.type === 'bible' && (
        <BibleModal initial={item} onSave={(it) => patchItem(it)} onClose={() => setEdit(false)} />
      )}
      {edit && item.type === 'text' && (
        <TextItemModal
          initialTitle={item.title}
          initialSlides={item.slides}
          onSave={(title, s) => patchItem({ title, slides: s } as Partial<EventItem>)}
          onClose={() => setEdit(false)}
        />
      )}
    </section>
  )
}

// ------------------------------------------------------------------ Textfolien

function TextItemModal(props: {
  initialTitle?: string
  initialSlides?: { text: string; notes: string }[]
  onSave: (title: string, slides: { text: string; notes: string }[]) => void
  onClose: () => void
}) {
  const [title, setTitle] = useState(props.initialTitle ?? 'Text')
  const toText = (s: { text: string; notes: string }[]): string =>
    s.map((x) => x.text + (x.notes ? `\n// ${x.notes.split('\n').join('\n// ')}` : '')).join('\n\n---\n\n')
  const [text, setText] = useState(toText(props.initialSlides ?? []))

  const save = (): void => {
    const slides = text
      .split(/\n\s*---\s*\n/)
      .map((block) => {
        const lines = block.split('\n')
        return {
          text: lines.filter((l) => !l.startsWith('//')).join('\n').trim(),
          notes: lines.filter((l) => l.startsWith('//')).map((l) => l.replace(/^\/\/\s?/, '')).join('\n').trim()
        }
      })
      .filter((s) => s.text)
    props.onSave(title, slides)
    props.onClose()
  }

  return (
    <Modal title="Textfolien" onClose={props.onClose} width={640}>
      <div className="form">
        <label>Titel</label>
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
        <label>Text <span className="hint">– Folien mit einer Zeile <code>---</code> trennen, Notizen mit <code>//</code> beginnen</span></label>
        <textarea className="mono" rows={14} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Willkommen!\n// Begrüßung durch Moderator\n\n---\n\nBekanntmachungen'} />
      </div>
      <div className="modal-actions">
        <span className="spacer" />
        <button onClick={props.onClose}>Abbrechen</button>
        <button className="primary" onClick={save}>Übernehmen</button>
      </div>
    </Modal>
  )
}

