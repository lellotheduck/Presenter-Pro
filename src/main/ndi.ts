// NDI-Ausgabe: Jeder Baustein wird unsichtbar gezeichnet (Offscreen-Rendering) und als eigene
// NDI-Quelle gesendet. Benötigt die kostenlose NDI-Laufzeit (in den „NDI Tools“ enthalten).
// Die Bibliothek wird zur Laufzeit per FFI (koffi) geladen – keine Kompilierung nötig.
import { app, BrowserWindow, type NativeImage } from 'electron'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import koffi from 'koffi'
import { BLOCKS, type BlockConfig, type BlockId } from '@shared/obs'

const W = 1920
const H = 1080
const FPS = 30

interface NdiLib {
  sendCreate: (settings: object) => unknown
  sendVideo: (inst: unknown, frame: object) => void
  sendDestroy: (inst: unknown) => void
}

let lib: NdiLib | null = null
let libPath = ''
let libError = ''

/** Mögliche Orte der NDI-Bibliothek */
function candidates(custom: string): string[] {
  const list: string[] = []
  if (custom) list.push(custom)
  for (const env of ['NDI_RUNTIME_DIR_V6', 'NDI_RUNTIME_DIR_V5', 'NDI_RUNTIME_DIR_V4']) {
    const d = process.env[env]
    if (d) list.push(join(d, process.platform === 'darwin' ? 'libndi.dylib' : process.platform === 'win32' ? 'Processing.NDI.Lib.x64.dll' : 'libndi.so'))
  }
  if (process.platform === 'darwin') {
    list.push('/usr/local/lib/libndi.dylib', '/opt/homebrew/lib/libndi.dylib', '/Library/NDI SDK for Apple/lib/macOS/libndi.dylib', '/Library/NDI/lib/libndi.dylib')
    // NDI-Tools-Programme bringen die Bibliothek mit
    try {
      for (const a of readdirSync('/Applications').filter((n) => /ndi/i.test(n) && n.endsWith('.app'))) {
        const fw = join('/Applications', a, 'Contents', 'Frameworks')
        if (existsSync(fw)) for (const f of readdirSync(fw)) if (/^libndi.*\.dylib$/.test(f)) list.push(join(fw, f))
      }
    } catch {
      /* kein Zugriff */
    }
  } else if (process.platform === 'linux') {
    list.push('/usr/lib/libndi.so', '/usr/local/lib/libndi.so', '/usr/lib/x86_64-linux-gnu/libndi.so', '/usr/lib/aarch64-linux-gnu/libndi.so')
  } else if (process.platform === 'win32') {
    list.push('C:\\Program Files\\NDI\\NDI 6 Runtime\\v6\\Processing.NDI.Lib.x64.dll', 'C:\\Program Files\\NDI\\NDI 5 Runtime\\v5\\Processing.NDI.Lib.x64.dll')
  }
  return list
}

let types: { create: koffi.IKoffiCType; frame: koffi.IKoffiCType } | null = null

function loadLib(custom: string): NdiLib | null {
  if (lib) return lib
  libError = ''
  for (const p of candidates(custom)) {
    if (!existsSync(p)) continue
    try {
      const l = koffi.load(p)
      types ??= {
        create: koffi.struct('NDIlib_send_create_t', {
          p_ndi_name: 'const char *',
          p_groups: 'const char *',
          clock_video: 'bool',
          clock_audio: 'bool'
        }),
        frame: koffi.struct('NDIlib_video_frame_v2_t', {
          xres: 'int',
          yres: 'int',
          FourCC: 'uint32_t',
          frame_rate_N: 'int',
          frame_rate_D: 'int',
          picture_aspect_ratio: 'float',
          frame_format_type: 'int',
          timecode: 'int64_t',
          p_data: 'void *',
          line_stride_in_bytes: 'int',
          p_metadata: 'const char *',
          timestamp: 'int64_t'
        })
      }
      const init = l.func('bool NDIlib_initialize()')
      if (!init()) throw new Error('NDIlib_initialize fehlgeschlagen (Prozessor nicht unterstützt?)')
      lib = {
        sendCreate: l.func('void *NDIlib_send_create(const NDIlib_send_create_t *p_create_settings)'),
        sendVideo: l.func('void NDIlib_send_send_video_v2(void *p_instance, const NDIlib_video_frame_v2_t *p_video_data)'),
        sendDestroy: l.func('void NDIlib_send_destroy(void *p_instance)')
      }
      libPath = p
      return lib
    } catch (e) {
      libError = `${p}: ${(e as Error).message}`
    }
  }
  if (!libError) libError = 'NDI-Laufzeit nicht gefunden. Bitte die kostenlosen „NDI Tools“ installieren (ndi.video).'
  return null
}

export function ndiStatus(custom: string): { available: boolean; path: string; error: string; senders: string[] } {
  loadLib(custom)
  return { available: !!lib, path: libPath, error: lib ? '' : libError, senders: [...senders.keys()] }
}

// ------------------------------------------------------------------ Sender je Baustein

const FOURCC_BGRA = 'B'.charCodeAt(0) | ('G'.charCodeAt(0) << 8) | ('R'.charCodeAt(0) << 16) | ('A'.charCodeAt(0) << 24)
const TIMECODE_SYNTHESIZE = 9223372036854775807n

class Sender {
  private win: BrowserWindow
  private inst: unknown
  private last: { buf: Buffer; w: number; h: number } | null = null
  private lastSent = 0
  private timer: NodeJS.Timeout

  constructor(
    private ndi: NdiLib,
    readonly block: BlockId,
    url: string
  ) {
    const label = BLOCKS.find((b) => b.id === block)?.label ?? block
    this.inst = ndi.sendCreate({ p_ndi_name: `Presenter-Pro – ${label}`, p_groups: null, clock_video: false, clock_audio: false })
    if (!this.inst) throw new Error('NDI-Sender konnte nicht erstellt werden.')
    this.win = new BrowserWindow({
      width: W,
      height: H,
      show: false,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      webPreferences: { offscreen: true, backgroundThrottling: false }
    })
    this.win.webContents.setFrameRate(FPS)
    this.win.webContents.on('paint', (_e, _dirty, image) => this.onPaint(image))
    void this.win.loadURL(url)
    // NDI-Empfänger erwarten regelmäßig Bilder – bei stehendem Bild das letzte wiederholen
    this.timer = setInterval(() => {
      if (this.last && Date.now() - this.lastSent > 900) this.send(this.last)
    }, 1000)
  }

  private onPaint(image: NativeImage): void {
    let img = image
    const size = img.getSize()
    if (size.width !== W || size.height !== H) img = img.resize({ width: W, height: H, quality: 'good' }) // Retina
    this.last = { buf: img.toBitmap(), w: W, h: H }
    this.send(this.last)
  }

  private send(f: { buf: Buffer; w: number; h: number }): void {
    this.lastSent = Date.now()
    this.ndi.sendVideo(this.inst, {
      xres: f.w,
      yres: f.h,
      FourCC: FOURCC_BGRA,
      frame_rate_N: FPS * 1000,
      frame_rate_D: 1000,
      picture_aspect_ratio: f.w / f.h,
      frame_format_type: 1, // progressiv
      timecode: TIMECODE_SYNTHESIZE,
      p_data: f.buf,
      line_stride_in_bytes: f.w * 4,
      p_metadata: null,
      timestamp: 0n
    })
  }

  destroy(): void {
    clearInterval(this.timer)
    if (!this.win.isDestroyed()) this.win.destroy()
    this.ndi.sendDestroy(this.inst)
  }
}

const senders = new Map<BlockId, Sender>()

/** Startet/stoppt NDI-Sender passend zu den Einstellungen. Gibt Fehlermeldung zurück (leer = ok). */
export function updateNdi(blocks: Record<BlockId, BlockConfig>, custom: string, baseUrl: string): string {
  const wanted = (Object.keys(blocks) as BlockId[]).filter((b) => blocks[b].ndi)
  for (const [b, s] of senders) {
    if (!wanted.includes(b)) {
      s.destroy()
      senders.delete(b)
    }
  }
  if (!wanted.length) return ''
  const ndi = loadLib(custom)
  if (!ndi) return libError
  for (const b of wanted) {
    if (senders.has(b)) continue
    try {
      senders.set(b, new Sender(ndi, b, `${baseUrl}/obs/${b}?ndi=1`))
    } catch (e) {
      return (e as Error).message
    }
  }
  return ''
}

export function stopNdi(): void {
  for (const s of senders.values()) s.destroy()
  senders.clear()
}

app.on('will-quit', stopNdi)
