import type { BlockConfig, BlockId } from './obs.ts'
// Gemeinsame Datentypen für Haupt-, Preload- und Renderer-Prozess.

/** Ein Abschnitt eines Liedes, z. B. Strophe 1 oder Refrain. */
export interface SongSection {
  /** OpenLyrics-Kennung, z. B. "v1", "c", "b" */
  key: string
  /** Folien dieses Abschnitts (jede Folie = mehrere Zeilen Text) */
  slides: string[]
}

export interface Song {
  /** Dateiname ohne Endung – eindeutig innerhalb der Bibliothek */
  id: string
  title: string
  author: string
  copyright: string
  ccli: string
  /** Reihenfolge der Abschnitte, z. B. ["v1","c","v2","c"] – leer = Reihenfolge der Abschnitte */
  verseOrder: string[]
  sections: SongSection[]
  keywords: string
  /** Liedermappen / Liederbücher mit Nummer, z. B. { name: "Feiern & Loben", entry: "123" } */
  songbooks: SongbookRef[]
  updatedAt: string
}

export interface SongbookRef { name: string; entry: string }

export type SongSummary = Pick<Song, 'id' | 'title' | 'author' | 'ccli' | 'updatedAt' | 'songbooks'> & { firstLine: string }

export interface SongImportOptions {
  /** Mappe, in die importiert wird ('' = keine) */
  songbook: string
  /** Was tun, wenn es ein Lied mit gleichem Titel schon gibt */
  duplicates: 'addToBook' | 'new' | 'overwrite'
}

/** Textstil des Inhalts (Liedtext / Textfolien) – gehört zur Inhaltsebene einer Szene */
export interface TextStyle {
  fontFamily: string
  fontSize: number // in px bezogen auf 1920×1080
  fontWeight: number
  color: string
  align: 'left' | 'center' | 'right'
  valign: 'top' | 'middle' | 'bottom'
  lineHeight: number
  shadow: boolean
  outline: number // px
  uppercase: boolean
  italic?: boolean
  padding: number // px
  boxColor: string // Hintergrundbox hinter dem Text ('' = keine)
}

export type LayerType = 'content' | 'caption' | 'countdown' | 'photo' | 'image' | 'video' | 'color' | 'text' | 'web' | 'camera'

export interface SceneLayer {
  id: string
  name: string
  type: LayerType
  visible: boolean
  /** Position und Größe in Prozent der Ausgabe */
  x: number
  y: number
  w: number
  h: number
  opacity: number // 0–1
  fit: 'cover' | 'contain' | 'fill'
  path?: string // image/video
  loop?: boolean
  muted?: boolean
  color?: string // color
  text?: string // text
  url?: string // web
  deviceId?: string // camera
  style?: TextStyle // content/text
}

export interface Scene {
  id: string
  name: string
  /** Ebenen von unten nach oben */
  layers: SceneLayer[]
  updatedAt: string
}

export type EventItemType = 'song' | 'media' | 'text' | 'bible' | 'sheet' | 'scene' | 'header'

interface BaseItem {
  id: string
  type: EventItemType
  title: string
  notes: string
  /** Optional: beim Live-Schalten automatisch diese Szene aktivieren */
  sceneId?: string
}
export interface SongItem extends BaseItem { type: 'song'; songId: string }
export interface MediaItem extends BaseItem { type: 'media'; path: string; loop: boolean }
export interface TextItem extends BaseItem { type: 'text'; slides: { text: string; notes: string }[] }
export interface BibleItem extends BaseItem {
  type: 'bible'
  /** Eingegebene Stelle, z. B. "Joh 3,16-18" */
  reference: string
  translation: string
  versesPerSlide: number
  showNumbers: boolean
  showTranslation: boolean
  /** Folien: Verstext + Quellenangabe (frei bearbeitbar) */
  slides: { text: string; caption: string }[]
}
export interface SheetItem extends BaseItem {
  type: 'sheet'
  bookId: string
  songId: string
  /** Höchstens so viele Notenzeilen gleichzeitig (0 = automatisch, so viele wie passen) */
  maxSystems: number
}
export interface SceneItem extends BaseItem { type: 'scene' }
export interface HeaderItem extends BaseItem { type: 'header' }
export type EventItem = SongItem | MediaItem | TextItem | BibleItem | SheetItem | SceneItem | HeaderItem

export interface ShowEvent {
  id: string
  name: string
  date: string // YYYY-MM-DD
  items: EventItem[]
  updatedAt: string
}

export type EventSummary = Pick<ShowEvent, 'id' | 'name' | 'date' | 'updatedAt'> & { itemCount: number }

/** Inhalt einer einzelnen Folie */
/** Eine Notenzeile (System) als Ausschnitt einer Seite; Koordinaten als Anteil der Seite (0–1) */
export interface SheetSystem { id: string; page: number; x: number; y: number; w: number; h: number }

/** Notenbuch (auch ein einzelnes Lied ist ein „Buch“ mit einem Lied) */
export interface SheetBook {
  id: string
  name: string
  /** Seitengrößen in PDF-Punkten */
  pages: { w: number; h: number }[]
  /** alle Notenzeilen in Lesereihenfolge */
  systems: SheetSystem[]
  /** Lieder: beginnen bei einer Notenzeile, enden vor dem nächsten Lied */
  songs: { id: string; title: string; startSystemId: string }[]
  updatedAt: string
}

export interface SheetSongSummary { bookId: string; bookName: string; songId: string; title: string; systemCount: number }

/** Notenzeile für die Anzeige: Seitenbild + Ausschnitt; ar = Seitenbreite / Seitenhöhe */
export interface SheetLine { src: string; x: number; y: number; w: number; h: number; ar: number }

export type SlideContent =
  | { kind: 'sheet'; lines: SheetLine[]; start: number; count: number }
  | { kind: 'text'; text: string; caption?: string }
  | { kind: 'image'; path: string }
  | { kind: 'video'; path: string; loop: boolean }
  | { kind: 'blank' }

export interface Slide {
  id: string
  label: string
  /** Abschnittsgruppe, z. B. "Refrain" – für Farbe/Beschriftung */
  group?: string
  content: SlideContent
  notes: string
}


/** Medienreferenz, aufgelöst für die Ausgabe (URL über den lokalen Server) */
export type ResolvedContent =
  | { kind: 'sheet'; lines: SheetLine[]; start: number; count: number }
  | { kind: 'text'; text: string; caption?: string }
  | { kind: 'image'; url: string }
  | { kind: 'video'; url: string; loop: boolean }
  | { kind: 'blank' }

export interface ResolvedLayer extends Omit<SceneLayer, 'path'> { src?: string }

/** Was die Ausgabefenster / OBS anzeigen */
export interface LiveFrame {
  sceneId: string | null
  itemType?: EventItemType
  layers: ResolvedLayer[]
  content: ResolvedContent
  /** Schlüssel ändert sich bei jeder neuen Folie (für Überblendung) */
  contentKey: string
  blackout: boolean
  hideContent: boolean
  hideMedia: boolean
  transitionMs: number
}

/** Was die Bühnenansicht (Notizen) / Stream Deck anzeigt */
export interface StageInfo {
  eventName: string
  itemTitle: string
  slideLabel: string
  slideIndex: number
  slideCount: number
  currentText: string
  nextText: string
  nextLabel: string
  notes: string
  message: string
}

export type RemoteCommand =
  | 'next' | 'prev' | 'nextItem' | 'prevItem' | 'first'
  | 'clear' | 'black' | 'clearAll' | 'hideMedia'
  | 'listNext' | 'listPrev' | 'listNextSong' | 'listPrevSong' | 'listClear'
  | 'photo' | 'cameraLive'
  | { type: 'photoVisible'; value: boolean | 'toggle' }
  | { type: 'cameraPreset'; index: number }
  | { type: 'listSong'; index: number }
  | { type: 'goto'; index: number }
  | { type: 'scene'; name: string }
  | { type: 'item'; index: number }
  | { type: 'countdown'; action: 'start' | 'stop' | 'until' | 'add'; value?: string }

export interface DisplayInfo {
  id: number
  label: string
  width: number
  height: number
  primary: boolean
}

export interface PresentationConfig {
  outputDisplayId: number | null
  stageDisplayId: number | null
}

export interface Shortcuts {
  next: string
  prev: string
  nextItem: string
  prevItem: string
  black: string
  clear: string
  clearAll: string
}

export interface Settings {
  /** Ordner der Bibliothek (Lieder, Ereignisse, Szenen) – z. B. im Nextcloud-Sync-Ordner */
  libraryPath: string
  storageMode: 'folder' | 'webdav'
  webdav: { url: string; username: string; remotePath: string; hasPassword: boolean; autoSync: boolean }
  serverPort: number
  allowNetwork: boolean
  shortcutsEnabled: boolean
  shortcuts: Shortcuts
  presentation: PresentationConfig
  /** Betriebsart: eigenständig (StageDeck steuert die Anzeige) oder über OBS (liefert nur Bausteine) */
  mode: 'standalone' | 'obs'
  /** Bei „über OBS“: wo läuft OBS bzw. wie kommen die Bausteine dorthin */
  obsTarget: 'local' | 'network' | 'ndi'
  /** Einzelne Ausgaben für OBS / NDI */
  obsBlocks: Record<BlockId, BlockConfig>
  /** NDI: eigener Pfad zur NDI-Bibliothek (leer = automatisch suchen) */
  ndiLibPath: string
  /** Tonausgabe der Videos in den Ausgabefenstern (Gerätename, z. B. „Dante Virtual Soundcard“; leer = Standard) */
  audioOutput: string
  /** Kamera-Foto (z. B. 360°-Kamera) */
  photo: PhotoConfig
  /** Netzwerk-Kamera (PTZ) für Positionen und Standbild */
  camera: CameraConfig
  /** Bühnenansicht für Bühnenmonitore */
  stage: { enabled: boolean; mode: 'window' | 'web' }
  transitionMs: number
  defaultSceneId: string | null
  /** Standard-Szenen, die bereits einmal angelegt wurden (gelöschte nicht neu anlegen) */
  seededScenes: string[]
  countdown: CountdownConfig
}

export interface SyncResult { ok: boolean; downloaded: number; uploaded: number; message: string }

export interface ServerInfo { port: number; addresses: string[] }

/** Live-Bild vor dem Auflösen der Dateipfade (vom Steuerfenster an den Hauptprozess) */
export interface RawFrame {
  sceneId: string | null
  /** Art des live geschalteten Elements (für die einzelnen OBS-Bausteine) */
  itemType?: EventItemType
  layers: SceneLayer[]
  content: SlideContent
  contentKey: string
  blackout: boolean
  hideContent: boolean
  hideMedia: boolean
  transitionMs: number
}

export interface CountdownConfig {
  title: string
  endText: string
  minutes: number
  style: TextStyle
  titleSize: number
}

/** Countdown-Zustand (läuft unabhängig von der Hauptausgabe) */
export interface CountdownState {
  running: boolean
  /** Zielzeitpunkt (ms seit 1970, Uhr des StageDeck-Rechners) */
  target: number | null
  serverNow: number
  config: CountdownConfig
}

export interface BibleInfo { id: string; name: string; short: string; builtin: boolean }

export interface BibleVerse { book: number; chapter: number; verse: number; text: string }

export interface BibleLookup {
  ok: boolean
  error?: string
  /** formatiert, z. B. "Johannes 3,16–18" */
  reference: string
  verses: BibleVerse[]
}

/** Liederliste: im Vorfeld zusammengestellte Lieder, läuft unabhängig vom Ablauf auf eigener Ausgabe */
export interface Setlist {
  id: string
  name: string
  date: string
  entries: { id: string; songId: string }[]
  updatedAt: string
}
export type SetlistSummary = Pick<Setlist, 'id' | 'name' | 'date' | 'updatedAt'> & { count: number }

export interface PhotoConfig {
  /** Kamera (Name; leer = Standardkamera) */
  camera: string
  /** gewünschte Auflösung – die Kamera liefert die nächstmögliche */
  width: number
  height: number
  /** Countdown vor der Aufnahme in Sekunden (0 = sofort) */
  countdown: number
  /** neues Foto sofort an die Ausgabe senden */
  autoSend: boolean
  /** Darstellung: ganzes Bild, füllend, oder 360°-Schwenk (für Panoramabilder) */
  display: 'contain' | 'cover' | 'pan'
  /** Dauer einer vollen Umdrehung beim Schwenk (Sekunden) */
  panSeconds: number
  /** Kamera dauerhaft bereithalten (sofortige Aufnahme, Kamera bleibt an) */
  keepOpen: boolean
  /** Foto zusätzlich als feste Bilddatei für eine OBS-Bildquelle schreiben */
  fileOutput: { enabled: boolean; folder: string; fileName: string }
}

/** Aktuell gesendetes Foto */
export interface PhotoState {
  name: string | null
  url: string | null
  takenAt: string | null
  visible: boolean
  config: PhotoConfig
}

export interface PhotoInfo { name: string; takenAt: string; size: number }

export type CameraProtocol = 'onvif' | 'visca-udp' | 'visca-udp-raw' | 'visca-tcp' | 'http'

export interface CameraConfig {
  /** Woher das Foto kommt: Netzwerk-Kamera (IP) oder USB-Kamera am Rechner */
  source: 'ip' | 'usb'
  host: string
  port: number
  protocol: CameraProtocol
  username: string
  hasPassword: boolean
  /** Die drei Positionen: Name, Nummer in der Kamera, bei HTTP der Befehl */
  presets: { name: string; number: number; url: string }[]
  /** Woher das Foto kommt: automatisch (ONVIF, sonst RTSP), ONVIF, RTSP-Stream oder eigene Standbild-Adresse */
  imageSource: 'auto' | 'onvif' | 'rtsp' | 'url'
  /** ONVIF-Port (z. B. 2000 bei Chameye) – für Standbild/Positionen per ONVIF */
  onvifPort: number
  /** RTSP-Adresse des Hauptstreams ({host} = Kamera-Adresse) */
  rtspUrl: string
  /** Adresse für ein Standbild (bei Bildquelle „eigene Adresse“) */
  snapshotUrl: string
  /** optional: MJPEG-Adresse für die Live-Kontrolle (sonst schnelle Standbilder) */
  liveUrl: string
  /** Kamera-Fenster beim Start öffnen */
  openOnStart: boolean
  /** Live-Bild der Kamera im Kamera-Fenster anzeigen */
  miniLive: boolean
}
