import { useEffect } from 'react'
import { OutputView } from '../components/OutputView'
import { hashParams, httpBase, useLiveSocket } from '../lib/useLiveSocket'

/** Ausgabe für Beamer-Fenster und OBS-Browserquelle */
export function OutputPage() {
  const { frame } = useLiveSocket()
  const params = hashParams()
  const transparent = params.get('transparent') === '1'
  const inWindow = params.get('window') === '1'

  useEffect(() => {
    document.body.style.background = transparent ? 'transparent' : '#000'
    if (!inWindow) return
    document.body.style.cursor = 'none'
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') void window.api?.stopPresentation()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [transparent, inWindow])

  if (!frame) return null
  return <OutputView frame={frame} base={httpBase()} transparent={transparent} className="fullscreen" />
}
