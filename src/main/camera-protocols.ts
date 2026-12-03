// Ansteuerung von Netzwerk-Kameras (PTZ): ONVIF, VISCA over IP, HTTP-Befehle; Standbild per HTTP/ONVIF.
// Ohne Electron-Abhängigkeiten, damit es auch in Tests läuft.
import { createHash, randomBytes } from 'node:crypto'
import { createSocket } from 'node:dgram'
import { Socket } from 'node:net'

export type CameraProtocol = 'onvif' | 'visca-udp' | 'visca-udp-raw' | 'visca-tcp' | 'http'

export interface CameraConn {
  host: string
  port: number
  protocol: CameraProtocol
  username: string
  password: string
}

// ------------------------------------------------------------------ HTTP mit Basic-/Digest-Anmeldung

const md5 = (s: string): string => createHash('md5').update(s).digest('hex')

function digestHeader(www: string, method: string, url: URL, user: string, pass: string): string {
  const get = (k: string): string | undefined => new RegExp(`${k}="?([^",]+)"?`, 'i').exec(www)?.[1]
  const realm = get('realm') ?? ''
  const nonce = get('nonce') ?? ''
  const qop = get('qop')?.split(/\s*,\s*/).includes('auth') ? 'auth' : undefined
  const opaque = get('opaque')
  const uri = url.pathname + url.search
  const cnonce = randomBytes(8).toString('hex')
  const nc = '00000001'
  const ha1 = md5(`${user}:${realm}:${pass}`)
  const ha2 = md5(`${method}:${uri}`)
  const response = qop ? md5(`${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`) : md5(`${ha1}:${nonce}:${ha2}`)
  return (
    `Digest username="${user}", realm="${realm}", nonce="${nonce}", uri="${uri}", response="${response}"` +
    (qop ? `, qop=${qop}, nc=${nc}, cnonce="${cnonce}"` : '') +
    (opaque ? `, opaque="${opaque}"` : '')
  )
}

/** fetch mit automatischer Basic- oder Digest-Anmeldung (viele Kameras verlangen Digest) */
export async function camFetch(
  urlStr: string,
  user: string,
  pass: string,
  init: { method?: string; body?: string; headers?: Record<string, string>; timeoutMs?: number } = {}
): Promise<Response> {
  const url = new URL(urlStr)
  // Zugangsdaten in der URL (http://user:pass@…) haben Vorrang
  if (url.username) {
    user = decodeURIComponent(url.username)
    pass = decodeURIComponent(url.password)
    url.username = ''
    url.password = ''
  }
  const method = init.method ?? 'GET'
  const go = (auth?: string): Promise<Response> =>
    fetch(url, {
      method,
      body: init.body,
      headers: { ...init.headers, ...(auth ? { Authorization: auth } : {}) },
      // timeoutMs 0 = ohne Zeitlimit (z. B. für Live-Streams)
      signal: init.timeoutMs === 0 ? undefined : AbortSignal.timeout(init.timeoutMs ?? 8000)
    })
  let res = await go(user ? 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64') : undefined)
  if (res.status === 401 && user) {
    const www = res.headers.get('www-authenticate') ?? ''
    if (/digest/i.test(www)) res = await go(digestHeader(www, method, url, user, pass))
  }
  if (res.status === 401) throw new Error('Anmeldung an der Kamera fehlgeschlagen – Benutzername/Passwort prüfen.')
  return res
}

// ------------------------------------------------------------------ VISCA over IP

/** VISCA-Befehl „Preset abrufen“ (Memory Recall) – Nummer wie in der Kamera gespeichert */
export function viscaRecall(preset: number): Buffer {
  return Buffer.from([0x81, 0x01, 0x04, 0x3f, 0x02, preset & 0x7f, 0xff])
}

let viscaSeq = 1
/** Sony-Format (UDP 52381): 8 Byte Kopf (Typ, Länge, Sequenz) + VISCA-Befehl */
export function viscaIpPacket(payload: Buffer): Buffer {
  const head = Buffer.alloc(8)
  head.writeUInt16BE(0x0100, 0) // VISCA-Befehl
  head.writeUInt16BE(payload.length, 2)
  head.writeUInt32BE(viscaSeq++ >>> 0, 4)
  return Buffer.concat([head, payload])
}

function sendUdp(host: string, port: number, data: Buffer): Promise<void> {
  return new Promise((resolve, reject) => {
    const sock = createSocket('udp4')
    sock.once('error', (e) => {
      sock.close()
      reject(e)
    })
    sock.send(data, port, host, (err) => {
      sock.close()
      if (err) reject(err)
      else resolve()
    })
  })
}

function sendTcp(host: string, port: number, data: Buffer, timeoutMs = 4000): Promise<void> {
  return new Promise((resolve, reject) => {
    const sock = new Socket()
    const done = (e?: Error): void => {
      sock.destroy()
      if (e) reject(e)
      else resolve()
    }
    sock.setTimeout(timeoutMs, () => done(new Error('Kamera antwortet nicht (Zeitüberschreitung)')))
    sock.once('error', (e) => done(e))
    sock.connect(port, host, () => {
      sock.write(data)
      // kurz auf Bestätigung warten (ACK), dann schließen
      sock.once('data', () => done())
      setTimeout(() => done(), 600)
    })
  })
}

// ------------------------------------------------------------------ ONVIF

function wsseHeader(user: string, pass: string): string {
  if (!user) return ''
  const nonce = randomBytes(16)
  const created = new Date().toISOString()
  const digest = createHash('sha1').update(Buffer.concat([nonce, Buffer.from(created), Buffer.from(pass)])).digest('base64')
  return `<s:Header><Security s:mustUnderstand="1" xmlns="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd"><UsernameToken><Username>${xmlEsc(user)}</Username><Password Type="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest">${digest}</Password><Nonce EncodingType="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary">${nonce.toString('base64')}</Nonce><Created xmlns="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd">${created}</Created></UsernameToken></Security></s:Header>`
}
const xmlEsc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

async function soap(url: string, c: CameraConn, body: string): Promise<string> {
  const env = `<?xml version="1.0" encoding="UTF-8"?><s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope">${wsseHeader(c.username, c.password)}<s:Body xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">${body}</s:Body></s:Envelope>`
  const res = await camFetch(url, c.username, c.password, { method: 'POST', body: env, headers: { 'Content-Type': 'application/soap+xml; charset=utf-8' } })
  const text = await res.text()
  if (!res.ok || /<(\w+:)?Fault>/.test(text)) {
    const reason = /<(?:\w+:)?Text[^>]*>([^<]+)</.exec(text)?.[1]
    throw new Error(`ONVIF-Fehler${reason ? `: ${reason}` : ` (${res.status})`}`)
  }
  return text
}

const tag = (xml: string, name: string): string | undefined => new RegExp(`<(?:\\w+:)?${name}[^>]*>([^<]*)</(?:\\w+:)?${name}>`).exec(xml)?.[1]

interface OnvifInfo { media: string; ptz: string; profile: string }
const onvifCache = new Map<string, OnvifInfo>()

async function onvifInfo(c: CameraConn): Promise<OnvifInfo> {
  const key = `${c.host}:${c.port}:${c.username}`
  const cached = onvifCache.get(key)
  if (cached) return cached
  const device = `http://${c.host}:${c.port}/onvif/device_service`
  const caps = await soap(device, c, '<GetCapabilities xmlns="http://www.onvif.org/ver10/device/wsdl"><Category>All</Category></GetCapabilities>')
  const xaddr = (section: string): string | undefined =>
    new RegExp(`<(?:\\w+:)?${section}>[\\s\\S]*?<(?:\\w+:)?XAddr>([^<]+)</`).exec(caps)?.[1]
  const fix = (u: string | undefined, fallback: string): string => {
    if (!u) return fallback
    // Manche Kameras melden interne Adressen – Host/Port durch die bekannte Adresse ersetzen
    const p = new URL(u)
    return `http://${c.host}:${c.port}${p.pathname}`
  }
  const media = fix(xaddr('Media'), `http://${c.host}:${c.port}/onvif/media_service`)
  const ptz = fix(xaddr('PTZ'), `http://${c.host}:${c.port}/onvif/ptz_service`)
  const profiles = await soap(media, c, '<GetProfiles xmlns="http://www.onvif.org/ver10/media/wsdl"/>')
  const profile = /<(?:\w+:)?Profiles[^>]*\btoken="([^"]+)"/.exec(profiles)?.[1]
  if (!profile) throw new Error('ONVIF: kein Videoprofil gefunden.')
  const info = { media, ptz, profile }
  onvifCache.set(key, info)
  return info
}

export async function onvifPresets(c: CameraConn): Promise<{ token: string; name: string }[]> {
  const info = await onvifInfo(c)
  const xml = await soap(info.ptz, c, `<GetPresets xmlns="http://www.onvif.org/ver20/ptz/wsdl"><ProfileToken>${xmlEsc(info.profile)}</ProfileToken></GetPresets>`)
  const out: { token: string; name: string }[] = []
  for (const m of xml.matchAll(/<(?:\w+:)?Preset\b[^>]*\btoken="([^"]+)"[^>]*>([\s\S]*?)<\/(?:\w+:)?Preset>/g)) out.push({ token: m[1], name: tag(m[2], 'Name') ?? m[1] })
  return out
}

export async function onvifSnapshotUri(c: CameraConn): Promise<string> {
  const info = await onvifInfo(c)
  const xml = await soap(info.media, c, `<GetSnapshotUri xmlns="http://www.onvif.org/ver10/media/wsdl"><ProfileToken>${xmlEsc(info.profile)}</ProfileToken></GetSnapshotUri>`)
  const uri = tag(xml, 'Uri')
  if (!uri) throw new Error('ONVIF: Kamera bietet kein Standbild an – bitte Standbild-Adresse eintragen.')
  return uri.replace(/&amp;/g, '&')
}

// ------------------------------------------------------------------ Gemeinsame Befehle

/**
 * Fährt eine gespeicherte Position an.
 * preset: Nummer in der Kamera (VISCA/ONVIF: Nummer bzw. Reihenfolge/Token), url: nur bei HTTP.
 */
export async function gotoPreset(c: CameraConn, preset: { number: number; token?: string; url?: string }): Promise<void> {
  switch (c.protocol) {
    case 'visca-udp':
      return sendUdp(c.host, c.port || 52381, viscaIpPacket(viscaRecall(preset.number)))
    case 'visca-udp-raw':
      return sendUdp(c.host, c.port || 1259, viscaRecall(preset.number))
    case 'visca-tcp':
      return sendTcp(c.host, c.port || 5678, viscaRecall(preset.number))
    case 'http': {
      if (!preset.url) throw new Error('Für diese Position ist kein HTTP-Befehl eingetragen.')
      const u = preset.url.replace(/\{n\}/g, String(preset.number)).replace(/\{host\}/g, c.host)
      const res = await camFetch(/^https?:/.test(u) ? u : `http://${c.host}${c.port && c.port !== 80 ? `:${c.port}` : ''}${u.startsWith('/') ? '' : '/'}${u}`, c.username, c.password)
      if (!res.ok) throw new Error(`Kamera antwortet mit ${res.status}`)
      return
    }
    case 'onvif': {
      const info = await onvifInfo(c)
      let token = preset.token
      if (!token) {
        const list = await onvifPresets(c)
        token = list.find((p) => p.token === String(preset.number) || p.name === String(preset.number))?.token ?? list[preset.number - 1]?.token
        if (!token) throw new Error(`ONVIF: Position ${preset.number} ist in der Kamera nicht gespeichert.`)
      }
      await soap(info.ptz, c, `<GotoPreset xmlns="http://www.onvif.org/ver20/ptz/wsdl"><ProfileToken>${xmlEsc(info.profile)}</ProfileToken><PresetToken>${xmlEsc(token)}</PresetToken></GotoPreset>`)
      return
    }
  }
}

/** Holt ein Standbild (JPEG) – aus eingetragener Adresse oder per ONVIF ermittelt */
export async function snapshot(c: CameraConn, snapshotUrl: string): Promise<Buffer> {
  let url = snapshotUrl.trim()
  if (!url) {
    if (c.protocol !== 'onvif') throw new Error('Bitte die Standbild-Adresse der Kamera eintragen (oder ONVIF verwenden).')
    url = await onvifSnapshotUri({ ...c })
  }
  if (!/^https?:/.test(url)) url = `http://${c.host}${url.startsWith('/') ? '' : '/'}${url}`
  const res = await camFetch(url, c.username, c.password, { timeoutMs: 10000 })
  if (!res.ok) throw new Error(`Standbild: Kamera antwortet mit ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length < 100 || !(buf[0] === 0xff && buf[1] === 0xd8) && !(buf[0] === 0x89 && buf[1] === 0x50)) throw new Error('Standbild: Antwort ist kein Bild (Adresse prüfen).')
  return buf
}

export function resetOnvifCache(): void {
  onvifCache.clear()
}
