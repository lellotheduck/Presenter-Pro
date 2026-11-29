import { useEffect, useMemo, useState } from 'react'
import type { BibleInfo, BibleItem, BibleLookup } from '@shared/types'
import { buildBibleSlides } from '@shared/bible'
import { newId } from '@shared/defaults'
import { useStore } from '../store'
import { Modal } from './Modal'
import { SlideThumb } from './SlideThumb'

type Slides = { text: string; caption: string }[]

/** Bibelstelle eingeben → Verse werden eingefügt; Verstext und Stelle bleiben frei bearbeitbar */
export function BibleModal({ initial, onSave, onClose }: { initial?: BibleItem; onSave: (item: BibleItem) => void; onClose: () => void }) {
  const { scenes, notify } = useStore()
  const [bibles, setBibles] = useState<BibleInfo[]>([])
  const [translation, setTranslation] = useState(initial?.translation ?? localStorage.getItem('bible') ?? '')
  const [reference, setReference] = useState(initial?.reference ?? '')
  const [perSlide, setPerSlide] = useState(initial?.versesPerSlide ?? 1)
  const [showNumbers, setShowNumbers] = useState(initial?.showNumbers ?? true)
  const [showTranslation, setShowTranslation] = useState(initial?.showTranslation ?? false)
  const [result, setResult] = useState<BibleLookup | null>(null)
  const [slides, setSlides] = useState<Slides>(initial?.slides ?? [])
  const [edited, setEdited] = useState(!!initial)

  const loadBibles = async (): Promise<void> => {
    const list = await window.api!.listBibles()
    setBibles(list)
    setTranslation((t) => (list.some((b) => b.id === t) ? t : (list[0]?.id ?? '')))
  }
  useEffect(() => void loadBibles(), [])

  const bible = bibles.find((b) => b.id === translation)

  // Nachschlagen beim Tippen (leicht verzögert)
  useEffect(() => {
    if (!reference.trim() || !translation) {
      setResult(null)
      return
    }
    const t = setTimeout(async () => {
      const r = await window.api!.lookupBible(translation, reference)
      setResult(r)
    }, 250)
    return () => clearTimeout(t)
  }, [reference, translation])

  // Folien neu erzeugen, wenn sich Stelle oder Optionen ändern (eigene Änderungen werden dann ersetzt)
  useEffect(() => {
    if (!result?.ok) return
    if (edited && initial && reference === initial.reference && translation === initial.translation && perSlide === initial.versesPerSlide && showNumbers === initial.showNumbers && showTranslation === initial.showTranslation) return
    setSlides(buildBibleSlides(result.verses, { versesPerSlide: perSlide, showNumbers, translation: showTranslation ? bible?.short : undefined }))
    setEdited(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, perSlide, showNumbers, showTranslation])

  const setSlide = (i: number, patch: Partial<Slides[number]>): void => {
    setSlides((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)))
    setEdited(true)
  }

  const importBible = async (): Promise<void> => {
    const files = await window.api!.openFiles({ title: 'Bibel im Zefania-XML-Format', extensions: ['xml'], multi: true })
    if (!files.length) return
    const r = await window.api!.importBibles(files)
    await loadBibles()
    if (r.imported[0]) setTranslation(r.imported[0].id)
    notify(`${r.imported.length} Bibel(n) importiert${r.errors.length ? ` – ${r.errors.join('; ')}` : ''}`, r.errors.length ? 'error' : 'info')
  }

  const save = (): void => {
    const clean = slides.filter((s) => s.text.trim() || s.caption.trim())
    if (!clean.length) return notify('Bitte eine Bibelstelle eingeben oder Text eintragen.', 'error')
    localStorage.setItem('bible', translation)
    const title = (result?.ok ? result.reference : reference.trim() || clean[0].caption || 'Bibelstelle') + (bible ? ` (${bible.short})` : '')
    onSave({
      id: initial?.id ?? newId('i'),
      type: 'bible',
      title,
      notes: initial?.notes ?? '',
      sceneId: initial ? initial.sceneId : scenes.some((s) => s.id === 'bibel') ? 'bibel' : undefined,
      reference,
      translation,
      versesPerSlide: perSlide,
      showNumbers,
      showTranslation,
      slides: clean
    })
    onClose()
  }

  const scene = scenes.find((s) => s.id === (initial?.sceneId ?? 'bibel'))
  const previewSlides = useMemo(
    () => slides.map((s, i) => ({ id: `p${i}:${s.text}:${s.caption}`, label: s.caption, content: { kind: 'text' as const, text: s.text, caption: s.caption }, notes: '' })),
    [slides]
  )

  return (
    <Modal title="Bibelstelle" onClose={onClose} width={900}>
      <div className="bible-top">
        <div className="form grow">
          <label>Bibelstelle</label>
          <input
            autoFocus
            className="bible-ref-input"
            value={reference}
            placeholder="z. B. Joh 3,16  ·  Ps 23  ·  1. Kor 13,4-7  ·  Röm 8,28.31"
            onChange={(e) => setReference(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.metaKey || e.ctrlKey) && save()}
          />
          <div className={`bible-status ${result && !result.ok ? 'danger-text' : 'muted'}`}>
            {result ? (result.ok ? `✓ ${result.reference} · ${result.verses.length} Vers${result.verses.length === 1 ? '' : 'e'}` : result.error) : 'Stelle eingeben – der Text wird automatisch eingefügt. Du kannst ihn auch selbst eintragen.'}
          </div>
        </div>
        <div className="form">
          <label>Übersetzung</label>
          <div className="row gap">
            <select value={translation} onChange={(e) => setTranslation(e.target.value)}>
              {bibles.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <button className="small" onClick={() => void importBible()} title="Weitere Übersetzung im Zefania-XML-Format hinzufügen">Importieren …</button>
          </div>
        </div>
      </div>
      <div className="row gap wrap">
        <label className="inline">
          Verse pro Folie
          <select value={perSlide} onChange={(e) => setPerSlide(Number(e.target.value))}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
            <option value={0}>alle</option>
          </select>
        </label>
        <label className="inline"><input type="checkbox" checked={showNumbers} onChange={(e) => setShowNumbers(e.target.checked)} /> Versnummern</label>
        <label className="inline"><input type="checkbox" checked={showTranslation} onChange={(e) => setShowTranslation(e.target.checked)} /> Übersetzung in der Stellenangabe</label>
      </div>

      <div className="bible-slides">
        {slides.map((s, i) => (
          <div key={i} className="bible-slide">
            <div className="bible-fields">
              <label>Verstext {slides.length > 1 && `· Folie ${i + 1}`}</label>
              <textarea rows={4} value={s.text} onChange={(e) => setSlide(i, { text: e.target.value })} />
              <label>Bibelstelle</label>
              <div className="row gap">
                <input className="grow" value={s.caption} onChange={(e) => setSlide(i, { caption: e.target.value })} />
                {slides.length > 1 && (
                  <button className="icon tiny" title="Folie entfernen" onClick={() => setSlides((x) => x.filter((_, j) => j !== i))}>✕</button>
                )}
              </div>
            </div>
            <div className="bible-preview">
              {previewSlides[i] && <SlideThumb slide={previewSlides[i]} scene={scene} index={i} fullScene />}
            </div>
          </div>
        ))}
        <button className="small" onClick={() => { setSlides((x) => [...x, { text: '', caption: x[x.length - 1]?.caption ?? '' }]); setEdited(true) }}>
          ＋ Folie hinzufügen
        </button>
      </div>
      <p className="hint">
        Mitgeliefert ist die Lutherbibel 1912 (gemeinfrei). Weitere Übersetzungen im Zefania-XML-Format kannst du importieren. Text aus einer
        anderen Bibel (z. B. Luther 2017) kannst du auch einfach in das Feld „Verstext“ einfügen.
      </p>
      <div className="modal-actions">
        <span className="spacer" />
        <button onClick={onClose}>Abbrechen</button>
        <button className="primary" onClick={save}>{initial ? 'Übernehmen' : 'Zum Ablauf hinzufügen'}</button>
      </div>
    </Modal>
  )
}
