import { useEffect, useMemo, useState } from 'react'
import type { Song } from '@shared/types'
import { emptySong, sectionLabel, sectionsToText, SONG_TXT_TEMPLATE, songToTxt, textToSections } from '@shared/songs'
import { newId } from '@shared/defaults'
import { songSlides } from '@shared/slides'
import { useStore } from '../store'
import { matchSong } from '../components/SongPicker'
import { SlideThumb } from '../components/SlideThumb'

export function SongsView() {
  const { songsList, songSaved, notify, event, updateEvent, scenes, activeSceneId } = useStore()
  const [q, setQ] = useState('')
  const [song, setSong] = useState<Song | null>(null)
  const [text, setText] = useState('')
  const [order, setOrder] = useState('')
  const [dirty, setDirty] = useState(false)
  const [dropping, setDropping] = useState(false)
  const list = useMemo(() => songsList.filter((s) => matchSong(s, q)), [songsList, q])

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

  const importFiles = async (given?: string[]): Promise<void> => {
    const files = given ?? (await window.api!.openFiles({ title: 'Liedtexte importieren (TXT, OpenLyrics, SongBeamer)', extensions: ['txt', 'xml', 'sng'], multi: true }))
    if (!files.length) return
    const r = await window.api!.importSongs(files)
    if (r.imported.length === 1) void open(r.imported[0].id)
    await useStore.getState().refreshLibrary()
    notify(`${r.imported.length} Lied(er) importiert${r.errors.length ? ` – Fehler: ${r.errors.join('; ')}` : ''}`, r.errors.length ? 'error' : 'info')
  }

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
          const paths = [...e.dataTransfer.files].map((f) => window.api!.pathForFile(f)).filter((p) => /\.(txt|xml|sng)$/i.test(p))
          if (paths.length) void importFiles(paths)
          else notify('Bitte TXT-, OpenLyrics- (.xml) oder SongBeamer-Dateien (.sng) ablegen.', 'error')
        }}
      >
        <div className="panel-head">
          <input placeholder="Lieder suchen …" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="row gap">
          <button className="small" onClick={() => { setSong(emptySong('')); setText('[Strophe 1]\n\n\n[Refrain]\n'); setOrder(''); setDirty(true) }}>＋ Neu</button>
          <button className="small" onClick={() => void importFiles()} title="TXT (Vorlage), OpenLyrics (.xml) oder SongBeamer (.sng)">Importieren …</button>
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
              <strong>{s.title}</strong>
              <span className="muted">{s.author || s.firstLine}</span>
            </button>
          ))}
          {!list.length && <p className="empty">{songsList.length ? 'Keine Treffer.' : 'Noch keine Lieder. Lege eins an, importiere TXT-Dateien nach der Vorlage oder ziehe sie einfach hierher.'}</p>}
        </div>
        <div className="muted small-text">{songsList.length} Lieder</div>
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
