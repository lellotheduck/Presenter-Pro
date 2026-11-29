import { useEffect, type ReactNode } from 'react'

export function Modal({ title, onClose, children, width = 520 }: { title: string; onClose: () => void; children: ReactNode; width?: number }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ width }}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon" onClick={onClose} title="Schließen">✕</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

/** Einfache Abfrage eines Textes */
export function PromptModal(props: { title: string; label: string; initial?: string; confirm?: string; onSubmit: (v: string) => void; onClose: () => void }) {
  return (
    <Modal title={props.title} onClose={props.onClose} width={420}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault()
          const v = new FormData(e.currentTarget).get('v') as string
          if (v.trim()) props.onSubmit(v.trim())
          props.onClose()
        }}
      >
        <label>{props.label}</label>
        <input name="v" defaultValue={props.initial} autoFocus />
        <div className="modal-actions">
          <span className="spacer" />
          <button type="button" onClick={props.onClose}>Abbrechen</button>
          <button type="submit" className="primary">{props.confirm ?? 'OK'}</button>
        </div>
      </form>
    </Modal>
  )
}
