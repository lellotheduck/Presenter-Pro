import { useMemo, useState } from 'react'
import type { SongSummary } from '@shared/types'
import { useStore } from '../store'
import { Modal } from './Modal'

export function matchSong(s: SongSummary, q: string): boolean {
  if (!q) return true
  const hay = `${s.title} ${s.author} ${s.firstLine} ${s.ccli} ${s.songbooks.map((b) => `${b.name} ${b.entry}`).join(' ')}`.toLowerCase()
  return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))
}

export function SongPicker({ onPick, onClose, keepOpen }: { onPick: (s: SongSummary) => void; onClose: () => void; keepOpen?: boolean }) {
  const songs = useStore((s) => s.songsList)
  const [q, setQ] = useState('')
  const [book, setBook] = useState('')
  const books = useMemo(() => [...new Set(songs.flatMap((s) => s.songbooks.map((b) => b.name)))].sort((a, b) => a.localeCompare(b, 'de')), [songs])
  const list = useMemo(() => {
    const l = songs.filter((s) => (!book || s.songbooks.some((b) => b.name === book)) && matchSong(s, q))
    if (book) {
      const nr = (s: SongSummary): string => s.songbooks.find((b) => b.name === book)?.entry ?? ''
      l.sort((a, b) => nr(a).localeCompare(nr(b), 'de', { numeric: true }))
    }
    return l
  }, [songs, q, book])
  return (
    <Modal title={keepOpen ? 'Lieder hinzufügen (Fenster bleibt offen)' : 'Lied hinzufügen'} onClose={onClose} width={560}>
      {books.length > 0 && (
        <select value={book} onChange={(e) => setBook(e.target.value)}>
          <option value="">Alle Lieder</option>
          {books.map((b) => (
            <option key={b} value={b}>📁 {b}</option>
          ))}
        </select>
      )}
      <input
        autoFocus
        placeholder="Suchen nach Titel, Textanfang oder Nummer …"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && list[0]) {
            onPick(list[0])
            if (keepOpen) setQ('')
            else onClose()
          }
        }}
      />
      <div className="picker-list">
        {list.map((s) => (
          <button key={s.id} className="picker-row" onClick={() => { onPick(s); if (!keepOpen) onClose() }}>
            <strong>
              {book && <span className="song-nr">{s.songbooks.find((b) => b.name === book)?.entry}</span>}
              {s.title}
            </strong>
            <span className="muted">{s.firstLine}</span>
          </button>
        ))}
        {!list.length && <p className="empty">Keine Lieder gefunden. Lege sie unter „Lieder“ an oder importiere sie.</p>}
      </div>
    </Modal>
  )
}
