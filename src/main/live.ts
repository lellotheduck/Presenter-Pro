// Zentraler Live-Zustand: was gerade auf den Ausgaben zu sehen ist.
import type { LiveFrame, RawFrame, StageInfo } from '@shared/types'
export type { RawFrame }


type Kind = 'frame' | 'stage' | 'status'
const listeners: ((kind: Kind, payload: unknown) => void)[] = []

let frame: LiveFrame = {
  sceneId: null,
  layers: [],
  content: { kind: 'blank' },
  contentKey: 'start',
  blackout: false,
  hideContent: false,
  hideMedia: false,
  transitionMs: 300
}

let stage: StageInfo = {
  eventName: '',
  itemTitle: '',
  slideLabel: '',
  slideIndex: -1,
  slideCount: 0,
  currentText: '',
  nextText: '',
  nextLabel: '',
  notes: '',
  message: ''
}

let presenting = false

export function onLiveChange(fn: (kind: Kind, payload: unknown) => void): void {
  listeners.push(fn)
}
const emit = (kind: Kind, payload: unknown): void => listeners.forEach((l) => l(kind, payload))

export function setFrame(raw: RawFrame, resolve: (path: string) => string): LiveFrame {
  const content =
    raw.content.kind === 'image'
      ? { kind: 'image' as const, url: resolve(raw.content.path) }
      : raw.content.kind === 'video'
        ? { kind: 'video' as const, url: resolve(raw.content.path), loop: raw.content.loop }
        : raw.content
  frame = {
    ...raw,
    content,
    layers: raw.layers.map(({ path, ...l }) => ({ ...l, src: path ? resolve(path) : undefined }))
  }
  emit('frame', frame)
  emit('status', getStatus())
  return frame
}

export function setStage(s: StageInfo): void {
  stage = s
  emit('stage', stage)
  emit('status', getStatus())
}

export function setPresenting(p: boolean): void {
  presenting = p
  emit('status', getStatus())
}

export const getFrame = (): LiveFrame => frame
export const getStage = (): StageInfo => stage

export function getStatus(): Record<string, unknown> {
  return {
    presenting,
    event: stage.eventName,
    item: stage.itemTitle,
    slide: stage.slideIndex + 1,
    slides: stage.slideCount,
    slideLabel: stage.slideLabel,
    next: stage.nextLabel,
    blackout: frame.blackout,
    hideContent: frame.hideContent,
    hideMedia: frame.hideMedia,
    sceneId: frame.sceneId
  }
}
