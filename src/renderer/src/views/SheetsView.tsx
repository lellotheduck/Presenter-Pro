import { useEffect, useMemo, useRef, useState } from 'react'
import type { SheetBook, SheetSystem } from '@shared/types'
import { newId } from '@shared/defaults'
import { sheetLines } from '@shared/slides'
import { sheetWindows, songSystems } from '@shared/sheet'
import { useStore } from '../store'
import { dedupeSongs, ensureSheetPages, importSheet, redetectPage, replacePageSystems } from '../lib/sheetRender'
import { mediaSrc, onMediaChange, registerMedia } from '../lib/media'
import { SlideThumb } from '../components/SlideThumb'

export function SheetsView() {
  const { sheetSongs, notify, scenes, event, updateEvent, sheetBookSaved } = useStore()
  const [books, setBooks] = useState<SheetBook[]>([])
  const [book, setBook] = useState<SheetBook | null>(null)
  const [pages, setPages] = useState<Record<number, string>>({})
  const [sel, setSel] = useState<string | null>(null)
  const [busy, setBusy] = useState('')
  const [sensitivity, setSensitivity] = useState(150)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [, bump] = useState(0)
  useEffect(() => onMediaChange(() => bump((x) => x + 1)), [])

  const reload = async (): Promise<SheetBook[]> => {
    const list = await window.api!.listSheetBooks()
    setBooks(list)
    return list
  }

  const openBook = async (b: SheetBook): Promise<void> => {
    setBook(b)
    setSel(null)
    setPages({})
    const all = b.pages.map((_, i) => i)
    setBusy('Seiten werden geladen …')
    try {
      const got = await ensureSheetPages(b.id, all, setBusy)
      await registerMedia(Object.values(got))
      setPages(got)
    } finally {
      setBusy('')
    }
  }

  useEffect(() => {
    void reload().then((list) => {
      const want = sessionStorage.getItem('editSheet')
      sessionStorage.removeItem('editSheet')
      const b = list.find((x) => x.id === want) ?? list[0]
      if (b) void openBook(b)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetSongs.length])

  const update = (fn: (b: SheetBook) => SheetBook): void => {
    if (!book) return
    const next = fn(book)
    setBook(next)
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(async () => {
      const saved = await window.api!.saveSheetBook(next)
      sheetBookSaved(saved)
      setBooks((l) => l.map((x) => (x.id === saved.id ? saved : x)))
    }, 400)
  }

  const doImport = async (mode: 'single' | 'book'): Promise<void> => {
    const files = await window.api!.openFiles({ title: mode === 'single' ? 'Noten-PDF (ein Lied)' : 'Notenbuch (PDF)', extensions: ['pdf'], multi: mode === 'single' })
    if (!files.length) return
    let last: SheetBook | null = null
    try {
      for (const f of files) {
        last = await importSheet(f, mode, (m) => setBusy(`${files.length > 1 ? `${f.split(/[\\/]/).pop()}: ` : ''}${m}`))
        sheetBookSaved(last)
      }
      notify(
        mode === 'book'
          ? `Notenbuch importiert: ${last!.systems.length} Notenzeilen, ${last!.songs.length} Lied(er). Markiere bei Bedarf weitere Liedanfänge.`
          : `${files.length} Lied(er) importiert`
      )
    } catch (e) {
      notify(`Import fehlgeschlagen: ${(e as Error).message}`, 'error')
    } finally {
      setBusy('')
    }
    await reload()
    if (last) void openBook(last)
  }

  const selected = book?.systems.find((s) => s.id === sel)
  const selIndex = book && selected ? book.systems.indexOf(selected) : -1
  const songAtSel = book?.songs.find((s) => s.startSystemId === sel)

  const setSystem = (id: string, patch: Partial<SheetSystem>): void =>
    update((b) => ({ ...b, systems: b.systems.map((s) => (s.id === id ? { ...s, ...patch } : s)) }))

  const removeSystem = (id: string): void =>
    update((b) => {
      const idx = b.systems.findIndex((s) => s.id === id)
      const systems = b.systems.filter((s) => s.id !== id)
      const repl = systems[idx]?.id ?? systems[idx - 1]?.id
      return { ...b, systems, songs: dedupeSongs(b.songs.map((s) => (s.startSystemId === id ? { ...s, startSystemId: repl } : s)).filter((s) => !!s.startSystemId)) }
    })

  const mergeWithNext = (): void => {
    if (!book || !selected) return
    const next = book.systems[selIndex + 1]
    if (!next || next.page !== selected.page) return notify('Nur Zeilen auf derselben Seite lassen sich verbinden.', 'error')
    const y = Math.min(selected.y, next.y)
    const bottom = Math.max(selected.y + selected.h, next.y + next.h)
    const x = Math.min(selected.x, next.x)
    const right = Math.max(selected.x + selected.w, next.x + next.w)
    update((b) => ({
      ...b,
      systems: b.systems.filter((s) => s.id !== next.id).map((s) => (s.id === selected.id ? { ...s, x, y, w: right - x, h: bottom - y } : s)),
      songs: dedupeSongs(b.songs.map((s) => (s.startSystemId === next.id ? { ...s, startSystemId: selected.id } : s)))
    }))
  }

  const splitSystem = (): void => {
    if (!selected) return
    const half = selected.h / 2
    const second: SheetSystem = { ...selected, id: newId('z'), y: selected.y + half, h: half }
    update((b) => {
      const systems = [...b.systems]
      systems.splice(selIndex, 1, { ...selected, h: half }, second)
      return { ...b, systems }
    })
  }

  const addSystem = (page: number): void => {
    const sys: SheetSystem = { id: newId('z'), page, x: 0.05, y: 0.4, w: 0.9, h: 0.15 }
    update((b) => ({ ...b, systems: [...b.systems, sys].sort((a, c) => a.page - c.page || a.y - c.y) }))
    setSel(sys.id)
  }

  const toggleSongStart = (): void => {
    if (!book || !selected) return
    if (songAtSel) {
      if (book.systems[0]?.id === selected.id) return notify('Die erste Zeile ist immer ein Liedanfang.', 'error')
      update((b) => ({ ...b, songs: b.songs.filter((s) => s.id !== songAtSel.id) }))
    } else {
      update((b) => ({ ...b, songs: [...b.songs, { id: newId('l'), title: `Lied ${b.songs.length + 1}`, startSystemId: selected.id }] }))
    }
  }

  const redetect = async (page: number): Promise<void> => {
    if (!book) return
    setBusy(`Seite ${page + 1} wird neu erkannt …`)
    try {
      const next = await redetectPage(book, page, sensitivity)
      update(() => next)
    } finally {
      setBusy('')
    }
  }

  const clearPage = (page: number): void => update((b) => replacePageSystems(b, page, []))

  const addToEvent = (songId: string, title: string): void => {
    if (!book || !event) return notify('Kein Ereignis geöffnet.', 'error')
    updateEvent((e) => ({
      ...e,
      items: [...e.items, { id: newId('i'), type: 'sheet', title, notes: '', bookId: book.id, songId, maxSystems: 0, sceneId: scenes.some((s) => s.id === 'noten') ? 'noten' : undefined }]
    }))
    notify(`„${title}“ zu „${event.name}“ hinzugefügt`)
  }

  const deleteBook = async (): Promise<void> => {
    if (!book || !confirm(`„${book.name}“ mit allen Liedern löschen?`)) return
    await window.api!.deleteSheetBook(book.id)
    setBook(null)
    await useStore.getState().refreshLibrary()
    const list = await reload()
    if (list[0]) void openBook(list[0])
  }

  // Liedanfänge in Lesereihenfolge
  const orderedSongs = useMemo(() => {
    if (!book) return []
    return [...book.songs]
      .map((s) => ({ ...s, idx: book.systems.findIndex((x) => x.id === s.startSystemId) }))
      .filter((s) => s.idx >= 0)
      .sort((a, b) => a.idx - b.idx)
  }, [book])

  const noten = scenes.find((s) => s.id === 'noten')

  return (
    <div className="sheets-view">
      <aside className="panel sheet-books">
        <div className="panel-head"><strong>Noten</strong></div>
        <div className="row gap wrap pad">
          <button className="small" onClick={() => void doImport('single')} disabled={!!busy}>PDF als Lied …</button>
          <button className="small" onClick={() => void doImport('book')} disabled={!!busy}>Notenbuch …</button>
        </div>
        <div className="list">
          {books.map((b) => (
            <div key={b.id}>
              <button className={`list-row ${book?.id === b.id ? 'selected' : ''}`} onClick={() => void openBook(b)}>
                <strong>{b.name}</strong>
                <span className="muted">{b.songs.length > 1 ? `${b.songs.length} Lieder` : `${b.systems.length} Zeilen`}</span>
              </button>
            </div>
          ))}
          {!books.length && <p className="empty">Noch keine Noten. Importiere eine PDF als einzelnes Lied oder ein ganzes Notenbuch.</p>}
        </div>
        <p className="hint pad">
          Die Notenzeilen werden automatisch erkannt. Auf dem Beamer stehen so viele Zeilen, wie gut lesbar passen; bei „Weiter“ rollen die Noten um eine Zeile weiter.
        </p>
      </aside>

      <section className="panel sheet-pages">
        {busy && <div className="busy sticky">⏳ {busy}</div>}
        {book ? (
          <>
            <div className="row gap sheet-toolbar">
              <input className="title-input" value={book.name} onChange={(e) => update((b) => ({ ...b, name: e.target.value }))} />
              <label className="inline" title="Wie dunkel ein Punkt sein muss, um als Note zu zählen (für blasse Scans erhöhen)">
                Empfindlichkeit
                <input type="range" min={90} max={220} value={sensitivity} onChange={(e) => setSensitivity(Number(e.target.value))} />
              </label>
              <button className="small danger-text" onClick={() => void deleteBook()}>Löschen</button>
            </div>
            {book.pages.map((p, pi) => (
              <div key={pi} className="sheet-page-wrap">
                <div className="row gap page-head">
                  <span className="muted">Seite {pi + 1}</span>
                  <span className="spacer" />
                  <button className="small" onClick={() => void redetect(pi)}>Neu erkennen</button>
                  <button className="small" onClick={() => addSystem(pi)}>＋ Zeile</button>
                  <button className="small" onClick={() => clearPage(pi)} title="Seite überspringen (z. B. Inhaltsverzeichnis)">Seite leeren</button>
                </div>
                <PageEditor
                  page={pi}
                  aspect={p.w / p.h}
                  src={mediaSrc(pages[pi])}
                  systems={book.systems.filter((s) => s.page === pi)}
                  indexOf={(id) => book.systems.findIndex((s) => s.id === id)}
                  songTitle={(id) => book.songs.find((s) => s.startSystemId === id)?.title}
                  selected={sel}
                  onSelect={setSel}
                  onChange={setSystem}
                />
              </div>
            ))}
          </>
        ) : (
          <p className="empty center">Wähle links Noten oder importiere eine PDF.</p>
        )}
      </section>

      <aside className="panel sheet-side">
        {book && selected && (
          <div className="card-lite">
            <div className="box-title">Notenzeile {selIndex + 1}</div>
            <button className={songAtSel ? 'active' : 'primary'} onClick={toggleSongStart}>
              {songAtSel ? '♪ Liedanfang entfernen' : '♪ Hier beginnt ein Lied'}
            </button>
            <div className="row gap wrap">
              <button className="small" onClick={mergeWithNext}>Mit nächster verbinden</button>
              <button className="small" onClick={splitSystem}>Teilen</button>
              <button className="small danger-text" onClick={() => removeSystem(selected.id)}>Löschen</button>
            </div>
            <p className="hint">Ränder der Zeile mit der Maus ziehen, um den Ausschnitt anzupassen.</p>
          </div>
        )}
        {book && (
          <>
            <div className="box-title">Lieder in „{book.name}“</div>
            <div className="sheet-songs">
              {orderedSongs.map((s) => {
                const lines = sheetLines(book, s.id, pages)
                const win = sheetWindows(lines)[0]
                return (
                  <div key={s.id} className={`sheet-song ${sel === s.startSystemId ? 'selected' : ''}`}>
                    <input value={s.title} onChange={(e) => update((b) => ({ ...b, songs: b.songs.map((x) => (x.id === s.id ? { ...x, title: e.target.value } : x)) }))} />
                    <div className="muted small-text">
                      Zeile {s.idx + 1} · {songSystems(book, s.id).length} Notenzeilen
                    </div>
                    {win && (
                      <div onClick={() => setSel(s.startSystemId)}>
                        <SlideThumb slide={{ id: `pv:${s.id}`, label: s.title, group: 'Noten', content: { kind: 'sheet', lines, start: win.start, count: win.count }, notes: '' }} scene={noten} index={0} fullScene />
                      </div>
                    )}
                    <button className="small" onClick={() => addToEvent(s.id, s.title)} disabled={!event}>Zum Ablauf hinzufügen</button>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </aside>
    </div>
  )
}

type Edge = 'top' | 'bottom' | 'left' | 'right' | 'move'

function PageEditor(props: {
  page: number
  aspect: number
  src?: string
  systems: SheetSystem[]
  indexOf: (id: string) => number
  songTitle: (id: string) => string | undefined
  selected: string | null
  onSelect: (id: string) => void
  onChange: (id: string, patch: Partial<SheetSystem>) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ id: string; edge: Edge; sx: number; sy: number; orig: SheetSystem } | null>(null)
  const [preview, setPreview] = useState<Partial<SheetSystem> | null>(null)

  useEffect(() => {
    if (!drag) return
    const el = ref.current!
    const move = (e: MouseEvent): void => {
      const dx = (e.clientX - drag.sx) / el.clientWidth
      const dy = (e.clientY - drag.sy) / el.clientHeight
      const o = drag.orig
      const clamp = (v: number): number => Math.max(0, Math.min(1, v))
      let p: Partial<SheetSystem> = {}
      if (drag.edge === 'top') p = { y: clamp(Math.min(o.y + dy, o.y + o.h - 0.01)), h: Math.max(0.01, o.h - dy) }
      if (drag.edge === 'bottom') p = { h: Math.max(0.01, Math.min(1 - o.y, o.h + dy)) }
      if (drag.edge === 'left') p = { x: clamp(Math.min(o.x + dx, o.x + o.w - 0.02)), w: Math.max(0.02, o.w - dx) }
      if (drag.edge === 'right') p = { w: Math.max(0.02, Math.min(1 - o.x, o.w + dx)) }
      if (drag.edge === 'move') p = { x: clamp(Math.min(o.x + dx, 1 - o.w)), y: clamp(Math.min(o.y + dy, 1 - o.h)) }
      setPreview(p)
    }
    const up = (): void => {
      if (preview) props.onChange(drag.id, preview)
      setDrag(null)
      setPreview(null)
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    return () => {
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
    }
  }, [drag, preview, props])

  const start = (e: React.MouseEvent, s: SheetSystem, edge: Edge): void => {
    e.stopPropagation()
    e.preventDefault()
    props.onSelect(s.id)
    setDrag({ id: s.id, edge, sx: e.clientX, sy: e.clientY, orig: s })
  }

  return (
    <div ref={ref} className="sheet-page" style={{ aspectRatio: String(props.aspect) }}>
      {props.src ? <img src={props.src} draggable={false} /> : <div className="sheet-page-loading">Seite wird geladen …</div>}
      {props.systems.map((s0) => {
        const s = drag?.id === s0.id && preview ? { ...s0, ...preview } : s0
        const title = props.songTitle(s.id)
        const isSel = props.selected === s.id
        return (
          <div
            key={s.id}
            className={`sys-box ${isSel ? 'selected' : ''} ${title ? 'song-start' : ''}`}
            style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%`, width: `${s.w * 100}%`, height: `${s.h * 100}%` }}
            onMouseDown={(e) => start(e, s0, 'move')}
          >
            <span className="sys-num">{props.indexOf(s.id) + 1}</span>
            {title && <span className="sys-song">♪ {title}</span>}
            {isSel && (['top', 'bottom', 'left', 'right'] as Edge[]).map((edge) => <span key={edge} className={`sys-handle ${edge}`} onMouseDown={(e) => start(e, s0, edge)} />)}
          </div>
        )
      })}
    </div>
  )
}
