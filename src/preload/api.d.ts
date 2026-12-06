import type {
  PhotoInfo, PhotoState, BibleInfo, BibleLookup, CountdownState, DisplayInfo, EventSummary, LiveFrame, PresentationConfig, RemoteCommand, Scene,
  RawFrame, ServerInfo, Settings, ShowEvent, StageInfo, SyncResult
} from '../shared/types'

type Off = () => void

export interface PhotoFileInfo { path: string; exists: boolean; updatedAt: string | null; error: string }
export interface CamResult { ok: boolean; error?: string; message?: string }
export interface CameraState { lastPreset: number; live: boolean; mini: boolean; presets: string[]; source: string }


export interface Api {
  platform: string
  getSettings(): Promise<Settings>
  saveSettings(patch: Partial<Settings>): Promise<{ settings: Settings; shortcutErrors: string[]; ndiError: string }>
  setWebdavPassword(pw: string): Promise<void>
  appInfo(): Promise<{ version: string; electron: string; platform: string; arch: string }>
  openLegal(file: 'THIRD_PARTY_NOTICES.md' | 'DATENSCHUTZ.md' | 'RECHTLICHES.md' | 'LICENSE.txt'): Promise<string | void>
  reportCameraError(msg: string): Promise<void>
  cameraPreset(i: number): Promise<CamResult>
  cameraPhoto(): Promise<CamResult>
  cameraLive(on?: boolean): Promise<void>
  cameraMini(open?: boolean): Promise<void>
  cameraTest(): Promise<CamResult & { presets?: string[] }>
  cameraState(): Promise<CameraState>
  setCameraPassword(pw: string): Promise<void>
  onCameraState(fn: (s: CameraState) => void): Off
  onCameraError(fn: (e: string) => void): Off
  onPhotoTaken(fn: (p: PhotoInfo) => void): Off
  savePhoto(bytes: Uint8Array, send: boolean): Promise<PhotoInfo>
  listPhotos(): Promise<PhotoInfo[]>
  photoFileInfo(): Promise<PhotoFileInfo>
  choosePhotoFileFolder(): Promise<PhotoFileInfo | null>
  getPhoto(): Promise<PhotoState>
  photoPath(name: string): Promise<string>
  sendPhoto(name: string): Promise<PhotoState>
  setPhotoVisible(v: boolean): Promise<PhotoState>
  deletePhoto(name: string): Promise<void>
  onPhoto(fn: (s: PhotoState) => void): Off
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
  onLibraryChanged(fn: () => void): Off
  onSyncResult(fn: (r: SyncResult) => void): Off
}

declare global {
  interface Window { api?: Api }
}
