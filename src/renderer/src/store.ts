// Zentraler Zustand des Steuerfensters inkl. Live-Steuerung.
import { create } from 'zustand'
import type { EventItem, EventSummary, LiveFrame, RawFrame, RemoteCommand, Scene, Settings, ShowEvent, Slide, StageInfo } from '@shared/types'
import { itemSlides, slideText } from '@shared/slides'
import { defaultScenes } from '@shared/defaults'
import { takePhoto } from './lib/camera'
import { setPhotoState } from './lib/photo'

export type View = 'show' | 'scenes' | 'obs' | 'countdown' | 'photo' | 'settings'

interface LivePos { itemId: string; index: number }

interface State {
  view: View
  settings: Settings | null
  eventsList: EventSummary[]
  scenes: Scene[]
  event: ShowEvent | null
  selectedItemId: string | null
  live: LivePos | null
  activeSceneId: string | null
  blackout: boolean
  hideContent: boolean
  hideMedia: boolean
  message: string
  liveFrame: LiveFrame | null
  presenting: { output: boolean; stage: boolean }
  toast: { text: string; kind: 'info' | 'error' } | null
  /** Kamera-Foto: laufender Countdown vor der Aufnahme (0 = keiner) */
  photoCountdown: number
  photoBusy: boolean

  setView(v: View): void
  notify(text: string, kind?: 'info' | 'error'): void
  init(): Promise<void>
  refreshLibrary(): Promise<void>
  openEvent(id: string | null): Promise<void>
  updateEvent(fn: (e: ShowEvent) => ShowEvent): void
  selectItem(id: string | null): void
  slidesFor(item: EventItem | undefined): Slide[]
  goLive(itemId: string, index: number): void
  command(c: RemoteCommand): void
  setScene(id: string | null): void
  setMessage(m: string): void
  pushLive(): void
  saveScene(s: Scene): Promise<void>
  deleteScene(id: string): Promise<void>
  capturePhoto(): Promise<void>
}

let saveTimer: ReturnType<typeof setTimeout> | undefined

export const useStore = create<State>((set, get) => ({
  view: 'show',
  settings: null,
  eventsList: [],
  scenes: [],
  event: null,
  selectedItemId: null,
  live: null,
  activeSceneId: null,
  blackout: false,
  hideContent: false,
  hideMedia: false,
  message: '',
  liveFrame: null,
  presenting: { output: false, stage: false },
  toast: null,
  photoCountdown: 0,
  photoBusy: false,

  setView: (view) => set({ view }),

  notify(text, kind = 'info') {
    set({ toast: { text, kind } })
    setTimeout(() => get().toast?.text === text && set({ toast: null }), kind === 'error' ? 7000 : 3500)
  },

  async init() {
    const api = window.api!
    const settings = await api.getSettings()
    set({ settings, activeSceneId: settings.defaultSceneId, presenting: await api.presentationState() })
    await get().refreshLibrary()
    const last = localStorage.getItem('lastEvent')
    const events = get().eventsList
    if (last && events.some((e) => e.id === last)) await get().openEvent(last)
    else if (events[0]) await get().openEvent(events[0].id)

    api.onCommand((c) => get().command(c))
    void api.getPhoto().then(setPhotoState)
    api.onPhoto(setPhotoState)
    api.onCameraError((e) => get().notify(`Kamera: ${e}`, 'error'))
    api.onLiveFrame((f) => set({ liveFrame: f }))
    api.onPresentationChanged((p) => set({ presenting: p }))
    api.onLibraryChanged(() => void get().refreshLibrary())
    api.onSyncResult((r) => !r.ok && get().notify(`Nextcloud: ${r.message}`, 'error'))
    get().pushLive()
  },

  async refreshLibrary() {
    const api = window.api!
    const [eventsList, scenes] = await Promise.all([api.listEvents(), api.listScenes()])
    set({ eventsList, scenes: scenes.length ? scenes : defaultScenes() })
    const ev = get().event
    if (ev) {
      const fresh = await api.getEvent(ev.id)
      if (fresh && fresh.updatedAt !== ev.updatedAt) set({ event: fresh })
    }
    get().pushLive()
  },

  async openEvent(id) {
    if (!id) {
      set({ event: null, selectedItemId: null })
      return
    }
    const ev = await window.api!.getEvent(id)
    if (!ev) return
    localStorage.setItem('lastEvent', id)
    set({ event: ev, selectedItemId: ev.items.find((i) => i.type !== 'header')?.id ?? null })
  },

  updateEvent(fn) {
    const ev = get().event
    if (!ev) return
    const next = fn(ev)
    set({ event: next })
    clearTimeout(saveTimer)
    saveTimer = setTimeout(async () => {
      const saved = await window.api!.saveEvent(get().event!)
      set((s) => ({
        event: s.event && s.event.id === saved.id ? { ...s.event, updatedAt: saved.updatedAt } : s.event,
        eventsList: s.eventsList.map((e) => (e.id === saved.id ? { ...e, name: saved.name, date: saved.date, itemCount: saved.items.length } : e))
      }))
    }, 400)
  },

  selectItem: (id) => set({ selectedItemId: id }),

  slidesFor(item) {
    if (!item) return []
    return itemSlides(item)
  },

  goLive(itemId, index) {
    const item = get().event?.items.find((i) => i.id === itemId)
    if (!item) return
    const patch: Partial<State> = { live: { itemId, index }, hideContent: false, blackout: false }
    if (item.sceneId) patch.activeSceneId = item.sceneId
    set(patch)
    get().pushLive()
  },

  command(c) {
    if (c === 'photo') return void get().capturePhoto()
    const s = get()
    const ev = s.event
    const playable = ev?.items.filter((i) => i.type !== 'header') ?? []
    const liveIdx = s.live ? playable.findIndex((i) => i.id === s.live!.itemId) : -1
    const liveSlides = liveIdx >= 0 ? s.slidesFor(playable[liveIdx]) : []

    const goItem = (idx: number, last = false): void => {
      const it = playable[idx]
      if (!it) return
      const n = s.slidesFor(it).length
      s.selectItem(it.id)
      s.goLive(it.id, last ? Math.max(0, n - 1) : 0)
    }

    if (typeof c === 'object') {
      if (c.type === 'goto' && s.live) s.goLive(s.live.itemId, Math.min(c.index, liveSlides.length - 1))
      if (c.type === 'item') goItem(c.index)
      if (c.type === 'scene') {
        const sc = s.scenes.find((x) => x.name.toLowerCase() === c.name.toLowerCase() || x.id === c.name)
        if (sc) s.setScene(sc.id)
        else s.notify(`Szene „${c.name}“ nicht gefunden`, 'error')
      }
      return
    }

    switch (c) {
      case 'next': {
        if (!s.live) {
          // Noch nichts live: ausgewähltes Element starten
          const sel = playable.find((i) => i.id === s.selectedItemId) ?? playable[0]
          if (sel) s.goLive(sel.id, 0)
        } else if (s.live.index < liveSlides.length - 1) s.goLive(s.live.itemId, s.live.index + 1)
        else goItem(liveIdx + 1)
        break
      }
      case 'prev':
        if (!s.live) break
        if (s.live.index > 0) s.goLive(s.live.itemId, s.live.index - 1)
        else if (liveIdx > 0) goItem(liveIdx - 1, true)
        break
      case 'nextItem':
        goItem(liveIdx + 1)
        break
      case 'prevItem':
        goItem(Math.max(0, liveIdx - 1))
        break
      case 'first':
        if (s.live) s.goLive(s.live.itemId, 0)
        break
      case 'clear':
        set({ hideContent: !s.hideContent })
        s.pushLive()
        break
      case 'black':
        set({ blackout: !s.blackout })
        s.pushLive()
        break
      case 'hideMedia':
        set({ hideMedia: !s.hideMedia })
        s.pushLive()
        break
      case 'clearAll':
        set({ live: null, hideContent: false, blackout: false })
        s.pushLive()
        break
    }
  },

  setScene(id) {
    set({ activeSceneId: id })
    get().pushLive()
  },

  setMessage(m) {
    set({ message: m })
    get().pushLive()
  },

  pushLive() {
    const s = get()
    const api = window.api
    if (!api || !s.settings) return
    const scene = s.scenes.find((x) => x.id === s.activeSceneId) ?? s.scenes[0]
    const items = s.event?.items ?? []
    const item = s.live ? items.find((i) => i.id === s.live!.itemId) : undefined
    const slides = s.slidesFor(item)
    const idx = s.live ? Math.min(s.live.index, slides.length - 1) : -1
    const slide = idx >= 0 ? slides[idx] : undefined

    // Nächste Folie (auch über Elementgrenzen hinweg)
    let next: Slide | undefined = slides[idx + 1]
    let nextItem = item
    if (!next && item) {
      const playable = items.filter((i) => i.type !== 'header')
      const pi = playable.findIndex((i) => i.id === item.id)
      for (let k = pi + 1; k < playable.length && !next; k++) {
        next = s.slidesFor(playable[k])[0]
        nextItem = playable[k]
      }
    }

    const raw: RawFrame = {
      sceneId: scene?.id ?? null,
      itemType: slide ? item?.type : undefined,
      layers: scene?.layers ?? [],
      content: slide?.content ?? { kind: 'blank' },
      contentKey: slide ? slide.id : 'blank',
      blackout: s.blackout,
      hideContent: s.hideContent,
      hideMedia: s.hideMedia,
      transitionMs: s.settings.transitionMs
    }
    const stage: StageInfo = {
      eventName: s.event?.name ?? '',
      itemTitle: item?.title ?? '',
      slideLabel: slide?.label ?? '',
      slideIndex: idx,
      slideCount: slides.length,
      currentText: slideText(slide),
      nextText: slideText(next),
      nextLabel: next ? (nextItem !== item ? `${nextItem?.title} – ${next.label}` : next.label) : '',
      notes: [item?.notes, slide?.notes].filter(Boolean).join('\n\n'),
      message: s.message
    }
    void api.setLive(raw, stage).then((f) => set({ liveFrame: f }))
  },

  async saveScene(scene) {
    const saved = await window.api!.saveScene(scene)
    set((s) => ({ scenes: s.scenes.some((x) => x.id === saved.id) ? s.scenes.map((x) => (x.id === saved.id ? saved : x)) : [...s.scenes, saved] }))
    if (get().activeSceneId === saved.id) get().pushLive()
  },

  async deleteScene(id) {
    await window.api!.deleteScene(id)
    set((s) => ({ scenes: s.scenes.filter((x) => x.id !== id), activeSceneId: s.activeSceneId === id ? null : s.activeSceneId }))
    get().pushLive()
  },

  async capturePhoto() {
    if (get().photoBusy) return
    set({ photoBusy: true })
    // Immer die aktuellen Einstellungen verwenden (Kamera-Auswahl kann sich in einem anderen Fenster geändert haben)
    const fresh = await window.api!.getSettings()
    set({ settings: fresh })
    const cfg = fresh.photo
    try {
      const info = await takePhoto(cfg, (n) => set({ photoCountdown: n }))
      get().notify(cfg.autoSend ? `📸 Foto aufgenommen und gesendet (${info.name})` : `📸 Foto aufgenommen: ${info.name}`)
      window.dispatchEvent(new CustomEvent('photo-taken', { detail: info }))
    } catch (e) {
      // Meldung geht über den Hauptprozess an alle Fenster (auch das Kamera-Fenster)
      void window.api!.reportCameraError((e as Error).message)
    } finally {
      set({ photoBusy: false, photoCountdown: 0 })
    }
  }
}))

export const selectedItem = (s: State): EventItem | undefined => s.event?.items.find((i) => i.id === s.selectedItemId)
export const liveItem = (s: State): EventItem | undefined => (s.live ? s.event?.items.find((i) => i.id === s.live!.itemId) : undefined)
