import { app, BrowserWindow, dialog, globalShortcut, ipcMain, Menu, screen, session, shell, systemPreferences } from 'electron'
import { cpSync, existsSync, mkdirSync, statSync, watch, writeFileSync, type FSWatcher } from 'node:fs'
import { join } from 'node:path'
import type { DisplayInfo, PresentationConfig, RemoteCommand, Settings, SongImportOptions, StageInfo } from '@shared/types'
import * as lib from './library'
import { getSettings, saveSettings, setCameraPassword, setWebdavPassword } from './settings'
import { execFile } from 'node:child_process'
import { baseUrl, mediaUrl, serverInfo, startServer, stopServer } from './server'
import { addCountdown, getCountdown, getPhoto, refreshCountdown, refreshPhoto, setCameraStatus, setListFrame, setPhoto, setFrame, setPresenting, setStage, startCountdown, stopCountdown, type RawFrame } from './live'
import { importBibles, listBibles, lookup } from './bible'
import * as sheets from './sheets'
import * as photos from './photos'
import { photoFileInfo, writePhotoFile } from './photoFile'
import * as cam from './camera'
import { setCameraHandler } from './server'
import { ndiStatus, stopNdi, updateNdi } from './ndi'
import { onLiveChange, setObs, setScenes } from './live'
import { syncNow, testConnection } from './webdav'

const isDev = !app.isPackaged && !!process.env.ELECTRON_RENDERER_URL
let mainWindow: BrowserWindow | null = null
let outputWindow: BrowserWindow | null = null
let stageWindow: BrowserWindow | null = null

const preload = join(__dirname, '../preload/index.js')
const rendererDir = join(__dirname, '../renderer')

// ------------------------------------------------------------------ Fenster

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 920,
    minWidth: 1100,
    minHeight: 680,
    title: 'StageDeck',
    backgroundColor: '#16181d',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    show: false,
    webPreferences: { preload, sandbox: false, backgroundThrottling: false }
  })
  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
    stopPresentation()
    app.quit()
  })
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })
  if (isDev) void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL!)
  else void mainWindow.loadFile(join(rendererDir, 'index.html'))
}

function displayList(): DisplayInfo[] {
  const primary = screen.getPrimaryDisplay().id
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id,
    label: d.label || `Bildschirm ${i + 1}`,
    width: Math.round(d.size.width * d.scaleFactor),
    height: Math.round(d.size.height * d.scaleFactor),
    primary: d.id === primary
  }))
}

function createPresentationWindow(displayId: number, page: 'output' | 'stage'): BrowserWindow | null {
  const display = screen.getAllDisplays().find((d) => d.id === displayId)
  if (!display) return null
  const { x, y, width, height } = display.bounds
  const win = new BrowserWindow({
    x,
    y,
    width,
    height,
    frame: false,
    show: false,
    backgroundColor: '#000000',
    title: page === 'output' ? 'StageDeck – Ausgabe' : 'StageDeck – Bühnenansicht',
    enableLargerThanScreen: true,
    hasShadow: false,
    skipTaskbar: true,
    webPreferences: { preload, sandbox: false, backgroundThrottling: false }
  })
  win.setMenuBarVisibility(false)
  win.once('ready-to-show', () => {
    win.setBounds(display.bounds)
    if (process.platform === 'darwin') win.setSimpleFullScreen(true)
    else win.setFullScreen(true)
    // Ausgabe nicht fokussieren, damit Tastatur & andere Programme frei bleiben
    win.showInactive()
    if (page === 'output') win.setAlwaysOnTop(true, 'screen-saver')
  })
  void win.loadURL(`${baseUrl()}/${page}?window=1`)
  return win
}

function startPresentation(cfg: PresentationConfig): { ok: boolean; message: string } {
  stopPresentation()
  saveSettings({ presentation: cfg })
  if (cfg.outputDisplayId == null) return { ok: false, message: 'Bitte einen Bildschirm für die Ausgabe wählen.' }
  outputWindow = createPresentationWindow(cfg.outputDisplayId, 'output')
  if (!outputWindow) return { ok: false, message: 'Der gewählte Bildschirm ist nicht verfügbar.' }
  outputWindow.on('closed', () => {
    outputWindow = null
    notifyPresentation()
  })
  if (cfg.stageDisplayId != null && cfg.stageDisplayId !== cfg.outputDisplayId) {
    stageWindow = createPresentationWindow(cfg.stageDisplayId, 'stage')
    stageWindow?.on('closed', () => {
      stageWindow = null
      notifyPresentation()
    })
  }
  notifyPresentation()
  return { ok: true, message: '' }
}

function stopPresentation(): void {
  for (const w of [outputWindow, stageWindow]) if (w && !w.isDestroyed()) w.destroy()
  outputWindow = null
  stageWindow = null
  notifyPresentation()
}

function presentationState(): { output: boolean; stage: boolean } {
  return { output: !!outputWindow, stage: !!stageWindow }
}

function notifyPresentation(): void {
  setPresenting(!!outputWindow)
  mainWindow?.webContents.send('presentation:changed', presentationState())
}

// ------------------------------------------------------------------ Fernsteuerung

function sendCommand(cmd: RemoteCommand): void {
  if (typeof cmd === 'object' && cmd.type === 'countdown') {
    if (cmd.action === 'stop') stopCountdown()
    else if (cmd.action === 'add') addCountdown(Number(cmd.value) || 0)
    else if (cmd.action === 'until') startCountdown({ until: cmd.value })
    else startCountdown({ minutes: cmd.value ? Number(cmd.value) : undefined })
    mainWindow?.webContents.send('countdown:changed', getCountdown())
    return
  }
  if (cmd === 'photo') return void cam.capturePhoto().then((r) => !r.ok && broadcastAll('camera:error', r.error))
  if (cmd === 'cameraLive') return cam.toggleLive()
  if (typeof cmd === 'object' && cmd.type === 'cameraPreset') return void cam.gotoPosition(cmd.index).then((r) => !r.ok && broadcastAll('camera:error', r.error))
  if (typeof cmd === 'object' && cmd.type === 'photoVisible') {
    const cur = getPhoto()
    setPhoto({ visible: cmd.value === 'toggle' ? !cur.visible : cmd.value })
    return
  }
  mainWindow?.webContents.send('remote:command', cmd)
}

function broadcastAll(channel: string, payload: unknown): void {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(channel, payload)
}

function loadRendererInto(win: BrowserWindow, hash: string): void {
  if (isDev) void win.loadURL(`${process.env.ELECTRON_RENDERER_URL}#/${hash}`)
  else void win.loadFile(join(rendererDir, 'index.html'), { hash: `/${hash}` })
}

function registerShortcuts(): string[] {
  globalShortcut.unregisterAll()
  const s = getSettings()
  if (!s.shortcutsEnabled) return []
  const failed: string[] = []
  // Nur die Präsentations-Befehle – die Kamera wird bewusst nicht per Tastenkürzel gesteuert
  const allowed = ['next', 'prev', 'nextItem', 'prevItem', 'black', 'clear', 'clearAll']
  for (const [cmd, acc] of Object.entries(s.shortcuts)) {
    if (!acc || !allowed.includes(cmd)) continue
    try {
      if (!globalShortcut.register(acc, () => sendCommand(cmd as RemoteCommand))) failed.push(acc)
    } catch {
      failed.push(acc)
    }
  }
  return failed
}

// ------------------------------------------------------------------ Bibliothek überwachen (z. B. Nextcloud-Sync-Client)

let libWatchers: FSWatcher[] = []
let libTimer: NodeJS.Timeout | undefined
function watchLibrary(): void {
  libWatchers.forEach((w) => w.close())
  libWatchers = []
  for (const kind of ['songs', 'events', 'scenes', 'sheets', 'setlists'] as const) {
    try {
      const w = watch(lib.libDir(kind), () => {
        clearTimeout(libTimer)
        libTimer = setTimeout(() => {
          mainWindow?.webContents.send('library:changed')
          broadcastScenes()
        }, 800)
      })
      w.on('error', () => {})
      libWatchers.push(w)
    } catch {
      /* ignorieren */
    }
  }
}

async function syncAndNotify(): Promise<void> {
  const r = await syncNow()
  if (r.downloaded > 0) mainWindow?.webContents.send('library:changed')
  mainWindow?.webContents.send('sync:result', r)
}

let syncTimer: NodeJS.Timeout | undefined
function scheduleSync(): void {
  const s = getSettings()
  if (s.storageMode !== 'webdav' || !s.webdav.autoSync) return
  clearTimeout(syncTimer)
  syncTimer = setTimeout(() => void syncAndNotify(), 2000)
}

// ------------------------------------------------------------------ OBS-/NDI-Bausteine

/** Szenen mit aufgelösten Medien-URLs an die Ausgabeseiten schicken (für Bausteine mit eigener Szene) */
function broadcastScenes(): void {
  try {
    setScenes(Object.fromEntries(lib.listScenes().map((sc) => [sc.id, sc.layers.map(({ path, ...l }) => ({ ...l, src: path ? mediaUrl(path) : undefined }))])))
  } catch {
    /* Bibliothek nicht lesbar */
  }
}

function broadcastObs(): void {
  const s = getSettings()
  setObs({ blocks: s.obsBlocks, audioOutput: s.audioOutput })
}

function applyNdi(): string {
  const s = getSettings()
  return updateNdi(s.obsBlocks, s.ndiLibPath, baseUrl())
}

// ------------------------------------------------------------------ IPC

function registerIpc(): void {
  const handle = <T extends unknown[], R>(ch: string, fn: (...args: T) => R): void => {
    ipcMain.handle(ch, (_e, ...args) => fn(...(args as T)))
  }

  handle('settings:get', () => getSettings())
  handle('settings:save', async (patch: Partial<Settings>) => {
    const before = getSettings()
    const s = saveSettings(patch)
    if (patch.libraryPath && patch.libraryPath !== before.libraryPath) {
      mkdirSync(s.libraryPath, { recursive: true })
      watchLibrary()
      mainWindow?.webContents.send('library:changed')
    }
    let shortcutErrors: string[] = []
    if (patch.shortcuts || patch.shortcutsEnabled !== undefined) shortcutErrors = registerShortcuts()
    if (patch.countdown) refreshCountdown()
    if (patch.photo) {
      refreshPhoto()
      // Bilddatei gerade eingeschaltet → aktuelles Foto sofort hineinschreiben
      const cur = getPhoto()
      if (patch.photo.fileOutput?.enabled && !before.photo.fileOutput.enabled && cur.name) writePhotoFile(photos.photoPath(cur.name))
    }
    if (patch.camera) {
      setCameraStatus(cam.cameraState())
      broadcastAll('camera:state', cam.cameraState())
    }
    let ndiError = ''
    if (patch.obsBlocks || patch.audioOutput !== undefined || patch.ndiLibPath !== undefined) {
      broadcastObs()
      ndiError = applyNdi()
    }
    if ((patch.serverPort && patch.serverPort !== before.serverPort) || (patch.allowNetwork !== undefined && patch.allowNetwork !== before.allowNetwork)) {
      await stopServer()
      await launchServer()
      stopNdi()
      ndiError = applyNdi()
    }
    return { settings: s, shortcutErrors, ndiError }
  })
  handle('settings:setWebdavPassword', (pw: string) => setWebdavPassword(pw))

  handle('app:info', () => ({ version: app.getVersion(), electron: process.versions.electron, platform: process.platform, arch: process.arch }))
  handle('app:openLegal', (file: string) => {
    const allowed = ['THIRD_PARTY_NOTICES.md', 'DATENSCHUTZ.md', 'RECHTLICHES.md', 'LICENSE.txt']
    if (!allowed.includes(file)) return
    const dir = app.isPackaged ? join(process.resourcesPath, 'licenses') : app.getAppPath()
    const devName = file === 'LICENSE.txt' ? 'LICENSE' : file
    return shell.openPath(app.isPackaged ? join(dir, file) : join(dir, devName))
  })

  handle('camera:preset', (i: number) => cam.gotoPosition(i))
  handle('camera:photo', () => cam.capturePhoto())
  handle('camera:live', (on?: boolean) => cam.toggleLive(on))
  handle('camera:mini', (open?: boolean) => cam.toggleMiniWindow(open))
  handle('camera:test', () => cam.testCamera())
  handle('camera:state', () => cam.cameraState())
  // Fehler der USB-Aufnahme (läuft im Hauptfenster) an alle Fenster melden
  handle('camera:reportError', (msg: string) => broadcastAll('camera:error', msg))
  handle('settings:setCameraPassword', (pw: string) => setCameraPassword(pw))

  handle('photo:save', (bytes: Uint8Array, send: boolean) => {
    const info = photos.savePhoto(bytes)
    if (send) setPhoto({ name: info.name, url: mediaUrl(photos.photoPath(info.name)), takenAt: info.takenAt, visible: true })
    // Allen Fenstern melden (auch dem kleinen Kamera-Fenster)
    broadcastAll('photo:taken', info)
    return info
  })
  handle('photo:list', () => photos.listPhotos())
  handle('photo:fileInfo', () => photoFileInfo())
  handle('photo:fileFolder', async () => {
    const r = await dialog.showOpenDialog(mainWindow!, { title: 'Ordner für die OBS-Bilddatei wählen', properties: ['openDirectory', 'createDirectory'] })
    if (r.canceled || !r.filePaths[0]) return null
    const s = getSettings()
    saveSettings({ photo: { ...s.photo, fileOutput: { ...s.photo.fileOutput, folder: r.filePaths[0] } } })
    const cur = getPhoto()
    if (cur.name) writePhotoFile(photos.photoPath(cur.name))
    return photoFileInfo()
  })
  handle('photo:get', () => getPhoto())
  handle('photo:path', (name: string) => photos.photoPath(name))
  handle('photo:send', (name: string) => {
    const info = photos.listPhotos(1000).find((p) => p.name === name)
    return setPhoto({ name, url: mediaUrl(photos.photoPath(name)), takenAt: info?.takenAt ?? null, visible: true })
  })
  handle('photo:visible', (v: boolean) => setPhoto({ visible: v }))
  handle('photo:delete', (name: string) => {
    photos.deletePhoto(name)
    if (getPhoto().name === name) setPhoto({ name: null, url: null, takenAt: null, visible: false })
    scheduleSync()
  })

  handle('setlists:list', () => lib.listSetlists())
  handle('setlists:get', (id: string) => lib.readSetlist(id))
  handle('setlists:save', (l) => {
    const r = lib.saveSetlist(l as never)
    scheduleSync()
    return r
  })
  handle('setlists:delete', (id: string) => {
    lib.deleteSetlist(id)
    scheduleSync()
  })
  handle('live:setList', (raw: RawFrame, info: Parameters<typeof setListFrame>[1]) => setListFrame(raw, info, mediaUrl))

  handle('songs:list', () => lib.listSongs())
  handle('songs:get', (id: string) => lib.readSong(id))
  handle('songs:save', (song) => {
    const r = lib.saveSong(song as never)
    scheduleSync()
    return r
  })
  handle('songs:delete', (id: string) => {
    lib.deleteSong(id)
    scheduleSync()
  })
  handle('songs:filesIn', (dir: string) => lib.songFilesIn(dir))
  handle('songs:renameBook', (oldName: string, newName: string) => {
    const n = lib.renameSongbook(oldName, newName)
    scheduleSync()
    return n
  })
  handle('songs:import', (paths: string[], opts?: SongImportOptions) => {
    const r = lib.importSongFiles(paths, opts)
    scheduleSync()
    return r
  })

  handle('events:list', () => lib.listEvents())
  handle('events:get', (id: string) => lib.readEvent(id))
  handle('events:save', (ev) => {
    const r = lib.saveEvent(ev as never)
    scheduleSync()
    return r
  })
  handle('events:delete', (id: string) => {
    lib.deleteEvent(id)
    scheduleSync()
  })

  handle('scenes:list', () => lib.listScenes())
  handle('scenes:save', (scene) => {
    const r = lib.saveScene(scene as never)
    scheduleSync()
    broadcastScenes()
    return r
  })
  handle('scenes:delete', (id: string) => {
    lib.deleteScene(id)
    scheduleSync()
    broadcastScenes()
  })

  handle('dialog:openFiles', async (opts: { title: string; extensions: string[]; multi: boolean }) => {
    const r = await dialog.showOpenDialog(mainWindow!, {
      title: opts.title,
      properties: opts.multi ? ['openFile', 'multiSelections'] : ['openFile'],
      filters: opts.extensions.length ? [{ name: opts.title, extensions: opts.extensions }] : []
    })
    return r.canceled ? [] : r.filePaths
  })
  handle('dialog:openFolder', async (title: string) => {
    const r = await dialog.showOpenDialog(mainWindow!, { title, properties: ['openDirectory', 'createDirectory'] })
    return r.canceled ? null : r.filePaths[0]
  })

  handle('dialog:saveText', async (opts: { title: string; defaultName: string; content: string }) => {
    const r = await dialog.showSaveDialog(mainWindow!, {
      title: opts.title,
      defaultPath: join(app.getPath('documents'), opts.defaultName),
      filters: [{ name: 'Text', extensions: ['txt'] }]
    })
    if (r.canceled || !r.filePath) return null
    writeFileSync(r.filePath, opts.content, 'utf8')
    return r.filePath
  })
  handle('files:exist', (paths: string[]) => Object.fromEntries(paths.map((p) => [p, existsSync(p)])))
  handle('files:mtime', (path: string) => (existsSync(path) ? statSync(path).mtimeMs : 0))
  handle('shell:showItem', (p: string) => shell.showItemInFolder(p))
  handle('shell:openPath', (p: string) => shell.openPath(p))
  handle('shell:openExternal', (url: string) => shell.openExternal(url))

  handle('media:urls', (paths: string[]) => ({
    base: baseUrl(),
    urls: Object.fromEntries(paths.map((p) => [p, mediaUrl(p)]))
  }))
  handle('media:askCamera', async () =>
    process.platform === 'darwin' ? systemPreferences.askForMediaAccess('camera') : true
  )

  handle('live:set', (raw: RawFrame, stage: StageInfo) => {
    setStage(stage)
    const frame = setFrame(raw, mediaUrl)
    mainWindow?.webContents.send('live:frame', frame)
    return frame
  })

  handle('displays:list', () => displayList())
  handle('presentation:start', (cfg: PresentationConfig) => startPresentation(cfg))
  handle('presentation:stop', () => stopPresentation())
  handle('presentation:state', () => presentationState())

  handle('server:info', () => serverInfo())
  handle('sync:now', async () => {
    const r = await syncNow()
    if (r.downloaded > 0) mainWindow?.webContents.send('library:changed')
    return r
  })
  handle('sync:test', () => testConnection())
  handle('shortcuts:register', () => registerShortcuts())

  handle('sheets:books', () => sheets.listBooks())
  handle('sheets:songs', () => sheets.listSheetSongs())
  handle('sheets:get', (id: string) => sheets.readBook(id))
  handle('sheets:save', (book) => {
    const r = sheets.saveBook(book as never)
    scheduleSync()
    return r
  })
  handle('sheets:delete', (id: string) => {
    sheets.deleteBook(id)
    scheduleSync()
  })
  handle('sheets:importPdf', (path: string) => sheets.importPdf(path))
  handle('sheets:pageStatus', (id: string, pages: number[]) => sheets.pageStatus(id, pages))
  handle('sheets:savePages', (id: string, entries: { page: number; png: Uint8Array }[]) => sheets.savePages(id, entries))

  handle('ndi:status', () => ndiStatus(getSettings().ndiLibPath))

  handle('bible:list', () => listBibles())
  handle('bible:lookup', (id: string, ref: string) => lookup(id, ref))
  handle('bible:import', (paths: string[]) => importBibles(paths))

  handle('countdown:get', () => getCountdown())
  handle('countdown:command', (cmd: RemoteCommand) => {
    sendCommand(cmd)
    return getCountdown()
  })
}

async function launchServer(): Promise<void> {
  const s = getSettings()
  try {
    const port = await startServer({
      port: s.serverPort,
      allowNetwork: s.allowNetwork,
      rendererDir,
      devUrl: isDev ? process.env.ELECTRON_RENDERER_URL : undefined,
      onCommand: sendCommand
    })
    if (port !== s.serverPort) console.warn(`Port ${s.serverPort} belegt – verwende ${port}`)
  } catch (e) {
    dialog.showErrorBox('Server konnte nicht starten', (e as Error).message)
  }
}

function buildMenu(): void {
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(process.platform === 'darwin'
      ? [{ role: 'appMenu' as const, label: 'StageDeck' }]
      : []),
    { role: 'fileMenu', label: 'Ablage' },
    { role: 'editMenu', label: 'Bearbeiten' },
    {
      label: 'Darstellung',
      submenu: [{ role: 'reload', label: 'Neu laden' }, { role: 'toggleDevTools', label: 'Entwicklerwerkzeuge' }, { type: 'separator' }, { role: 'togglefullscreen', label: 'Vollbild' }]
    },
    { role: 'windowMenu', label: 'Fenster' }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

// ------------------------------------------------------------------ Start

app.setName('StageDeck')

// Umbenennung „Presenter-Pro“ → „StageDeck“: vorhandene Einstellungen einmalig übernehmen
// (gespeicherte Passwörter müssen danach einmal neu eingegeben werden, da der Schlüsselbund-Eintrag neu ist)
try {
  const oldDir = join(app.getPath('appData'), 'Presenter-Pro')
  const newDir = app.getPath('userData')
  if (existsSync(join(oldDir, 'settings.json')) && !existsSync(join(newDir, 'settings.json'))) {
    mkdirSync(newDir, { recursive: true })
    for (const f of ['settings.json', 'sync-state.json']) if (existsSync(join(oldDir, f))) cpSync(join(oldDir, f), join(newDir, f))
    for (const d of ['bibles', 'cache']) if (existsSync(join(oldDir, d))) cpSync(join(oldDir, d), join(newDir, d), { recursive: true })
  }
} catch (e) {
  console.warn('Übernahme der alten Einstellungen fehlgeschlagen:', e)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(async () => {
    mkdirSync(getSettings().libraryPath, { recursive: true })
    session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(permission === 'media' || permission === 'fullscreen'))
    // Kamera-Namen ohne vorheriges Öffnen einer Kamera auslesen dürfen (sonst geht z. B. das Licht der MacBook-Kamera an)
    session.defaultSession.setPermissionCheckHandler((_wc, permission) => permission === 'media' || permission === 'fullscreen')
    buildMenu()
    registerIpc()
    await launchServer()
    cam.initCamera({
      preload,
      loadRenderer: loadRendererInto,
      baseUrl,
      mediaUrl,
      forwardPhoto: () => mainWindow?.webContents.send('remote:command', 'photo'),
      broadcast: broadcastAll,
      statusChanged: () => setCameraStatus(cam.cameraState())
    })
    setCameraHandler(cam.handleCameraHttp)
    // Jede Änderung am gesendeten Foto an alle Fenster (Hauptfenster, Kamera-Fenster) weitergeben
    onLiveChange((kind, payload) => {
      if (kind === 'photo') broadcastAll('photo:changed', payload)
    })
    setCameraStatus(cam.cameraState())
    broadcastScenes()
    broadcastObs()
    const ndiErr = applyNdi()
    if (ndiErr) console.warn('NDI:', ndiErr)
    createMainWindow()
    if (getSettings().camera.openOnStart) cam.toggleMiniWindow(true)
    registerShortcuts()
    watchLibrary()
    scheduleSync()

    const onDisplays = (): void => {
      mainWindow?.webContents.send('displays:changed', displayList())
      const ids = new Set(screen.getAllDisplays().map((d) => d.id))
      const cfg = getSettings().presentation
      if (outputWindow && cfg.outputDisplayId != null && !ids.has(cfg.outputDisplayId)) stopPresentation()
    }
    screen.on('display-added', onDisplays)
    screen.on('display-removed', onDisplays)
    screen.on('display-metrics-changed', onDisplays)
  })

  app.on('will-quit', () => {
    cam.closeCameraWindows()
    globalShortcut.unregisterAll()
    void stopServer()
  })
  app.on('window-all-closed', () => app.quit())
}
