import { useEffect } from 'react'
import { PhotoBlock } from '../components/PhotoBlock'
import { hashParams, httpBase, useLiveSocket } from '../lib/useLiveSocket'

/** Eigene Ausgabe für das Kamera-Foto (OBS-Link /obs/foto, NDI „Presenter-Pro – Kamera-Foto“) */
export function PhotoPage() {
  const { obs } = useLiveSocket()
  const params = hashParams()
  const transparent = params.has('transparent') ? params.get('transparent') === '1' : !!obs?.blocks.foto?.transparent
  useEffect(() => {
    document.body.style.background = transparent ? 'transparent' : '#000'
  }, [transparent])
  return (
    <div className="photo-page" style={{ background: transparent ? 'transparent' : '#000' }}>
      <PhotoBlock base={httpBase()} />
    </div>
  )
}
