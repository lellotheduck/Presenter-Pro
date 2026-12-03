// Stream-Deck-Plugin (Elgato SDK v2, Node.js) für Presenter-Pro.
// Verbindet sich per WebSocket mit Presenter-Pro und schickt Befehle; zeigt Folienstand auf den Tasten.
import WebSocket from 'ws'

interface Settings { scene?: string; minutes?: string; position?: string; host?: string; port?: string }
interface Status { camera?: { presets?: string[]; lastPreset?: number; live?: boolean }; photo?: { name: string | null; visible: boolean }; list?: { song: string; slide: number; slides: number; songIndex: number; songs: number; hidden: boolean }; presenting: boolean; slide: number; slides: number; slideLabel: string; blackout: boolean; hideContent: boolean; item: string }

const arg = (name: string): string => process.argv[process.argv.indexOf(name) + 1] ?? ''
const sdPort = arg('-port')
const pluginUUID = arg('-pluginUUID')
const registerEvent = arg('-registerEvent')

const contexts = new Map<string, { action: string; settings: Settings }>()
let status: Status | null = null
let countdown: { target: number | null; offset: number } = { target: null, offset: 0 }
let cdTimer: NodeJS.Timeout | undefined
let pp: WebSocket | null = null
let ppTarget = ''

const sd = new WebSocket(`ws://127.0.0.1:${sdPort}`)
sd.on('open', () => sd.send(JSON.stringify({ event: registerEvent, uuid: pluginUUID })))
sd.on('message', (raw) => {
  const msg = JSON.parse(String(raw))
  const { event, context, action, payload } = msg
  if (event === 'willAppear') {
    contexts.set(context, { action, settings: payload?.settings ?? {} })
    ensurePresenter()
    render()
  } else if (event === 'willDisappear') {
    contexts.delete(context)
  } else if (event === 'didReceiveSettings') {
    const c = contexts.get(context)
    if (c) c.settings = payload?.settings ?? {}
    ensurePresenter()
    render()
  } else if (event === 'keyDown') {
    const c = contexts.get(context) ?? { action, settings: payload?.settings ?? {} }
    const cmd = action.split('.').pop() as string
    if (!pp || pp.readyState !== WebSocket.OPEN) {
      sd.send(JSON.stringify({ event: 'showAlert', context }))
      ensurePresenter()
      return
    }
    if (cmd === 'countdown') {
      const running = countdown.target !== null && countdown.target > Date.now() + countdown.offset
      pp.send(JSON.stringify({ type: 'command', command: 'countdown', value: running ? 'stop' : `start/${c.settings.minutes || ''}` }))
    } else if (cmd === 'cameraPreset') {
      pp.send(JSON.stringify({ type: 'command', command: 'kamera', value: `position/${c.settings.position || '1'}` }))
    } else if (cmd === 'cameraLive') {
      pp.send(JSON.stringify({ type: 'command', command: 'kamera', value: 'live' }))
    } else if (cmd === 'photoToggle') {
      pp.send(JSON.stringify({ type: 'command', command: 'foto', value: 'umschalten' }))
    } else if (cmd === 'scene') pp.send(JSON.stringify({ type: 'command', command: 'scene', value: c.settings.scene ?? '' }))
    else pp.send(JSON.stringify({ type: 'command', command: cmd }))
  }
})

function target(): string {
  // Erste Taste mit eigenen Einstellungen bestimmt den Rechner
  const s = [...contexts.values()].map((c) => c.settings).find((x) => x.host || x.port) ?? {}
  return `ws://${s.host || '127.0.0.1'}:${s.port || '5055'}/ws`
}

let retry: NodeJS.Timeout | undefined
function ensurePresenter(): void {
  const t = target()
  if (pp && ppTarget === t && pp.readyState <= WebSocket.OPEN) return
  pp?.removeAllListeners()
  pp?.terminate()
  ppTarget = t
  pp = new WebSocket(t)
  pp.on('message', (raw) => {
    const msg = JSON.parse(String(raw))
    if (msg.type === 'status') {
      status = msg.status
      render()
    }
    if (msg.type === 'countdown') {
      countdown = { target: msg.countdown.target, offset: msg.countdown.serverNow - Date.now() }
      clearInterval(cdTimer)
      if (countdown.target) cdTimer = setInterval(render, 1000)
      render()
    }
  })
  pp.on('close', () => {
    status = null
    render()
    clearTimeout(retry)
    retry = setTimeout(ensurePresenter, 2000)
  })
  pp.on('error', () => {
    /* close folgt */
  })
}

function setTitle(context: string, title: string): void {
  sd.send(JSON.stringify({ event: 'setTitle', context, payload: { title, target: 0 } }))
}

function render(): void {
  for (const [ctx, c] of contexts) {
    const cmd = c.action.split('.').pop()
    if (!status) {
      if (cmd === 'cameraPreset') {
        const i = Number(c.settings.position || '1') - 1
        setTitle(ctx, ['Kanzel', 'Chor', 'Alles'][i] ?? '')
        continue
      }
      setTitle(ctx, cmd === 'next' || cmd === 'prev' ? 'offline' : '')
      continue
    }
    if (cmd === 'next') setTitle(ctx, status.slides ? `${status.slide}/${status.slides}` : '')
    else if (cmd === 'listNext') setTitle(ctx, status.list && status.list.slides ? `${status.list.slide}/${status.list.slides}` : '')
    else if (cmd === 'listNextSong') setTitle(ctx, status.list && status.list.songs ? `Lied ${status.list.songIndex + 1}/${status.list.songs}` : '')
    else if (cmd === 'cameraPreset') {
      const i = Number(c.settings.position || '1') - 1
      const name = status.camera?.presets?.[i] ?? ['Kanzel', 'Chor', 'Alles'][i] ?? `Position ${i + 1}`
      setTitle(ctx, (status.camera?.lastPreset === i ? '● ' : '') + name)
    } else if (cmd === 'cameraLive') setTitle(ctx, status.camera?.live ? 'LIVE' : '')
    else if (cmd === 'photoToggle') setTitle(ctx, status.photo?.visible ? 'AN' : 'AUS')
    else if (cmd === 'listClear') setTitle(ctx, status.list?.hidden ? 'AUS' : '')
    else if (cmd === 'black') setTitle(ctx, status.blackout ? 'AN' : '')
    else if (cmd === 'clear') setTitle(ctx, status.hideContent ? 'AUS' : '')
    else if (cmd === 'scene') setTitle(ctx, c.settings.scene ?? '')
    else if (cmd === 'countdown') {
      const left = countdown.target ? Math.max(0, Math.ceil((countdown.target - (Date.now() + countdown.offset)) / 1000)) : null
      if (left === 0) clearInterval(cdTimer)
      setTitle(ctx, left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : c.settings.minutes ? `${c.settings.minutes} Min` : '')
    }
    else setTitle(ctx, '')
  }
}
