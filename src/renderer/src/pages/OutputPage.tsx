import { useEffect, useMemo } from 'react'
import type { LiveFrame } from '@shared/types'
import { blockMatches, type BlockId } from '@shared/obs'
import { OutputView } from '../components/OutputView'
import { hashParams, httpBase, useLiveSocket } from '../lib/useLiveSocket'
import { setAudioOutput } from '../lib/audioSink'

/**
 * Ausgabe für Beamer-Fenster, OBS-Browserquelle und NDI.
 * Mit ?block=lied|bibel|noten|folien|text|alles zeigt sie nur diesen Baustein –
 * im Layout (Szene) und mit der Transparenz aus den Einstellungen.
 */
export function OutputPage() {
  const { frame: mainFrame, listFrame, scenes, obs } = useLiveSocket()
  const params = hashParams()
  const block = params.get('block') as BlockId | null
  const cfg = block ? obs?.blocks[block] : undefined
  const transparent = params.has('transparent') ? params.get('transparent') === '1' : !!cfg?.transparent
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

  // Tonausgabe (z. B. Dante Virtual Soundcard) nur in den Ausgabefenstern
  useEffect(() => {
    if (inWindow && obs) setAudioOutput(obs.audioOutput)
  }, [inWindow, obs])

  // Die Liederliste hat ihren eigenen Kanal
  const frame = block === 'liederliste' ? listFrame : mainFrame
  const view = useMemo((): LiveFrame | null => {
    if (!frame) return null
    if (!block) return frame
    if (block === 'liederliste') {
      if (frame.content.kind === 'blank') return null
    } else if (!blockMatches(block, frame.itemType)) return null // nicht dieser Baustein → leer
    let layers = cfg?.sceneId && scenes[cfg.sceneId] ? scenes[cfg.sceneId] : frame.layers
    // transparent: Farbflächen (Hintergründe) weglassen
    if (transparent) layers = layers.filter((l) => l.type !== 'color')
    return { ...frame, layers }
  }, [frame, block, cfg, scenes, transparent])

  if (!view) return null
  return <OutputView frame={view} base={httpBase()} transparent={transparent} className="fullscreen" />
}
