import { useMemo, useState } from 'react'
import type { SheetSongSummary } from '@shared/types'
import { useStore } from '../store'
import { Modal } from './Modal'

export function SheetPicker({ onPick, onClose }: { onPick: (s: SheetSongSummary) => void; onClose: () => void }) {
  const songs = useStore((s) => s.sheetSongs)
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    return songs.filter((s) => words.every((w) => `${s.title} ${s.bookName}`.toLowerCase().includes(w)))
  }, [songs, q])
  return (
    <Modal title="Noten hinzufügen" onClose={onClose} width={560}>
      <input autoFocus placeholder="Suchen nach Titel oder Notenbuch …" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && list[0] && (onPick(list[0]), onClose())} />
      <div className="picker-list">
        {list.map((s) => (
          <button key={`${s.bookId}:${s.songId}`} className="picker-row" onClick={() => { onPick(s); onClose() }}>
            <strong>{s.title}</strong>
            <span className="muted">{s.bookName !== s.title ? `${s.bookName} · ` : ''}{s.systemCount} Notenzeilen</span>
          </button>
        ))}
        {!list.length && <p className="empty">Keine Noten gefunden. Importiere PDFs unter „Noten“.</p>}
      </div>
    </Modal>
  )
}
