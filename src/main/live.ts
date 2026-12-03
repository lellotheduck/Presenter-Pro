// Zentraler Live-Zustand: was gerade auf den Ausgaben zu sehen ist.
import type { CountdownState, PhotoState, LiveFrame, RawFrame, ResolvedLayer, StageInfo } from '@shared/types'
import type { BlockConfig, BlockId } from '@shared/obs'
import { getSettings } from './settings'
import { writePhotoFile } from './photoFile'
import { photoPath } from './photos'
export type { RawFrame }


type Kind = 'frame' | 'stage' | 'status' | 'countdown' | 'scenes' | 'obs' | 'listframe' | 'photo'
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

function resolveFrame(raw: RawFrame, resolve: (path: string) => string): LiveFrame {
  const c = raw.content
  const content =
    c.kind === 'image'
      ? { kind: 'image' as const, url: resolve(c.path) }
      : c.kind === 'video'
        ? { kind: 'video' as const, url: resolve(c.path), loop: c.loop }
        : c.kind === 'sheet'
          ? { ...c, lines: c.lines.map((l) => ({ ...l, src: l.src ? resolve(l.src) : '' })) }
          : c
  return { ...raw, content, layers: raw.layers.map(({ path, ...l }) => ({ ...l, src: path ? resolve(path) : undefined })) }
}

// Liederliste: eigener Kanal, unabhängig von der Hauptausgabe
let listFrame: LiveFrame | null = null
let listInfo = { list: '', song: '', slide: 0, slides: 0, songIndex: -1, songs: 0, hidden: false }
export function setListFrame(raw: RawFrame, info: typeof listInfo, resolve: (path: string) => string): LiveFrame {
  listFrame = resolveFrame(raw, resolve)
  listInfo = info
  emit('listframe', listFrame)
  emit('status', getStatus())
  return listFrame
}
export const getListFrame = (): LiveFrame | null => listFrame

export function setFrame(raw: RawFrame, resolve: (path: string) => string): LiveFrame {
  const content =
    raw.content.kind === 'image'
      ? { kind: 'image' as const, url: resolve(raw.content.path) }
      : raw.content.kind === 'video'
        ? { kind: 'video' as const, url: resolve(raw.content.path), loop: raw.content.loop }
        : raw.content.kind === 'sheet'
          ? { ...raw.content, lines: raw.content.lines.map((l) => ({ ...l, src: l.src ? resolve(l.src) : '' })) }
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
    sceneId: frame.sceneId,
    list: listInfo,
    photo: { name: photo.name, visible: photo.visible },
    camera: cameraStatus,
    countdownRunning: countdownTarget !== null && countdownTarget > Date.now(),
    countdownRemaining: countdownTarget ? Math.max(0, Math.round((countdownTarget - Date.now()) / 1000)) : 0
  }
}

// ------------------------------------------------------------------ Countdown (eigene Ausgabe, unabhängig von der Folie)

let countdownTarget: number | null = null
let countdownTimer: NodeJS.Timeout | undefined

export function getCountdown(): CountdownState {
  return { running: countdownTarget !== null && countdownTarget > Date.now(), target: countdownTarget, serverNow: Date.now(), config: getSettings().countdown }
}

function emitCountdown(): void {
  emit('countdown', getCountdown())
  emit('status', getStatus())
  clearTimeout(countdownTimer)
  // Beim Ablauf noch einmal senden (für Stream Deck / Status)
  if (countdownTarget && countdownTarget > Date.now()) countdownTimer = setTimeout(emitCountdown, countdownTarget - Date.now() + 50)
}

/** Startet den Countdown für n Minuten oder bis zu einer Uhrzeit "HH:MM" */
export function startCountdown(spec: { minutes?: number; until?: string }): void {
  if (spec.until) {
    const m = /^(\d{1,2})[:.](\d{2})$/.exec(spec.until.trim())
    if (!m) return
    const d = new Date()
    d.setHours(+m[1], +m[2], 0, 0)
    if (d.getTime() < Date.now() - 60_000) d.setDate(d.getDate() + 1)
    countdownTarget = d.getTime()
  } else {
    const min = spec.minutes ?? getSettings().countdown.minutes
    countdownTarget = Date.now() + Math.max(0, min) * 60_000
  }
  emitCountdown()
}

/** Verlängert/verkürzt einen laufenden Countdown um n Minuten */
export function addCountdown(minutes: number): void {
  if (!countdownTarget || countdownTarget <= Date.now()) return
  countdownTarget = Math.max(Date.now(), countdownTarget + minutes * 60_000)
  emitCountdown()
}

export function stopCountdown(): void {
  countdownTarget = null
  emitCountdown()
}

/** Nach Änderung der Countdown-Einstellungen (Texte/Stil) */
export function refreshCountdown(): void {
  emit('countdown', getCountdown())
}

// ------------------------------------------------------------------ Szenen & Baustein-Einstellungen für OBS/NDI-Ausgaben

export interface ObsInfo { blocks: Record<BlockId, BlockConfig>; audioOutput: string }
let scenes: Record<string, ResolvedLayer[]> = {}
let obs: ObsInfo | null = null

export function setScenes(s: Record<string, ResolvedLayer[]>): void {
  scenes = s
  emit('scenes', scenes)
}
export const getScenes = (): Record<string, ResolvedLayer[]> => scenes

export function setObs(o: ObsInfo): void {
  obs = o
  emit('obs', obs)
}
export const getObs = (): ObsInfo | null => obs

// ------------------------------------------------------------------ Kamera-Foto

let photo: { name: string | null; url: string | null; takenAt: string | null; visible: boolean } = { name: null, url: null, takenAt: null, visible: false }

export function getPhoto(): PhotoState {
  return { ...photo, config: getSettings().photo }
}
export function setPhoto(p: Partial<typeof photo>): PhotoState {
  // Neues Foto gesendet → auch als feste Bilddatei für OBS schreiben
  if (p.name && p.visible !== false) {
    try {
      writePhotoFile(photoPath(p.name))
    } catch {
      /* Fehler wird in photoFileInfo gemeldet */
    }
  }
  photo = { ...photo, ...p }
  emit('photo', getPhoto())
  emit('status', getStatus())
  return getPhoto()
}
export const refreshPhoto = (): void => emit('photo', getPhoto())

// ------------------------------------------------------------------ Kamera-Status (für Stream Deck)
let cameraStatus: Record<string, unknown> = {}
export function setCameraStatus(s: Record<string, unknown>): void {
  cameraStatus = s
  emit('status', getStatus())
}
