// FFmpeg (mitgeliefert über ffmpeg-static): Einzelbild und Live-Vorschau aus dem RTSP-Stream der Kamera.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'

export function ffmpegPath(): string | null {
  const cands: string[] = []
  if (process.env.PRESENTER_FFMPEG) cands.push(process.env.PRESENTER_FFMPEG)
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const p = require('ffmpeg-static') as string | null
    if (p) cands.push(p.replace('app.asar', 'app.asar.unpacked'), p)
  } catch {
    /* nicht installiert */
  }
  cands.push('/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg', 'C:\\ffmpeg\\bin\\ffmpeg.exe')
  return cands.find((c) => existsSync(c)) ?? null
}

/** Zugangsdaten in die RTSP-Adresse einsetzen (falls dort noch keine stehen) */
export function rtspWithAuth(url: string, user: string, pass: string): string {
  if (!user || /^rtsps?:\/\/[^/]*@/.test(url)) return url
  return url.replace(/^(rtsps?:\/\/)/, `$1${encodeURIComponent(user)}:${encodeURIComponent(pass)}@`)
}

const rtspArgs = (url: string): string[] => (/^rtsps?:/.test(url) ? ['-rtsp_transport', 'tcp'] : [])

/** Holt ein Einzelbild (JPEG, volle Auflösung) aus einem Videostream */
export function grabFrame(url: string, timeoutMs = 12000): Promise<Buffer> {
  const bin = ffmpegPath()
  if (!bin) return Promise.reject(new Error('FFmpeg nicht gefunden – RTSP-Bild nicht möglich.'))
  return new Promise((resolve, reject) => {
    const p = spawn(bin, ['-hide_banner', '-loglevel', 'error', ...rtspArgs(url), '-i', url, '-frames:v', '1', '-q:v', '2', '-f', 'image2pipe', '-vcodec', 'mjpeg', 'pipe:1'], { windowsHide: true })
    const chunks: Buffer[] = []
    let err = ''
    const timer = setTimeout(() => {
      p.kill('SIGKILL')
      reject(new Error('Kamera-Stream antwortet nicht (Zeitüberschreitung). RTSP-Adresse prüfen.'))
    }, timeoutMs)
    p.stdout.on('data', (d: Buffer) => chunks.push(d))
    p.stderr.on('data', (d: Buffer) => (err += d.toString()))
    p.on('error', (e) => {
      clearTimeout(timer)
      reject(e)
    })
    p.on('close', (code) => {
      clearTimeout(timer)
      const buf = Buffer.concat(chunks)
      if (buf.length > 100 && buf[0] === 0xff && buf[1] === 0xd8) resolve(buf)
      else {
        const msg = err.trim().split('\n').pop() ?? `Code ${code}`
        reject(new Error(/401|Unauthorized/i.test(msg) ? 'RTSP-Anmeldung fehlgeschlagen – Benutzername/Passwort prüfen.' : `RTSP: ${msg}`))
      }
    })
  })
}

/** Live-Vorschau: Videostream → MJPEG über HTTP (verkleinert, ca. 10 Bilder/s) */
export function streamMjpeg(url: string, req: IncomingMessage, res: ServerResponse, small = false): boolean {
  const bin = ffmpegPath()
  if (!bin) return false
  const p = spawn(
    bin,
    ['-hide_banner', '-loglevel', 'error', ...rtspArgs(url), '-i', url, '-an', '-vf', small ? 'scale=640:-2,fps=8' : 'scale=1280:-2,fps=10', '-q:v', small ? '8' : '6', '-f', 'mpjpeg', 'pipe:1'],
    { windowsHide: true }
  )
  res.writeHead(200, { 'Content-Type': 'multipart/x-mixed-replace; boundary=ffmpeg', 'Cache-Control': 'no-store' })
  p.stdout.pipe(res)
  const stop = (): void => {
    if (!p.killed) p.kill('SIGKILL')
  }
  req.on('close', stop)
  p.on('close', () => res.end())
  p.on('error', () => res.end())
  return true
}

/** Breite × Höhe aus einem JPEG lesen (für die Anzeige im Verbindungstest) */
export function jpegSize(buf: Buffer): { w: number; h: number } | null {
  let i = 2
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) return null
    const marker = buf[i + 1]
    const len = buf.readUInt16BE(i + 2)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) }
    i += 2 + len
  }
  return null
}
