import type { EventItem, Slide } from './types.ts'

const VIDEO_EXT = /\.(mp4|m4v|mov|webm|mkv|avi)$/i
export const isVideo = (p: string): boolean => VIDEO_EXT.test(p)
export const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'heic', 'tif', 'tiff', 'svg']
export const VIDEO_EXTS = ['mp4', 'm4v', 'mov', 'webm', 'mkv']

export function itemSlides(item: EventItem): Slide[] {
  switch (item.type) {
    case 'media':
      return [
        {
          id: `${item.id}:0`,
          label: isVideo(item.path) ? 'Video' : 'Bild',
          content: isVideo(item.path)
            ? { kind: 'video', path: item.path, loop: item.loop }
            : { kind: 'image', path: item.path },
          notes: ''
        }
      ]
    case 'text':
      return item.slides.map((s, i) => ({
        id: `${item.id}:${i}`,
        label: `Text ${i + 1}`,
        content: { kind: 'text', text: s.text },
        notes: s.notes
      }))
    case 'bible':
      return item.slides.map((s, i) => ({
        id: `${item.id}:${i}`,
        label: s.caption || `Vers ${i + 1}`,
        group: 'Bibel',
        content: { kind: 'text', text: s.text, caption: s.caption },
        notes: ''
      }))
    case 'scene':
      return [{ id: `${item.id}:0`, label: 'Szene', content: { kind: 'blank' }, notes: '' }]
    case 'header':
      return []
    default:
      return [] // z. B. alte Lieder-, Noten- oder PowerPoint-Elemente (nicht mehr unterstützt)
  }
}

export function slideText(s: Slide | undefined): string {
  if (!s) return ''
  if (s.content.kind === 'text') return s.content.caption ? `${s.content.text}\n— ${s.content.caption}` : s.content.text
  return `[${s.label}]`
}

export function fileName(p: string): string {
  return p.split(/[\\/]/).pop() ?? p
}

export function baseName(p: string): string {
  return fileName(p).replace(/\.[^.]+$/, '')
}
