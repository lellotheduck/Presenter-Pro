import { useEffect, useMemo, useState } from 'react'
import type { Song } from '@shared/types'
import { emptySong, sectionLabel, sectionsToText, SONG_TXT_TEMPLATE, songToTxt, textToSections } from '@shared/songs'
import { newId } from '@shared/defaults'
import { songSlides } from '@shared/slides'
import { useStore } from '../store'
import { matchSong } from '../components/SongPicker'
import { SlideThumb } from '../components/SlideThumb'
import { SongImportModal } from '../components/SongImportModal'
import { PromptModal } from '../components/Modal'

export function SongsView() {
  const { songsList, songSaved, notify, event, updateEvent, scenes, activeSceneId } = useStore()
  const [q, setQ] = useState('')
  const [song, setSong] = useState<Song | null>(null)
  const [text, setText] = useState('')
  const [order, setOrder] = useState('')
  const [dirty, setDirty] = useState(false)
  const [dropping, setDropping] = useState(false)
  // Liedermappen
  const [book, setBook] = useState<string>(() => localStorage.getItem('songbookFilter') ?? '')
  const [importer, setImporter] = useState<null | { folder: boolean; paths?: string[]; book?: string }>(null)
  const [renaming, setRenaming] = useState(false)
  const books = useMemo(() => {
    const m = new Map<string, number>()
    for (const s of songsList) for (const b of s.songbooks) m.set(b.name, (m.get(b.name) ?? 0) + 1)
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'de'))
  }, [songsList])
  useEffect(() => {
    try {
      localStorage.setItem('songbookFilter', book)
    } catch {
      /* egal */
    }
  }, [book])
  const entryOf = (s: { songbooks: { name: string; entry: string }[] }): string => s.songbooks.find((b) => b.name === book)?.entry ?? ''
  const list = useMemo(() => {
    const inBook = songsList.filter((s) => (book === '' ? true : book === '\u0000' ? !s.songbooks.length : s.songbooks.some((b) => b.name === book)))
    const found = inBook.filter((s) => matchSong(s, q))
    if (book && book !== '\u0000')
      found.sort((a, b) => entryOf(a).localeCompare(entryOf(b), 'de', { numeric: true }) || a.title.localeCompare(b.title, 'de'))
    return found
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songsList, q, book])

  const open = async (id: string): Promise<void> => {
    if (dirty && !confirm('Ungespeicherte Änderungen verwerfen?')) return
    const s = await window.api!.getSong(id)
    if (!s) return
    setSong(s)
    setText(sectionsToText(s.sections))
    setOrder(s.verseOrder.join(' '))
    setDirty(false)
  }

  useEffect(() => {
    const id = sessionStorage.getItem('editSong')
    sessionStorage.removeItem('editSong')
    if (id) void open(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const draft: Song | null = useMemo(
    () => (song ? { ...song, sections: textToSections(text), verseOrder: order.split(/[\s,]+/).filter(Boolean) } : null),
    [song, text, order]
  )
  const slides = useMemo(() => (draft ? songSlides(draft, 'preview') : []), [draft])
  const scene = scenes.find((s) => s.id === activeSceneId) ?? scenes[0]

  const save = async (): Promise<void> => {
    if (!draft) return
    if (!draft.title.trim()) return notify('Bitte einen Titel eingeben.', 'error')
    const saved = await window.api!.saveSong(draft)
    setSong(saved)
    setDirty(false)
    songSaved(saved)
    notify(`„${saved.title}“ gespeichert`)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault()
        void save()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const remove = async (): Promise<void> => {
    if (!song || !confirm(`„${song.title}“ wirklich löschen?`)) return
    if (song.id) await window.api!.deleteSong(song.id)
    setSong(null)
    setDirty(false)
    void useStore.getState().refreshLibrary()
  }

  const importFiles = (given?: string[], folderName?: string): void =>
    setImporter({ folder: false, paths: given, book: folderName ?? (book && book !== '\u0000' ? book : '') })

  const addToEvent = (): void => {
    if (!song?.id || !event) return notify(event ? 'Lied zuerst speichern.' : 'Kein Ereignis geöffnet.', 'error')
    updateEvent((e) => ({ ...e, items: [...e.items, { id: newId('i'), type: 'song', title: song.title, notes: '', songId: song.id }] }))
    void useStore.getState().ensureItemLoaded({ id: '', type: 'song', title: '', notes: '', songId: song.id })
    notify(`Zu „${event.name}“ hinzugefügt`)
  }

  const set = <K extends keyof Song>(k: K, v: Song[K]): void => {
    if (!song) return
    setSong({ ...song, [k]: v })
    setDirty(true)
  }

  const keys = draft?.sections.map((s) => s.key) ?? []

  return (
    <div className="songs-view">
      <aside
        className={`panel song-list ${dropping ? 'dropping' : ''}`}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault()
            setDropping(true)
          }
        }}
        onDragLeave={() => setDropping(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDropping(false)
          const all = [...e.dataTransfer.files].map((f) => window.api!.pathForFile(f))
          void (async () => {
            const paths: string[] = []
            let folder: string | undefined
            for (const p of all) {
              if (/\.(txt|xml|sng)$/i.test(p)) paths.push(p)
              else {
                // Ordner = Liedermappe
                const inside = await window.api!.songFilesIn(p).catch(() => [] as string[])
                if (inside.length) {
                  paths.push(...inside)
                  folder ??= p.split(/[\\/]/).pop()
                }
              }
            }
            if (paths.length) importFiles(paths, folder)
            else notify('Bitte TXT-, OpenLyrics- (.xml), SongBeamer-Dateien (.sng) oder einen Ordner damit ablegen.', 'error')
          })()
        }}
      >
        <div className="panel-head column">
          <select value={book} onChange={(e) => setBook(e.target.value)} className="book-select">
            <option value="">Alle Lieder ({songsList.length})</option>
            {books.map(([name, n]) => (
              <option key={name} value={name}>📁 {name} ({n})</option>
            ))}
            {books.length > 0 && <option value={'\u0000'}>Ohne Mappe ({songsList.filter((s) => !s.songbooks.length).length})</option>}
          </select>
          {book && book !== '\u0000' && (
            <div className="row gap">
              <button className="small" onClick={() => setRenaming(true)}>Mappe umbenennen</button>
              <button
                className="small danger-text"
                onClick={async () => {
                  if (!confirm(`Mappe „${book}“ auflösen? Die Lieder bleiben erhalten, nur die Zuordnung wird entfernt.`)) return
                  await window.api!.renameSongbook(book, '')
                  setBook('')
                  void useStore.getState().refreshLibrary()
                }}
              >
                Auflösen
              </button>
            </div>
          )}
          <input placeholder={book && book !== '\u0000' ? 'In der Mappe suchen (Titel, Text, Nr.) …' : 'Lieder suchen (Titel, Text, Nr.) …'} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="row gap wrap pad">
          <button className="small" onClick={() => { setSong(emptySong('')); setText('[Strophe 1]\n\n\n[Refrain]\n'); setOrder(''); setDirty(true) }}>＋ Neu</button>
          <button className="small" onClick={() => importFiles()} title="TXT (Vorlage), OpenLyrics (.xml) oder SongBeamer (.sng)">Importieren …</button>
          <button className="small" onClick={() => setImporter({ folder: true, book: book && book !== '\u0000' ? book : '' })} title="Einen ganzen Ordner mit Liedtexten als Liedermappe einlesen">📁 Liedermappe …</button>
          <button
            className="small"
            title="Leere TXT-Vorlage zum Ausfüllen speichern"
            onClick={async () => {
              const p = await window.api!.saveText({ title: 'Lied-Vorlage speichern', defaultName: 'Vorlage_Lied.txt', content: SONG_TXT_TEMPLATE })
              if (p) notify(`Vorlage gespeichert: ${p}`)
            }}
          >
            Vorlage …
          </button>
        </div>
        <div className="list">
          {list.map((s) => (
            <button key={s.id} className={`list-row ${song?.id === s.id ? 'selected' : ''}`} onClick={() => void open(s.id)}>
              <strong>{book && entryOf(s) ? <span className="song-nr">{entryOf(s)}</span> : null}{s.title}</strong>
              <span className="muted">{s.author || s.firstLine}</span>
            </button>
          ))}
          {!list.length && <p className="empty">{songsList.length ? 'Keine Treffer.' : 'Noch keine Lieder. Lege eins an, importiere TXT-Dateien nach der Vorlage oder ziehe sie einfach hierher.'}</p>}
        </div>
        <div className="muted small-text">{list.length} von {songsList.length} Liedern</div>
      </aside>

      {song ? (
        <section className="panel song-editor">
          <div className="form grid2">
            <div>
              <label>Titel</label>
              <input value={song.title} onChange={(e) => set('title', e.target.value)} />
            </div>
            <div>
              <label>Autor(en)</label>
              <input value={song.author} onChange={(e) => set('author', e.target.value)} />
            </div>
            <div>
              <label>Copyright</label>
              <input value={song.copyright} onChange={(e) => set('copyright', e.target.value)} />
            </div>
            <div>
              <label>CCLI-Nr.</label>
              <input value={song.ccli} onChange={(e) => set('ccli', e.target.value)} />
            </div>
          </div>
          <div className="form">
            <label>Liedermappen</label>
            {song.songbooks.map((b, i) => (
              <div key={i} className="row gap">
                <input className="grow" list="songbook-list" value={b.name} placeholder="Mappe" onChange={(e) => set('songbooks', song.songbooks.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                <input style={{ width: 90 }} value={b.entry} placeholder="Nr." onChange={(e) => set('songbooks', song.songbooks.map((x, j) => (j === i ? { ...x, entry: e.target.value } : x)))} />
                <button className="icon tiny" title="Aus Mappe entfernen" onClick={() => set('songbooks', song.songbooks.filter((_, j) => j !== i))}>✕</button>
              </div>
            ))}
            <div>
              <button className="small" onClick={() => set('songbooks', [...song.songbooks, { name: book && book !== '\u0000' ? book : '', entry: '' }])}>＋ In Mappe aufnehmen</button>
            </div>
            <datalist id="songbook-list">
              {books.map(([name]) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>
          <div className="form">
            <label>
              Liedtext <span className="hint">– Abschnitte mit <code>[Strophe 1]</code>, <code>[Refrain]</code>, <code>[Bridge]</code> … ; Leerzeile = neue Folie</span>
            </label>
            <textarea className="mono song-text" value={text} onChange={(e) => { setText(e.target.value); setDirty(true) }} spellCheck={false} />
            <label>
              Reihenfolge <span className="hint">– leer = wie oben. Kürzel: {keys.map((k) => `${k} = ${sectionLabel(k)}`).join(', ') || '–'}</span>
            </label>
            <div className="order-row">
              <input value={order} placeholder="z. B. v1 c v2 c b c" onChange={(e) => { setOrder(e.target.value); setDirty(true) }} />
              {keys.map((k) => (
                <button key={k} className="chip" onClick={() => { setOrder((o) => (o ? o + ' ' : '') + k); setDirty(true) }} title={`${sectionLabel(k)} anhängen`}>
                  +{k}
                </button>
              ))}
            </div>
          </div>
          <div className="row gap">
            <button className="primary" onClick={() => void save()} disabled={!dirty}>Speichern (⌘S)</button>
            <button onClick={addToEvent} disabled={!song.id}>Zum Ablauf hinzufügen</button>
            <button
              onClick={async () => {
                if (!draft) return
                const p = await window.api!.saveText({ title: 'Lied als TXT exportieren', defaultName: `${draft.title || 'Lied'}.txt`, content: songToTxt(draft) })
                if (p) notify(`Exportiert: ${p}`)
              }}
            >
              Als TXT exportieren
            </button>
            <span className="spacer" />
            {song.id && <button className="danger-text" onClick={() => void remove()}>Löschen</button>}
          </div>
        </section>
      ) : (
        <section className="panel song-editor">
          <p className="empty center">Wähle ein Lied oder lege ein neues an.</p>
        </section>
      )}

      {importer && (
        <SongImportModal
          folderMode={importer.folder}
          initialPaths={importer.paths}
          initialBook={importer.book}
          onDone={(ids) => {
            if (ids.length === 1) void open(ids[0])
          }}
          onClose={() => setImporter(null)}
        />
      )}
      {renaming && book && (
        <PromptModal
          title="Mappe umbenennen"
          label="Neuer Name"
          initial={book}
          onSubmit={async (v) => {
            await window.api!.renameSongbook(book, v)
            setBook(v)
            void useStore.getState().refreshLibrary()
          }}
          onClose={() => setRenaming(false)}
        />
      )}

      <aside className="panel song-preview">
        <div className="box-title">Vorschau ({slides.length} Folien)</div>
        <div className="slide-grid single">
          {slides.map((s, i) => (
            <SlideThumb key={s.id} slide={s} scene={scene} index={i} />
          ))}
        </div>
      </aside>
    </div>
  )
}
