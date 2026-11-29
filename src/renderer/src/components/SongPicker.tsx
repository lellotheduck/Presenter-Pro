import { useMemo, useState } from 'react'
import type { SongSummary } from '@shared/types'
import { useStore } from '../store'
import { Modal } from './Modal'

export function matchSong(s: SongSummary, q: string): boolean {
  if (!q) return true
  const hay = `${s.title} ${s.author} ${s.firstLine} ${s.ccli}`.toLowerCase()
  return q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))
}

export function SongPicker({ onPick, onClose }: { onPick: (s: SongSummary) => void; onClose: () => void }) {
  const songs = useStore((s) => s.songsList)
  const [q, setQ] = useState('')
  const list = useMemo(() => songs.filter((s) => matchSong(s, q)), [songs, q])
  return (
    <Modal title="Lied hinzufügen" onClose={onClose} width={560}>
      <input
        autoFocus
        placeholder="Suchen nach Titel, Autor, Textanfang …"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && list[0]) {
            onPick(list[0])
            onClose()
          }
        }}
      />
      <div className="picker-list">
        {list.map((s) => (
          <button key={s.id} className="picker-row" onClick={() => { onPick(s); onClose() }}>
            <strong>{s.title}</strong>
            <span className="muted">{s.firstLine}</span>
          </button>
        ))}
        {!list.length && <p className="empty">Keine Lieder gefunden. Lege sie unter „Lieder“ an oder importiere sie.</p>}
      </div>
    </Modal>
  )
}
