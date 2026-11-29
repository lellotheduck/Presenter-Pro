import type { Scene, SceneLayer, Settings, TextStyle } from './types.ts'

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

export function defaultSettings(libraryPath: string): Settings {
  return {
    libraryPath,
    storageMode: 'folder',
    webdav: { url: '', username: '', remotePath: '/PresenterPro', hasPassword: false, autoSync: true },
    libreOfficePath: '',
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
    transitionMs: 300,
    defaultSceneId: 'vollbild'
  }
}
