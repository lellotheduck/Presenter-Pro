// Lokaler HTTP- und WebSocket-Server:
//  • /output, /stage      → Ausgabe als Webseite (OBS-Browserquelle, Ausgabefenster)
//  • /media/<token>/...   → Bilder, Videos, PPTX-Folien für die Ausgabe
//  • /api/<befehl>        → Fernsteuerung (Stream Deck, Bitfocus Companion, curl …)
//  • /ws                  → Live-Status und Befehle in Echtzeit
import { createHash, randomBytes } from 'node:crypto'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { networkInterfaces } from 'node:os'
import { extname, join, normalize, resolve } from 'node:path'
import { WebSocketServer, type WebSocket } from 'ws'
import type { RemoteCommand, ServerInfo } from '@shared/types'
import { getCountdown, getListFrame, getObs, getPhoto, getScenes, getStatus, onLiveChange, getFrame, getStage } from './live'
import { BLOCKS } from '@shared/obs'

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.bmp': 'image/bmp',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
  '.heic': 'image/heic',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav'
}

const SECRET = randomBytes(16).toString('hex')
const mediaTokens = new Map<string, string>()

let server: Server | null = null
let wss: WebSocketServer | null = null
let currentPort = 0
let rendererDir = ''
let devUrl = ''
let commandHandler: (c: RemoteCommand) => void = () => {}
let cameraHandler: ((req: IncomingMessage, res: ServerResponse, path: string) => Promise<boolean>) | null = null
export function setCameraHandler(h: typeof cameraHandler): void {
  cameraHandler = h
}

/** Gibt den (relativen) Pfad zurück, unter dem die Datei ausgeliefert wird. Nur registrierte Dateien sind abrufbar. */
export function mediaUrl(path: string): string {
  const token = createHash('sha256').update(SECRET + path).digest('hex').slice(0, 24)
  mediaTokens.set(token, path)
  const name = encodeURIComponent(path.split(/[\\/]/).pop() ?? 'datei')
  return `/media/${token}/${name}`
}

export function serverInfo(): ServerInfo {
  const addresses = ['127.0.0.1']
  for (const list of Object.values(networkInterfaces()))
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) addresses.push(a.address)
  return { port: currentPort, addresses }
}

export function baseUrl(): string {
  return `http://127.0.0.1:${currentPort}`
}

function parseCommand(path: string, query: URLSearchParams): RemoteCommand | null {
  const [cmd, arg] = path.split('/').filter(Boolean)
  const simple = ['next', 'prev', 'nextItem', 'prevItem', 'first', 'clear', 'black', 'clearAll', 'hideMedia', 'photo', 'listNext', 'listPrev', 'listNextSong', 'listPrevSong', 'listClear']
  const found = simple.find((s) => s.toLowerCase() === (cmd ?? '').toLowerCase())
  if (found) return found as RemoteCommand
  const value = arg ?? query.get('value') ?? query.get('index') ?? query.get('name') ?? ''
  if (cmd === 'goto' || cmd === 'slide') return { type: 'goto', index: Math.max(0, parseInt(value, 10) - 1) }
  if (cmd === 'item') return { type: 'item', index: Math.max(0, parseInt(value, 10) - 1) }
  if (cmd === 'scene') return { type: 'scene', name: decodeURIComponent(value) }
  if (cmd === 'kamera') {
    // /api/kamera/position/1 · /api/kamera/live · /api/kamera/foto
    const parts = path.split('/').filter(Boolean)
    const a = (parts[1] ?? '').toLowerCase()
    if (a === 'position' || a === 'preset') {
      const n = parseInt(parts[2] ?? query.get('value') ?? '', 10)
      if (n >= 1) return { type: 'cameraPreset', index: n - 1 }
    }
    if (a === 'live') return 'cameraLive'
    if (a === 'foto' || a === 'photo') return 'photo'
    return null
  }
  if (cmd === 'foto') {
    // /api/foto · /api/foto/aufnehmen · /ein · /aus · /umschalten
    const a = (arg ?? 'aufnehmen').toLowerCase()
    if (a === 'aufnehmen' || a === 'capture') return 'photo'
    if (a === 'ein' || a === 'zeigen' || a === 'show') return { type: 'photoVisible', value: true }
    if (a === 'aus' || a === 'hide') return { type: 'photoVisible', value: false }
    if (a === 'umschalten' || a === 'toggle') return { type: 'photoVisible', value: 'toggle' }
    return null
  }
  if (cmd === 'liste') {
    // /api/liste/weiter · /zurueck · /naechstes-lied · /voriges-lied · /aus · /lied/3
    const a = (arg ?? '').toLowerCase()
    const map: Record<string, RemoteCommand> = {
      weiter: 'listNext', next: 'listNext', zurueck: 'listPrev', 'zurück': 'listPrev', prev: 'listPrev',
      'naechstes-lied': 'listNextSong', 'nächstes-lied': 'listNextSong', nextsong: 'listNextSong',
      'voriges-lied': 'listPrevSong', prevsong: 'listPrevSong', aus: 'listClear', clear: 'listClear'
    }
    if (map[a]) return map[a]
    if (a === 'lied') {
      const n = parseInt(path.split('/').filter(Boolean)[2] ?? query.get('value') ?? '', 10)
      if (n > 0) return { type: 'listSong', index: n - 1 }
    }
    return null
  }
  if (cmd === 'countdown') {
    // /api/countdown/start/5 · /api/countdown/until/10:00 · /api/countdown/stop
    const parts = path.split('/').filter(Boolean)
    const action = (parts[1] ?? 'start').toLowerCase()
    const v = parts[2] ?? query.get('value') ?? undefined
    if (action === 'stop') return { type: 'countdown', action: 'stop' }
    if (action === 'add' && v) return { type: 'countdown', action: 'add', value: v }
    if (action === 'until' && v) return { type: 'countdown', action: 'until', value: v }
    if (action === 'start') return { type: 'countdown', action: 'start', value: v }
    if (/^\d+$/.test(action)) return { type: 'countdown', action: 'start', value: action }
    if (/^\d{1,2}[:.]\d{2}$/.test(action)) return { type: 'countdown', action: 'until', value: action }
    return null
  }
  return null
}

function sendJson(res: ServerResponse, code: number, data: unknown): void {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' })
  res.end(JSON.stringify(data))
}

function serveFile(req: IncomingMessage, res: ServerResponse, file: string): void {
  if (!existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end('Nicht gefunden')
    return
  }
  const size = statSync(file).size
  const type = MIME[extname(file).toLowerCase()] ?? 'application/octet-stream'
  const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range)
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-cache' }
  if (range) {
    const start = range[1] ? parseInt(range[1], 10) : 0
    const end = range[2] ? Math.min(parseInt(range[2], 10), size - 1) : size - 1
    if (start >= size || start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end()
      return
    }
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 })
    if (req.method === 'HEAD') return void res.end()
    createReadStream(file, { start, end }).pipe(res)
  } else {
    res.writeHead(200, { ...headers, 'Content-Length': size })
    if (req.method === 'HEAD') return void res.end()
    createReadStream(file).pipe(res)
  }
}

function handle(req: IncomingMessage, res: ServerResponse): void {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const p = decodeURIComponent(url.pathname)

  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': '*' })
    return void res.end()
  }

  if (p.startsWith('/camera/') && cameraHandler) {
    void cameraHandler(req, res, p)
    return
  }

  if (p.startsWith('/media/')) {
    const token = p.split('/')[2]
    const file = mediaTokens.get(token)
    if (!file) return void res.writeHead(404).end('Unbekannte Datei')
    return serveFile(req, res, file)
  }

  if (p === '/api' || p === '/api/' || p === '/api/status') return sendJson(res, 200, getStatus())
  if (p === '/api/frame') return sendJson(res, 200, { frame: getFrame(), stage: getStage() })
  if (p.startsWith('/api/')) {
    const cmd = parseCommand(p.slice(5), url.searchParams)
    if (!cmd) return sendJson(res, 404, { ok: false, error: 'Unbekannter Befehl' })
    commandHandler(cmd)
    return sendJson(res, 200, { ok: true, command: cmd })
  }

  // Seiten: /output und /stage → Single-Page-App mit Hash-Route
  // Einzelne Bausteine: /obs/lied, /obs/bibel, /obs/noten, /obs/folien, /obs/text, /obs/countdown, /obs/alles
  const block = /^\/obs\/([a-z]+)\/?$/.exec(p)?.[1]
  if (block && BLOCKS.some((b) => b.id === block)) {
    url.searchParams.set('block', block)
    url.pathname = block === 'countdown' ? '/countdown' : block === 'foto' ? '/photo' : '/output'
    req.url = url.pathname + url.search
    return handle(req, res)
  }
  const page = /^\/(output|stage|countdown|photo|camera-live)\/?$/.exec(p)?.[1]
  if (page) {
    const qs = url.search ? url.search.slice(1) : ''
    const hash = `#/${page}${qs ? '?' + qs : ''}`
    if (devUrl) {
      const ws = `ws://127.0.0.1:${currentPort}/ws`
      res.writeHead(302, { Location: `${devUrl}${hash}${qs ? '&' : '?'}ws=${encodeURIComponent(ws)}` })
      return void res.end()
    }
    res.writeHead(302, { Location: `/index.html${hash}` })
    return void res.end()
  }
  if (p === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    return void res.end(indexPage())
  }

  if (rendererDir) {
    const file = normalize(join(rendererDir, p))
    if (file.startsWith(resolve(rendererDir))) return serveFile(req, res, file)
  }
  res.writeHead(404).end('Nicht gefunden')
}

function indexPage(): string {
  const b = baseUrl()
  return `<!doctype html><meta charset="utf-8"><title>Presenter-Pro</title>
<style>body{font-family:-apple-system,Helvetica,sans-serif;background:#16181d;color:#e8e8ea;max-width:720px;margin:40px auto;padding:0 16px;line-height:1.5}
code{background:#262a33;padding:2px 6px;border-radius:4px}a{color:#7aa7ff}</style>
<h1>Presenter-Pro</h1>
<h2>OBS-Browserquelle</h2>
<p>Einzelne Bausteine (jeweils eigene Browserquelle): ${BLOCKS.map((x) => `<br>${x.label}: <a href="/obs/${x.id}">${b}/obs/${x.id}</a>`).join('')}</p>
<p>Ausgabe: <a href="/output">${b}/output</a><br>Transparent (z. B. Bauchbinde): <code>${b}/output?transparent=1</code><br>Countdown (eigene Quelle): <a href="/countdown">${b}/countdown</a> · transparent: <code>${b}/countdown?transparent=1</code><br>Bühnenansicht mit Notizen: <a href="/stage">${b}/stage</a></p>
<h2>Fernsteuerung (Stream Deck / Companion)</h2>
<p>${['next', 'prev', 'nextItem', 'prevItem', 'clear', 'black', 'clearAll', 'goto/3', 'item/2', 'scene/Vollbild', 'status']
    .concat(['kamera/position/1', 'kamera/position/2', 'kamera/position/3', 'kamera/live', 'foto/aufnehmen', 'foto/ein', 'foto/aus', 'liste/weiter', 'liste/zurueck', 'liste/naechstes-lied', 'liste/voriges-lied', 'liste/lied/1', 'liste/aus', 'countdown/start/5', 'countdown/until/10:00', 'countdown/stop'])
    .map((c) => `<code>${b}/api/${c}</code>`)
    .join('<br>')}</p>`
}

export function startServer(opts: {
  port: number
  allowNetwork: boolean
  rendererDir: string
  devUrl?: string
  onCommand: (c: RemoteCommand) => void
}): Promise<number> {
  rendererDir = opts.rendererDir
  devUrl = opts.devUrl ?? ''
  commandHandler = opts.onCommand
  return new Promise((resolvePort, reject) => {
    const tryPort = (port: number, attempts: number): void => {
      const s = createServer(handle)
      s.once('error', (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE' && attempts > 0) tryPort(port + 1, attempts - 1)
        else reject(err)
      })
      s.listen(port, opts.allowNetwork ? '0.0.0.0' : '127.0.0.1', () => {
        server = s
        currentPort = port
        wss = new WebSocketServer({ server: s, path: '/ws' })
        wss.on('connection', onSocket)
        resolvePort(port)
      })
    }
    tryPort(opts.port, 10)
  })
}

export async function stopServer(): Promise<void> {
  for (const c of wss?.clients ?? []) c.terminate()
  wss?.close()
  await new Promise<void>((r) => (server ? server.close(() => r()) : r()))
  server = null
  wss = null
}

function onSocket(ws: WebSocket): void {
  ws.send(JSON.stringify({ type: 'frame', frame: getFrame() }))
  ws.send(JSON.stringify({ type: 'stage', stage: getStage() }))
  ws.send(JSON.stringify({ type: 'status', status: getStatus() }))
  ws.send(JSON.stringify({ type: 'countdown', countdown: getCountdown() }))
  ws.send(JSON.stringify({ type: 'scenes', scenes: getScenes() }))
  ws.send(JSON.stringify({ type: 'listframe', listframe: getListFrame() }))
  ws.send(JSON.stringify({ type: 'photo', photo: getPhoto() }))
  ws.send(JSON.stringify({ type: 'obs', obs: getObs() }))
  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(String(data)) as { type: string; command?: string; value?: string | number }
      if (msg.type === 'command' && msg.command) {
        const cmd = parseCommand(`${msg.command}/${msg.value ?? ''}`, new URLSearchParams())
        if (cmd) commandHandler(cmd)
      }
    } catch {
      /* ungültige Nachricht ignorieren */
    }
  })
}

onLiveChange((kind, payload) => {
  if (!wss) return
  const msg = JSON.stringify({ type: kind, [kind]: payload })
  for (const c of wss.clients) if (c.readyState === 1) c.send(msg)
})
