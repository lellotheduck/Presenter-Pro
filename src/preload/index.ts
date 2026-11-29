import { contextBridge, ipcRenderer, webUtils } from 'electron'

const invoke = (ch: string) => (...args: unknown[]) => ipcRenderer.invoke(ch, ...args)
const on = (ch: string) => (fn: (...args: unknown[]) => void) => {
  const listener = (_e: unknown, ...args: unknown[]): void => fn(...args)
  ipcRenderer.on(ch, listener)
  return () => ipcRenderer.removeListener(ch, listener)
}

const api = {
  platform: process.platform,
  getSettings: invoke('settings:get'),
  saveSettings: invoke('settings:save'),
  setWebdavPassword: invoke('settings:setWebdavPassword'),
  listSongs: invoke('songs:list'),
  getSong: invoke('songs:get'),
  saveSong: invoke('songs:save'),
  deleteSong: invoke('songs:delete'),
  importSongs: invoke('songs:import'),
  listEvents: invoke('events:list'),
  getEvent: invoke('events:get'),
  saveEvent: invoke('events:save'),
  deleteEvent: invoke('events:delete'),
  listScenes: invoke('scenes:list'),
  saveScene: invoke('scenes:save'),
  deleteScene: invoke('scenes:delete'),
  openFiles: invoke('dialog:openFiles'),
  openFolder: invoke('dialog:openFolder'),
  saveText: invoke('dialog:saveText'),
  pathForFile: (f: File) => webUtils.getPathForFile(f),
  filesExist: invoke('files:exist'),
  fileMtime: invoke('files:mtime'),
  showItem: invoke('shell:showItem'),
  openPath: invoke('shell:openPath'),
  openExternal: invoke('shell:openExternal'),
  loadPptx: invoke('pptx:load'),
  savePptx: invoke('pptx:save'),
  pptxTools: invoke('pptx:tools'),
  openInPowerPoint: invoke('pptx:openInPowerPoint'),
  mediaUrls: invoke('media:urls'),
  askCamera: invoke('media:askCamera'),
  setLive: invoke('live:set'),
  listDisplays: invoke('displays:list'),
  startPresentation: invoke('presentation:start'),
  stopPresentation: invoke('presentation:stop'),
  presentationState: invoke('presentation:state'),
  serverInfo: invoke('server:info'),
  syncNow: invoke('sync:now'),
  testSync: invoke('sync:test'),
  listSheetBooks: invoke('sheets:books'),
  listSheetSongs: invoke('sheets:songs'),
  getSheetBook: invoke('sheets:get'),
  saveSheetBook: invoke('sheets:save'),
  deleteSheetBook: invoke('sheets:delete'),
  importSheetPdf: invoke('sheets:importPdf'),
  sheetPageStatus: invoke('sheets:pageStatus'),
  saveSheetPages: invoke('sheets:savePages'),
  ndiStatus: invoke('ndi:status'),
  listBibles: invoke('bible:list'),
  lookupBible: invoke('bible:lookup'),
  importBibles: invoke('bible:import'),
  getCountdown: invoke('countdown:get'),
  countdownCommand: invoke('countdown:command'),
  onCountdown: on('countdown:changed'),
  onCommand: on('remote:command'),
  onLiveFrame: on('live:frame'),
  onPresentationChanged: on('presentation:changed'),
  onDisplaysChanged: on('displays:changed'),
  onPptxChanged: on('pptx:changed'),
  onLibraryChanged: on('library:changed'),
  onSyncResult: on('sync:result')
}

contextBridge.exposeInMainWorld('api', api)
