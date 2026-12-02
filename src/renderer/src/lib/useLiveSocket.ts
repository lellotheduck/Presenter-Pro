// Verbindung der Ausgabe-/Bühnenseite zum Server (funktioniert auch in OBS)
import { useEffect, useState } from 'react'
import type { LiveFrame, ResolvedLayer, StageInfo } from '@shared/types'
import type { BlockConfig, BlockId } from '@shared/obs'
import { setCountdownState } from './countdown'
import { setPhotoState } from './photo'

export function socketUrl(): string {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '')
  return q.get('ws') ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`
}

export function httpBase(): string {
  return socketUrl().replace(/^ws/, 'http').replace(/\/ws$/, '')
}

export function hashParams(): URLSearchParams {
  return new URLSearchParams(location.hash.split('?')[1] ?? '')
}

export interface ObsInfo { blocks: Record<BlockId, BlockConfig>; audioOutput: string }

export function useLiveSocket(): {
  frame: LiveFrame | null
  listFrame: LiveFrame | null
  stage: StageInfo | null
  scenes: Record<string, ResolvedLayer[]>
  obs: ObsInfo | null
  connected: boolean
  send: (cmd: string) => void
} {
  const [frame, setFrame] = useState<LiveFrame | null>(null)
  const [stage, setStage] = useState<StageInfo | null>(null)
  const [connected, setConnected] = useState(false)
  const [scenes, setScenes] = useState<Record<string, ResolvedLayer[]>>({})
  const [obs, setObs] = useState<ObsInfo | null>(null)
  const [listFrame, setListFrame] = useState<LiveFrame | null>(null)
  const [ws, setWs] = useState<WebSocket | null>(null)

  useEffect(() => {
    let socket: WebSocket | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    const connect = (): void => {
      socket = new WebSocket(socketUrl())
      socket.onopen = () => {
        setConnected(true)
        setWs(socket)
      }
      socket.onmessage = (e) => {
        const msg = JSON.parse(e.data as string)
        if (msg.type === 'frame') setFrame(msg.frame)
        if (msg.type === 'stage') setStage(msg.stage)
        if (msg.type === 'countdown') setCountdownState(msg.countdown)
        if (msg.type === 'scenes') setScenes(msg.scenes ?? {})
        if (msg.type === 'obs') setObs(msg.obs)
        if (msg.type === 'listframe') setListFrame(msg.listframe)
        if (msg.type === 'photo') setPhotoState(msg.photo)
      }
      socket.onclose = () => {
        setConnected(false)
        if (!stopped) timer = setTimeout(connect, 1000)
      }
    }
    connect()
    return () => {
      stopped = true
      clearTimeout(timer)
      socket?.close()
    }
  }, [])

  const send = (command: string): void => {
    ws?.readyState === 1 && ws.send(JSON.stringify({ type: 'command', command }))
  }
  return { frame, listFrame, stage, scenes, obs, connected, send }
}
