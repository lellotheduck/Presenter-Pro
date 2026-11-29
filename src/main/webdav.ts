// Direkte Nextcloud-Anbindung über WebDAV.
// Alternative ohne Einrichtung: die Bibliothek einfach in den Nextcloud-Sync-Ordner legen.
import { app } from 'electron'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { SyncResult } from '@shared/types'
import { DIRS } from './library'
import { getSettings, getWebdavPassword } from './settings'

interface RemoteEntry { name: string; lastModified: number }
interface FileState { remote: number; local: number }
type SyncState = Record<string, FileState>

const stateFile = (): string => join(app.getPath('userData'), 'sync-state.json')
const loadState = (): SyncState => {
  try {
    return JSON.parse(readFileSync(stateFile(), 'utf8')) as SyncState
  } catch {
    return {}
  }
}

function davBase(): { root: string; auth: string } {
  const { webdav } = getSettings()
  if (!webdav.url) throw new Error('Keine Nextcloud-Adresse eingetragen.')
  let root = webdav.url.trim().replace(/\/+$/, '')
  // Nutzer geben oft nur die Nextcloud-Adresse an → WebDAV-Pfad ergänzen
  if (!/\/remote\.php\//.test(root)) root += `/remote.php/dav/files/${encodeURIComponent(webdav.username)}`
  const remote = webdav.remotePath.split('/').filter(Boolean).map(encodeURIComponent).join('/')
  if (remote) root += '/' + remote
  const auth = 'Basic ' + Buffer.from(`${webdav.username}:${getWebdavPassword()}`).toString('base64')
  return { root, auth }
}

async function dav(method: string, url: string, auth: string, body?: Uint8Array | string, headers: Record<string, string> = {}): Promise<Response> {
  const res = await fetch(url, { method, headers: { Authorization: auth, ...headers }, body: body as BodyInit | undefined })
  if (res.status === 401) throw new Error('Anmeldung fehlgeschlagen – Benutzername oder App-Passwort prüfen.')
  return res
}

async function ensureDir(url: string, auth: string): Promise<void> {
  const res = await dav('PROPFIND', url, auth, undefined, { Depth: '0' })
  if (res.status === 404) {
    const mk = await dav('MKCOL', url, auth)
    if (!mk.ok && mk.status !== 405) throw new Error(`Ordner konnte nicht angelegt werden (${mk.status}): ${url}`)
  }
}

async function list(url: string, auth: string): Promise<RemoteEntry[]> {
  const body = '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:getlastmodified/><d:resourcetype/></d:prop></d:propfind>'
  const res = await dav('PROPFIND', url + '/', auth, body, { Depth: '1', 'Content-Type': 'application/xml' })
  if (!res.ok) throw new Error(`Ordner konnte nicht gelesen werden (${res.status})`)
  const xml = await res.text()
  const out: RemoteEntry[] = []
  for (const m of xml.matchAll(/<(?:\w+:)?response>([\s\S]*?)<\/(?:\w+:)?response>/g)) {
    const r = m[1]
    if (/<(?:\w+:)?collection\s*\/>/.test(r)) continue
    const href = /<(?:\w+:)?href>([^<]+)</.exec(r)?.[1]
    const mod = /<(?:\w+:)?getlastmodified>([^<]+)</.exec(r)?.[1]
    if (!href) continue
    const name = decodeURIComponent(href.replace(/\/$/, '').split('/').pop() ?? '')
    if (name && !name.startsWith('.')) out.push({ name, lastModified: mod ? Date.parse(mod) : 0 })
  }
  return out
}

let running: Promise<SyncResult> | null = null

export function syncNow(): Promise<SyncResult> {
  if (!running) running = doSync().finally(() => (running = null))
  return running
}

async function doSync(): Promise<SyncResult> {
  const settings = getSettings()
  if (settings.storageMode !== 'webdav') return { ok: true, downloaded: 0, uploaded: 0, message: 'Nextcloud-Sync ist nicht aktiviert.' }
  let downloaded = 0
  let uploaded = 0
  try {
    const { root, auth } = davBase()
    const state = loadState()
    const newState: SyncState = {}
    await ensureDir(root, auth)
    for (const dirName of Object.values(DIRS)) {
      const remoteDir = `${root}/${encodeURIComponent(dirName)}`
      const localDir = join(settings.libraryPath, dirName)
      mkdirSync(localDir, { recursive: true })
      await ensureDir(remoteDir, auth)
      const remote = new Map((await list(remoteDir, auth)).map((e) => [e.name, e]))
      const local = new Map(
        readdirSync(localDir)
          .filter((f) => !f.startsWith('.'))
          .map((f) => [f, Math.round(statSync(join(localDir, f)).mtimeMs)])
      )
      const names = new Set([...remote.keys(), ...local.keys()])
      for (const name of names) {
        const key = `${dirName}/${name}`
        const prev = state[key]
        const r = remote.get(name)
        const l = local.get(name)
        const lp = join(localDir, name)
        const url = `${remoteDir}/${encodeURIComponent(name)}`
        let action: 'down' | 'up' | 'delLocal' | 'delRemote' | 'none' = 'none'
        if (r && l === undefined) action = prev ? 'delRemote' : 'down'
        else if (!r && l !== undefined) action = prev ? 'delLocal' : 'up'
        else if (r && l !== undefined) {
          const rChanged = !prev || prev.remote !== r.lastModified
          const lChanged = !prev || prev.local !== l
          if (rChanged && !lChanged) action = 'down'
          else if (lChanged && !rChanged) action = 'up'
          else if (rChanged && lChanged) action = r.lastModified > l ? 'down' : 'up'
        }
        if (action === 'down') {
          const res = await dav('GET', url, auth)
          if (!res.ok) throw new Error(`Download fehlgeschlagen (${res.status}): ${name}`)
          writeFileSync(lp, Buffer.from(await res.arrayBuffer()))
          if (r!.lastModified) utimesSync(lp, new Date(), new Date(r!.lastModified))
          downloaded++
        } else if (action === 'up') {
          const res = await dav('PUT', url, auth, new Uint8Array(readFileSync(lp)))
          if (!res.ok) throw new Error(`Upload fehlgeschlagen (${res.status}): ${name}`)
          uploaded++
        } else if (action === 'delLocal') {
          rmSync(lp, { force: true })
        } else if (action === 'delRemote') {
          await dav('DELETE', url, auth)
        }
      }
      // Endzustand merken
      const finalRemote = new Map((await list(remoteDir, auth)).map((e) => [e.name, e.lastModified]))
      for (const f of readdirSync(localDir).filter((f) => !f.startsWith('.'))) {
        const rm = finalRemote.get(f)
        if (rm !== undefined) newState[`${dirName}/${f}`] = { remote: rm, local: Math.round(statSync(join(localDir, f)).mtimeMs) }
      }
    }
    writeFileSync(stateFile(), JSON.stringify(newState))
    return { ok: true, downloaded, uploaded, message: `Synchronisiert: ${downloaded} geladen, ${uploaded} hochgeladen.` }
  } catch (e) {
    return { ok: false, downloaded, uploaded, message: (e as Error).message }
  }
}

export async function testConnection(): Promise<SyncResult> {
  try {
    const { root, auth } = davBase()
    const base = root.replace(/\/[^/]*$/, '')
    const res = await dav('PROPFIND', base, auth, undefined, { Depth: '0' })
    if (!res.ok && res.status !== 207) throw new Error(`Server antwortet mit ${res.status}`)
    return { ok: true, downloaded: 0, uploaded: 0, message: 'Verbindung erfolgreich.' }
  } catch (e) {
    return { ok: false, downloaded: 0, uploaded: 0, message: (e as Error).message }
  }
}

export const hasLocalLibrary = (): boolean => existsSync(getSettings().libraryPath)
