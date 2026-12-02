import type {
  PhotoInfo, PhotoState, Setlist, SetlistSummary, BibleInfo, BibleLookup, SheetBook, SheetSongSummary, CountdownState, DisplayInfo, EventSummary, LiveFrame, PptxInfo, PresentationConfig, RemoteCommand, Scene,
  RawFrame, ServerInfo, Settings, SongImportOptions, ShowEvent, Song, SongSummary, StageInfo, SyncResult
} from '../shared/types'

export type PptxLoadResult =
  | { status: 'ready'; info: PptxInfo }
  | { status: 'render'; pdfPath: string; mtimeMs: number; notes: string[]; notesAll: string[] }
  | { status: 'error'; error: string }

type Off = () => void

export interface PptxTools { libreOffice: string | null; keynote: boolean; powerpoint: boolean; order: ('powerpoint' | 'keynote' | 'libreoffice')[] }

export interface Api {
  platform: string
  getSettings(): Promise<Settings>
  saveSettings(patch: Partial<Settings>): Promise<{ settings: Settings; shortcutErrors: string[]; ndiError: string }>
  setWebdavPassword(pw: string): Promise<void>
  savePhoto(bytes: Uint8Array, send: boolean): Promise<PhotoInfo>
  listPhotos(): Promise<PhotoInfo[]>
  getPhoto(): Promise<PhotoState>
  photoPath(name: string): Promise<string>
  sendPhoto(name: string): Promise<PhotoState>
  setPhotoVisible(v: boolean): Promise<PhotoState>
  deletePhoto(name: string): Promise<void>
  onPhoto(fn: (s: PhotoState) => void): Off
  listSetlists(): Promise<SetlistSummary[]>
  getSetlist(id: string): Promise<Setlist | null>
  saveSetlist(l: Setlist): Promise<Setlist>
  deleteSetlist(id: string): Promise<void>
  setListLive(raw: RawFrame, info: { list: string; song: string; slide: number; slides: number; songIndex: number; songs: number; hidden: boolean }): Promise<LiveFrame>
  listSongs(): Promise<SongSummary[]>
  getSong(id: string): Promise<Song | null>
  saveSong(song: Song): Promise<Song>
  deleteSong(id: string): Promise<void>
  importSongs(paths: string[], opts?: SongImportOptions): Promise<{ imported: Song[]; added: number; updated: number; errors: string[] }>
  songFilesIn(dir: string): Promise<string[]>
  renameSongbook(oldName: string, newName: string): Promise<number>
  listEvents(): Promise<EventSummary[]>
  getEvent(id: string): Promise<ShowEvent | null>
  saveEvent(ev: ShowEvent): Promise<ShowEvent>
  deleteEvent(id: string): Promise<void>
  listScenes(): Promise<Scene[]>
  saveScene(s: Scene): Promise<Scene>
  deleteScene(id: string): Promise<void>
  openFiles(opts: { title: string; extensions: string[]; multi: boolean }): Promise<string[]>
  openFolder(title: string): Promise<string | null>
  saveText(opts: { title: string; defaultName: string; content: string }): Promise<string | null>
  pathForFile(f: File): string
  filesExist(paths: string[]): Promise<Record<string, boolean>>
  fileMtime(path: string): Promise<number>
  showItem(p: string): Promise<void>
  openPath(p: string): Promise<string>
  openExternal(url: string): Promise<void>
  loadPptx(path: string, force?: boolean): Promise<PptxLoadResult>
  savePptx(path: string, mtimeMs: number, notes: string[], pngs: Uint8Array[]): Promise<PptxInfo>
  pptxTools(): Promise<PptxTools>
  openInPowerPoint(path: string): Promise<void>
  mediaUrls(paths: string[]): Promise<{ base: string; urls: Record<string, string> }>
  askCamera(): Promise<boolean>
  setLive(raw: RawFrame, stage: StageInfo): Promise<LiveFrame>
  listDisplays(): Promise<DisplayInfo[]>
  startPresentation(cfg: PresentationConfig): Promise<{ ok: boolean; message: string }>
  stopPresentation(): Promise<void>
  presentationState(): Promise<{ output: boolean; stage: boolean }>
  serverInfo(): Promise<ServerInfo>
  syncNow(): Promise<SyncResult>
  testSync(): Promise<SyncResult>
  listSheetBooks(): Promise<SheetBook[]>
  listSheetSongs(): Promise<SheetSongSummary[]>
  getSheetBook(id: string): Promise<SheetBook | null>
  saveSheetBook(b: SheetBook): Promise<SheetBook>
  deleteSheetBook(id: string): Promise<void>
  importSheetPdf(path: string): Promise<{ id: string; pdfPath: string }>
  sheetPageStatus(id: string, pages: number[]): Promise<{ pdfPath: string; have: Record<number, string>; missing: number[] }>
  saveSheetPages(id: string, entries: { page: number; png: Uint8Array }[]): Promise<Record<number, string>>
  ndiStatus(): Promise<{ available: boolean; path: string; error: string; senders: string[] }>
  listBibles(): Promise<BibleInfo[]>
  lookupBible(id: string, ref: string): Promise<BibleLookup>
  importBibles(paths: string[]): Promise<{ imported: BibleInfo[]; errors: string[] }>
  getCountdown(): Promise<CountdownState>
  countdownCommand(cmd: RemoteCommand): Promise<CountdownState>
  onCountdown(fn: (c: CountdownState) => void): Off
  onCommand(fn: (c: RemoteCommand) => void): Off
  onLiveFrame(fn: (f: LiveFrame) => void): Off
  onPresentationChanged(fn: (s: { output: boolean; stage: boolean }) => void): Off
  onDisplaysChanged(fn: (d: DisplayInfo[]) => void): Off
  onPptxChanged(fn: (path: string) => void): Off
  onLibraryChanged(fn: () => void): Off
  onSyncResult(fn: (r: SyncResult) => void): Off
}

declare global {
  interface Window { api?: Api }
}
