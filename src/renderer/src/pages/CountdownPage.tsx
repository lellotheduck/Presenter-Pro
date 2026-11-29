import { useEffect } from 'react'
import { OutputView } from '../components/OutputView'
import { hashParams, httpBase, useLiveSocket } from '../lib/useLiveSocket'
import type { LiveFrame } from '@shared/types'

/** Eigene Countdown-Ausgabe (z. B. als zusätzliche OBS-Browserquelle) – unabhängig von der Hauptausgabe */
const FRAME: LiveFrame = {
  sceneId: null,
  layers: [{ id: 'cd', name: 'Countdown', type: 'countdown', visible: true, x: 0, y: 0, w: 100, h: 100, opacity: 1, fit: 'contain' }],
  content: { kind: 'blank' },
  contentKey: 'countdown',
  blackout: false,
  hideContent: true,
  hideMedia: false,
  transitionMs: 0
}

export function CountdownPage() {
  const { obs } = useLiveSocket()
  const params = hashParams()
  const transparent = params.has('transparent') ? params.get('transparent') === '1' : !!obs?.blocks.countdown?.transparent
  useEffect(() => {
    document.body.style.background = transparent ? 'transparent' : '#000'
  }, [transparent])
  return <OutputView frame={FRAME} base={httpBase()} transparent={transparent} className="fullscreen" />
}
