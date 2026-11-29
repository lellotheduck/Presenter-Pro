import { useEffect, useState } from 'react'
import { hashParams, useLiveSocket } from '../lib/useLiveSocket'
import { formatRemaining, useRemaining } from '../lib/countdown'

/** Bühnenansicht / Sprecheransicht: aktuelle + nächste Folie, Notizen, Uhr */
export function StagePage() {
  const { stage, connected, send } = useLiveSocket()
  const [now, setNow] = useState(new Date())
  const inWindow = hashParams().get('window') === '1'
  const remaining = useRemaining()

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000)
    const onKey = (e: KeyboardEvent): void => {
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) send('next')
      if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) send('prev')
      if (e.key === 'Escape' && inWindow) void window.api?.stopPresentation()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      clearInterval(t)
      window.removeEventListener('keydown', onKey)
    }
  }, [send, inWindow])

  return (
    <div className="stage">
      <div className="stage-top">
        <span className="stage-item">{stage?.itemTitle || '–'}{stage && stage.slideCount > 0 && ` · ${stage.slideIndex + 1}/${stage.slideCount}`}</span>
        {remaining !== null && remaining > 0 && <span className="stage-countdown">Countdown {formatRemaining(remaining)}</span>}
        <span className="stage-clock">{now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span>
      </div>
      {stage?.message && <div className="stage-message">{stage.message}</div>}
      <div className="stage-current">{stage?.currentText || ''}</div>
      <div className="stage-bottom">
        <div className="stage-next">
          <div className="stage-label">Als Nächstes: {stage?.nextLabel}</div>
          <div className="stage-next-text">{stage?.nextText}</div>
        </div>
        {stage?.notes && (
          <div className="stage-notes">
            <div className="stage-label">Notizen</div>
            <div className="stage-notes-text">{stage.notes}</div>
          </div>
        )}
      </div>
      {!connected && <div className="stage-offline">Keine Verbindung zu Presenter-Pro …</div>}
    </div>
  )
}
