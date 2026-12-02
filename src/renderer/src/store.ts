// Zentraler Zustand des Steuerfensters inkl. Live-Steuerung.
import { create } from 'zustand'
import type {
  Setlist, SetlistSummary, EventItem, EventSummary, LiveFrame, PptxInfo, RawFrame, RemoteCommand, Scene, Settings, SheetBook, SheetSongSummary, ShowEvent,
  Slide, Song, SongSummary, StageInfo
} from '@shared/types'
import { itemSlides, slideText, songSlides } from '@shared/slides'
import { defaultScenes } from '@shared/defaults'
import { loadPptxSlides } from './lib/pptxRender'
import { ensureSheetPages } from './lib/sheetRender'
import { takePhoto } from './lib/camera'
import { setPhotoState } from './lib/photo'
import { songSystems } from '@shared/sheet'

export type View = 'show' | 'setlists' | 'songs' | 'sheets' | 'scenes' | 'obs' | 'countdown' | 'photo' | 'settings'

interface LivePos { itemId: string; index: number }

interface State {
  view: View
  settings: Settings | null
  songsList: SongSummary[]
  eventsList: EventSummary[]
  scenes: Scene[]
  songs: Map<string, Song>
  pptx: Map<string, PptxInfo>
  pptxBusy: Map<string, string>
  sheets: Map<string, SheetBook>
  sheetPages: Map<string, Record<number, string>>
  sheetSongs: SheetSongSummary[]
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
  // Liederlisten (eigener Ausgabekanal)
  setlists: SetlistSummary[]
  setlist: Setlist | null
  listPos: { entry: number; slide: number } | null
  listHidden: boolean
  listFrame: LiveFrame | null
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
  ensureItemLoaded(item: EventItem, force?: boolean): Promise<void>
  slidesFor(item: EventItem | undefined): Slide[]
  goLive(itemId: string, index: number): void
  command(c: RemoteCommand): void
  setScene(id: string | null): void
  setMessage(m: string): void
  pushLive(): void
  saveScene(s: Scene): Promise<void>
  deleteScene(id: string): Promise<void>
  songSaved(s: Song): void
  sheetBookSaved(b: SheetBook): void
  openSetlist(id: string | null): Promise<void>
  updateSetlist(fn: (l: Setlist) => Setlist): void
  listGo(entry: number, slide: number): void
  listCommand(c: RemoteCommand): void
  pushList(): void
  capturePhoto(): Promise<void>
}

let listSaveTimer: ReturnType<typeof setTimeout> | undefined

let saveTimer: ReturnType<typeof setTimeout> | undefined

export const useStore = create<State>((set, get) => ({
  view: 'show',
  settings: null,
  songsList: [],
  eventsList: [],
  scenes: [],
  songs: new Map(),
  pptx: new Map(),
  pptxBusy: new Map(),
  sheets: new Map(),
  sheetPages: new Map(),
  sheetSongs: [],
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
  setlists: [],
  setlist: null,
  listPos: null,
  listHidden: false,
  listFrame: null,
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
    api.onLiveFrame((f) => set({ liveFrame: f }))
    api.onPresentationChanged((p) => set({ presenting: p }))
    api.onLibraryChanged(() => void get().refreshLibrary())
    api.onSyncResult((r) => !r.ok && get().notify(`Nextcloud: ${r.message}`, 'error'))
    api.onPptxChanged((path) => {
      const ev = get().event
      const item = ev?.items.find((i) => i.type === 'pptx' && i.path === path)
      if (item) {
        get().notify('PowerPoint wurde geändert – Folien werden aktualisiert …')
        void get().ensureItemLoaded(item, true)
      }
    })
    get().pushLive()
    const lastList = localStorage.getItem('lastSetlist')
    if (lastList && get().setlists.some((x) => x.id === lastList)) await get().openSetlist(lastList)
  },

  async refreshLibrary() {
    const api = window.api!
    const [songsList, eventsList, scenes, sheetSongs] = await Promise.all([api.listSongs(), api.listEvents(), api.listScenes(), api.listSheetSongs()])
    // Geänderte Notenbücher (z. B. nach Sync) neu laden – ohne die Anzeige kurz zu leeren
    set({ sheetSongs })
    for (const [id, b] of get().sheets) {
      const fresh = await api.getSheetBook(id)
      if (fresh && fresh.updatedAt !== b.updatedAt) set((st) => ({ sheets: new Map(st.sheets).set(id, fresh) }))
    }
    // Geänderte Lieder neu laden (z. B. nach Nextcloud-Sync)
    const songs = new Map(get().songs)
    for (const s of songsList) {
      const c = songs.get(s.id)
      if (c && c.updatedAt !== s.updatedAt) songs.delete(s.id)
    }
    set({ songsList, eventsList, scenes: scenes.length ? scenes : defaultScenes(), songs, setlists: await api.listSetlists() })
    const sl = get().setlist
    if (sl) {
      const fresh = await api.getSetlist(sl.id)
      if (fresh && fresh.updatedAt !== sl.updatedAt) set({ setlist: fresh })
    }
    const ev = get().event
    if (ev) {
      const fresh = await api.getEvent(ev.id)
      if (fresh && fresh.updatedAt !== ev.updatedAt) set({ event: fresh })
      for (const it of (fresh ?? ev).items) await get().ensureItemLoaded(it)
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
    await Promise.all(ev.items.map((it) => get().ensureItemLoaded(it)))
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

  async ensureItemLoaded(item, force = false) {
    const api = window.api!
    if (item.type === 'sheet') {
      let book = get().sheets.get(item.bookId)
      if (!book || force) {
        book = (await api.getSheetBook(item.bookId)) ?? undefined
        if (!book) return
        set((s) => ({ sheets: new Map(s.sheets).set(book!.id, book!) }))
      }
      const pages = [...new Set(songSystems(book, item.songId).map((x) => x.page))]
      const have = get().sheetPages.get(book.id) ?? {}
      if (pages.every((p) => have[p])) return
      set((s) => ({ pptxBusy: new Map(s.pptxBusy).set(item.id, 'Noten werden vorbereitet …') }))
      try {
        const got = await ensureSheetPages(book.id, pages, (msg) => set((s) => ({ pptxBusy: new Map(s.pptxBusy).set(item.id, msg) })))
        set((s) => ({ sheetPages: new Map(s.sheetPages).set(book!.id, { ...(s.sheetPages.get(book!.id) ?? {}), ...got }) }))
      } catch (e) {
        get().notify(`Noten: ${(e as Error).message}`, 'error')
      } finally {
        set((s) => {
          const m = new Map(s.pptxBusy)
          m.delete(item.id)
          return { pptxBusy: m }
        })
        if (get().live?.itemId === item.id) get().pushLive()
      }
      return
    }
    if (item.type === 'song' && (force || !get().songs.has(item.songId))) {
      const song = await api.getSong(item.songId)
      if (song) set((s) => ({ songs: new Map(s.songs).set(song.id, song) }))
    }
    if (item.type === 'pptx' && (force || !get().pptx.has(item.path))) {
      if (get().pptxBusy.has(item.path) && !force) return
      set((s) => ({ pptxBusy: new Map(s.pptxBusy).set(item.path, 'Lade …') }))
      try {
        const info = await loadPptxSlides(item.path, force, (msg) =>
          set((s) => ({ pptxBusy: new Map(s.pptxBusy).set(item.path, msg) }))
        )
        set((s) => ({ pptx: new Map(s.pptx).set(item.path, info) }))
        if (info.error) get().notify(info.error, 'error')
      } catch (e) {
        get().notify(`PowerPoint: ${(e as Error).message}`, 'error')
      } finally {
        set((s) => {
          const m = new Map(s.pptxBusy)
          m.delete(item.path)
          return { pptxBusy: m }
        })
        if (get().live?.itemId === item.id) get().pushLive()
      }
    }
  },

  slidesFor(item) {
    if (!item) return []
    return itemSlides(item, { songs: get().songs, pptx: get().pptx, sheets: get().sheets, sheetPages: get().sheetPages })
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
    if ((typeof c === 'string' && c.startsWith('list')) || (typeof c === 'object' && c.type === 'listSong')) return get().listCommand(c)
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
      // Noten: gleicher Schlüssel für das ganze Lied → rollt weiter statt überzublenden
      contentKey: slide ? (slide.content.kind === 'sheet' && item ? `${item.id}:noten` : slide.id) : 'blank',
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

  async openSetlist(id) {
    if (!id) return set({ setlist: null })
    const l = await window.api!.getSetlist(id)
    if (!l) return
    localStorage.setItem('lastSetlist', id)
    set({ setlist: l, listPos: get().setlist?.id === id ? get().listPos : null })
    for (const e of l.entries) await get().ensureItemLoaded({ id: e.id, type: 'song', title: '', notes: '', songId: e.songId })
    get().pushList()
  },

  updateSetlist(fn) {
    const l = get().setlist
    if (!l) return
    set({ setlist: fn(l) })
    clearTimeout(listSaveTimer)
    listSaveTimer = setTimeout(async () => {
      const saved = await window.api!.saveSetlist(get().setlist!)
      set((s) => ({ setlist: s.setlist?.id === saved.id ? { ...s.setlist, updatedAt: saved.updatedAt } : s.setlist }))
      set({ setlists: await window.api!.listSetlists() })
    }, 400)
    get().pushList()
  },

  listGo(entry, slide) {
    set({ listPos: { entry, slide }, listHidden: false })
    get().pushList()
  },

  listCommand(c) {
    const s = get()
    const l = s.setlist
    if (!l || !l.entries.length) return
    const slidesOf = (i: number): number => {
      const song = s.songs.get(l.entries[i]?.songId)
      return song ? songSlides(song, l.entries[i].id).length : 0
    }
    const pos = s.listPos
    if (typeof c === 'object' && c.type === 'listSong') return s.listGo(Math.min(c.index, l.entries.length - 1), 0)
    switch (c) {
      case 'listNext':
        if (!pos) s.listGo(0, 0)
        else if (pos.slide < slidesOf(pos.entry) - 1) s.listGo(pos.entry, pos.slide + 1)
        else if (pos.entry < l.entries.length - 1) s.listGo(pos.entry + 1, 0)
        break
      case 'listPrev':
        if (!pos) break
        if (pos.slide > 0) s.listGo(pos.entry, pos.slide - 1)
        else if (pos.entry > 0) s.listGo(pos.entry - 1, Math.max(0, slidesOf(pos.entry - 1) - 1))
        break
      case 'listNextSong':
        s.listGo(pos ? Math.min(pos.entry + 1, l.entries.length - 1) : 0, 0)
        break
      case 'listPrevSong':
        s.listGo(pos ? Math.max(pos.entry - 1, 0) : 0, 0)
        break
      case 'listClear':
        set({ listHidden: !s.listHidden })
        s.pushList()
        break
    }
  },

  pushList() {
    const s = get()
    const api = window.api
    if (!api || !s.settings) return
    const l = s.setlist
    const entry = l && s.listPos ? l.entries[s.listPos.entry] : undefined
    const song = entry ? s.songs.get(entry.songId) : undefined
    const slides = song && entry ? songSlides(song, entry.id) : []
    const slide = s.listPos ? slides[Math.min(s.listPos.slide, slides.length - 1)] : undefined
    const cfg = s.settings.obsBlocks.liederliste
    const scene = s.scenes.find((x) => x.id === (cfg?.sceneId || 'bauchbinde')) ?? s.scenes[0]
    const raw: RawFrame = {
      sceneId: scene?.id ?? null,
      itemType: 'song',
      layers: scene?.layers ?? [],
      content: slide && !s.listHidden ? slide.content : { kind: 'blank' },
      contentKey: slide && !s.listHidden ? slide.id : 'blank',
      blackout: false,
      hideContent: false,
      hideMedia: false,
      transitionMs: s.settings.transitionMs
    }
    const info = {
      list: l?.name ?? '',
      song: song?.title ?? '',
      slide: s.listPos ? s.listPos.slide + 1 : 0,
      slides: slides.length,
      songIndex: s.listPos?.entry ?? -1,
      songs: l?.entries.length ?? 0,
      hidden: s.listHidden
    }
    void api.setListLive(raw, info).then((f) => set({ listFrame: f }))
  },

  async capturePhoto() {
    const cfg = get().settings?.photo
    if (!cfg || get().photoBusy) return
    set({ photoBusy: true })
    try {
      const info = await takePhoto(cfg, (n) => set({ photoCountdown: n }))
      get().notify(cfg.autoSend ? `📸 Foto aufgenommen und gesendet (${info.name})` : `📸 Foto aufgenommen: ${info.name}`)
      window.dispatchEvent(new CustomEvent('photo-taken', { detail: info }))
    } catch (e) {
      get().notify(`Kamera: ${(e as Error).message}`, 'error')
    } finally {
      set({ photoBusy: false, photoCountdown: 0 })
    }
  },

  sheetBookSaved(book) {
    set((s) => ({ sheets: new Map(s.sheets).set(book.id, book) }))
    void window.api!.listSheetSongs().then((sheetSongs) => set({ sheetSongs }))
    get().pushLive()
  },

  songSaved(song) {
    set((s) => ({ songs: new Map(s.songs).set(song.id, song) }))
    void get().refreshLibrary()
  }
}))

export const selectedItem = (s: State): EventItem | undefined => s.event?.items.find((i) => i.id === s.selectedItemId)
export const liveItem = (s: State): EventItem | undefined => (s.live ? s.event?.items.find((i) => i.id === s.live!.itemId) : undefined)
