import { useEffect, useMemo, useState } from 'react'
import type { SongImportOptions } from '@shared/types'
import { useStore } from '../store'
import { Modal } from './Modal'

/** Lieder importieren – einzeln oder als ganze Liedermappe (Ordner) */
export function SongImportModal(props: { initialPaths?: string[]; initialBook?: string; folderMode?: boolean; onDone: (ids: string[]) => void; onClose: () => void }) {
  const { songsList, notify } = useStore()
  const [paths, setPaths] = useState<string[]>(props.initialPaths ?? [])
  const [book, setBook] = useState(props.initialBook ?? '')
  const [dups, setDups] = useState<SongImportOptions['duplicates']>('addToBook')
  const [busy, setBusy] = useState(false)
  const books = useMemo(() => [...new Set(songsList.flatMap((s) => s.songbooks.map((b) => b.name)))].sort((a, b) => a.localeCompare(b, 'de')), [songsList])

  const chooseFolder = async (): Promise<void> => {
    const dir = await window.api!.openFolder('Ordner mit Liedtexten (Liedermappe) wählen')
    if (!dir) return
    const files = await window.api!.songFilesIn(dir)
    if (!files.length) return notify('In diesem Ordner wurden keine TXT-, OpenLyrics- oder SongBeamer-Dateien gefunden.', 'error')
    setPaths(files)
    if (!book) setBook(dir.split(/[\\/]/).pop() ?? '')
  }
  const chooseFiles = async (): Promise<void> => {
    const files = await window.api!.openFiles({ title: 'Liedtexte (TXT, OpenLyrics, SongBeamer)', extensions: ['txt', 'xml', 'sng'], multi: true })
    if (files.length) setPaths(files)
  }

  useEffect(() => {
    if (!paths.length) void (props.folderMode ? chooseFolder() : chooseFiles())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const run = async (): Promise<void> => {
    setBusy(true)
    try {
      const r = await window.api!.importSongs(paths, { songbook: book.trim(), duplicates: book.trim() ? dups : dups === 'addToBook' ? 'new' : dups })
      await useStore.getState().refreshLibrary()
      const parts = [`${r.added} neu`, r.updated ? `${r.updated} vorhandene ${dups === 'overwrite' ? 'überschrieben' : 'der Mappe zugeordnet'}` : ''].filter(Boolean)
      notify(`Import${book.trim() ? ` in „${book.trim()}“` : ''}: ${parts.join(', ')}${r.errors.length ? ` – Fehler: ${r.errors.join('; ')}` : ''}`, r.errors.length ? 'error' : 'info')
      props.onDone(r.imported.map((s) => s.id))
      props.onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={props.folderMode ? 'Liedermappe importieren' : 'Lieder importieren'} onClose={props.onClose} width={600}>
      <div className="form">
        <label>Dateien</label>
        <div className="row gap">
          <span className="grow">{paths.length ? <b>{paths.length} Datei(en) ausgewählt</b> : <span className="muted">noch nichts ausgewählt</span>}</span>
          <button className="small" onClick={() => void chooseFolder()}>Ordner …</button>
          <button className="small" onClick={() => void chooseFiles()}>Dateien …</button>
        </div>
        {paths.length > 0 && (
          <div className="import-files">
            {paths.slice(0, 200).map((p) => (
              <div key={p}>{p.split(/[\\/]/).pop()}</div>
            ))}
            {paths.length > 200 && <div className="muted">… und {paths.length - 200} weitere</div>}
          </div>
        )}

        <label>In Liedermappe <span className="hint">(leer = ohne Mappe)</span></label>
        <input list="songbook-names" value={book} placeholder="z. B. Feiern & Loben" onChange={(e) => setBook(e.target.value)} />
        <datalist id="songbook-names">
          {books.map((b) => (
            <option key={b} value={b} />
          ))}
        </datalist>
        <p className="hint">
          Nummern werden aus dem Dateinamen übernommen (z. B. <code>012 Großer Gott.txt</code> → Nr. 012) oder aus der Kopfzeile <code>Nr.:</code> in der TXT-Datei.
        </p>

        <label>Wenn es ein Lied mit gleichem Titel schon gibt</label>
        {book.trim() && (
          <label className="inline"><input type="radio" checked={dups === 'addToBook'} onChange={() => setDups('addToBook')} /> nur der Mappe hinzufügen (Text bleibt)</label>
        )}
        <label className="inline"><input type="radio" checked={dups === 'overwrite'} onChange={() => setDups('overwrite')} /> mit dem importierten Text überschreiben</label>
        <label className="inline"><input type="radio" checked={dups === 'new' || (!book.trim() && dups === 'addToBook')} onChange={() => setDups('new')} /> zusätzlich als neues Lied anlegen</label>
      </div>
      <div className="modal-actions">
        <span className="spacer" />
        <button onClick={props.onClose}>Abbrechen</button>
        <button className="primary" disabled={!paths.length || busy} onClick={() => void run()}>{busy ? 'Importiere …' : `${paths.length} Datei(en) importieren`}</button>
      </div>
    </Modal>
  )
}
