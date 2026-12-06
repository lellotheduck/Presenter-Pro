import { BLOCKS, defaultBlockConfig } from './obs.ts'
import type { CountdownConfig, Scene, SceneLayer, Settings, TextStyle } from './types.ts'

export const DEFAULT_TEXT_STYLE: TextStyle = {
  fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif',
  fontSize: 72,
  fontWeight: 600,
  color: '#ffffff',
  align: 'center',
  valign: 'middle',
  lineHeight: 1.25,
  shadow: true,
  outline: 0,
  uppercase: false,
  padding: 80,
  boxColor: ''
}

export function newId(prefix = ''): string {
  const r = Math.random().toString(36).slice(2, 8)
  return `${prefix}${Date.now().toString(36)}${r}`
}

export function contentLayer(over: Partial<SceneLayer> = {}): SceneLayer {
  return {
    id: newId('l'),
    name: 'Inhalt (Folie / Liedtext)',
    type: 'content',
    visible: true,
    x: 0,
    y: 0,
    w: 100,
    h: 100,
    opacity: 1,
    fit: 'contain',
    style: { ...DEFAULT_TEXT_STYLE },
    ...over
  }
}

export function defaultScenes(): Scene[] {
  const now = new Date().toISOString()
  return [
    {
      id: 'vollbild',
      name: 'Vollbild',
      updatedAt: now,
      layers: [
        { id: 'bg', name: 'Hintergrund', type: 'color', visible: true, x: 0, y: 0, w: 100, h: 100, opacity: 1, fit: 'fill', color: '#000000' },
        contentLayer({ id: 'content' })
      ]
    },
    {
      id: 'bibel',
      name: 'Bibelstelle',
      updatedAt: now,
      layers: [
        { id: 'bg', name: 'Hintergrund', type: 'color', visible: true, x: 0, y: 0, w: 100, h: 100, opacity: 1, fit: 'fill', color: '#101820' },
        contentLayer({
          id: 'content',
          name: 'Verstext',
          x: 6,
          y: 8,
          w: 88,
          h: 66,
          style: { ...DEFAULT_TEXT_STYLE, fontSize: 64, fontWeight: 500, lineHeight: 1.35, padding: 20 }
        }),
        {
          id: 'caption',
          name: 'Bibelstelle',
          type: 'caption',
          visible: true,
          x: 6,
          y: 76,
          w: 88,
          h: 14,
          opacity: 1,
          fit: 'contain',
          style: { ...DEFAULT_TEXT_STYLE, fontSize: 44, fontWeight: 400, color: '#c9d6ff', align: 'right', valign: 'top', padding: 20, italic: true }
        }
      ]
    },
    {
      id: 'countdown',
      name: 'Countdown (Beamer)',
      updatedAt: now,
      layers: [
        { id: 'bg', name: 'Hintergrund', type: 'color', visible: true, x: 0, y: 0, w: 100, h: 100, opacity: 1, fit: 'fill', color: '#000000' },
        { id: 'cd', name: 'Countdown', type: 'countdown', visible: true, x: 0, y: 0, w: 100, h: 100, opacity: 1, fit: 'contain' }
      ]
    },
    {
      id: 'noten',
      name: 'Noten',
      updatedAt: now,
      layers: [
        { id: 'bg', name: 'Hintergrund (weiß)', type: 'color', visible: true, x: 0, y: 0, w: 100, h: 100, opacity: 1, fit: 'fill', color: '#ffffff' },
        contentLayer({ id: 'content', name: 'Noten', x: 1.5, y: 2, w: 97, h: 96 })
      ]
    },
    {
      id: 'foto',
      name: 'Kamera-Foto',
      updatedAt: now,
      layers: [
        { id: 'bg', name: 'Hintergrund', type: 'color', visible: true, x: 0, y: 0, w: 100, h: 100, opacity: 1, fit: 'fill', color: '#000000' },
        { id: 'photo', name: 'Kamera-Foto', type: 'photo', visible: true, x: 0, y: 0, w: 100, h: 100, opacity: 1, fit: 'contain' }
      ]
    },
    {
      id: 'bauchbinde',
      name: 'Bauchbinde (für OBS)',
      updatedAt: now,
      layers: [
        contentLayer({
          id: 'content',
          x: 5,
          y: 72,
          w: 90,
          h: 24,
          style: { ...DEFAULT_TEXT_STYLE, fontSize: 52, padding: 24, boxColor: 'rgba(0,0,0,0.65)' }
        })
      ]
    }
  ]
}

export function defaultCountdown(): CountdownConfig {
  return {
    title: 'Der Gottesdienst beginnt in',
    endText: 'Herzlich willkommen!',
    minutes: 5,
    titleSize: 56,
    style: { ...DEFAULT_TEXT_STYLE, fontSize: 220, fontWeight: 700, padding: 40 }
  }
}

export const CAMERA_POSITION_NAMES = ['Kanzel', 'Chor', 'Alles']

export function defaultSettings(libraryPath: string): Settings {
  return {
    libraryPath,
    storageMode: 'folder',
    webdav: { url: '', username: '', remotePath: '/StageDeck', hasPassword: false, autoSync: true },
    serverPort: 5055,
    allowNetwork: false,
    shortcutsEnabled: true,
    shortcuts: {
      next: 'Control+Alt+Right',
      prev: 'Control+Alt+Left',
      nextItem: 'Control+Alt+Down',
      prevItem: 'Control+Alt+Up',
      black: 'Control+Alt+B',
      clear: 'Control+Alt+C',
      clearAll: 'Control+Alt+X'
    },
    presentation: { outputDisplayId: null, stageDisplayId: null },
    stage: { enabled: false, mode: 'window' },
    camera: {
      source: 'ip',
      host: '',
      port: 52381,
      protocol: 'visca-udp',
      username: 'admin',
      hasPassword: false,
      presets: [
        { name: 'Kanzel', number: 1, url: '' },
        { name: 'Chor', number: 2, url: '' },
        { name: 'Alles', number: 3, url: '' }
      ],
      imageSource: 'auto',
      onvifPort: 2000,
      rtspUrl: 'rtsp://{host}:554/1',
      snapshotUrl: '',
      liveUrl: '',
      openOnStart: false,
      miniLive: true
    },
    photo: { camera: '', width: 3840, height: 1920, countdown: 0, autoSend: true, display: 'contain', panSeconds: 60, keepOpen: false, fileOutput: { enabled: true, folder: '', fileName: 'aktuell.jpg' } },
    mode: 'standalone',
    obsTarget: 'local',
    obsBlocks: Object.fromEntries(BLOCKS.map((b) => [b.id, defaultBlockConfig(b.id)])) as Settings['obsBlocks'],
    ndiLibPath: '',
    audioOutput: '',
    transitionMs: 300,
    defaultSceneId: 'vollbild',
    seededScenes: [],
    countdown: defaultCountdown()
  }
}
