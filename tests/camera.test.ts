import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, type IncomingMessage } from 'node:http'
import { createHash } from 'node:crypto'
import { createSocket } from 'node:dgram'
import { createServer as createTcp } from 'node:net'
import { gotoPreset, snapshot, viscaRecall, resetOnvifCache } from '../src/main/camera-protocols.ts'

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(500, 7)])
const md5 = (s: string): string => createHash('md5').update(s).digest('hex')

/** Nachgebaute Kamera: Digest-Anmeldung, Standbild, HTTP-Preset, ONVIF */
function fakeCamera(log: string[]) {
  const nonce = 'abc123'
  const checkDigest = (req: IncomingMessage): boolean => {
    const h = req.headers.authorization ?? ''
    if (!h.startsWith('Digest ')) return false
    const g = (k: string): string => new RegExp(`${k}="?([^",]+)"?`).exec(h)?.[1] ?? ''
    const ha1 = md5(`admin:Kamera:geheim`)
    const ha2 = md5(`${req.method}:${g('uri')}`)
    return g('response') === md5(`${ha1}:${nonce}:${g('nc')}:${g('cnonce')}:${g('qop')}:${ha2}`)
  }
  return createServer((req, res) => {
    let body = ''
    req.on('data', (d) => (body += d))
    req.on('end', () => {
      if (req.url?.startsWith('/onvif/')) {
        // ONVIF: WS-Security-Kopf muss vorhanden sein
        if (!body.includes('<Username>admin</Username>')) return void res.writeHead(400).end()
        const env = (inner: string): string => `<?xml version="1.0"?><s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope" xmlns:tt="x"><s:Body>${inner}</s:Body></s:Envelope>`
        let out = ''
        if (body.includes('GetCapabilities')) out = `<tds:GetCapabilitiesResponse><tds:Capabilities><tt:Media><tt:XAddr>http://10.0.0.99/onvif/Media</tt:XAddr></tt:Media><tt:PTZ><tt:XAddr>http://10.0.0.99/onvif/PTZ</tt:XAddr></tt:PTZ></tds:Capabilities></tds:GetCapabilitiesResponse>`
        else if (body.includes('GetProfiles')) out = `<trt:GetProfilesResponse><trt:Profiles token="Profil_1" fixed="true"><tt:Name>main</tt:Name></trt:Profiles></trt:GetProfilesResponse>`
        else if (body.includes('GetPresets')) out = `<tptz:GetPresetsResponse><tptz:Preset token="P-A"><tt:Name>Altar</tt:Name></tptz:Preset><tptz:Preset token="P-B"><tt:Name>Kanzel</tt:Name></tptz:Preset></tptz:GetPresetsResponse>`
        else if (body.includes('GotoPreset')) {
          log.push('onvif-goto:' + /<PresetToken>([^<]+)</.exec(body)?.[1])
          out = '<tptz:GotoPresetResponse/>'
        } else if (body.includes('GetSnapshotUri')) out = `<trt:GetSnapshotUriResponse><trt:MediaUri><tt:Uri>http://127.0.0.1:${(req.socket.localPort)}/snap.jpg?a=1&amp;b=2</tt:Uri></trt:MediaUri></trt:GetSnapshotUriResponse>`
        res.writeHead(200, { 'Content-Type': 'application/soap+xml' })
        return void res.end(env(out))
      }
      if (!checkDigest(req)) {
        res.writeHead(401, { 'WWW-Authenticate': `Digest realm="Kamera", nonce="${nonce}", qop="auth"` })
        return void res.end()
      }
      if (req.url?.startsWith('/snap.jpg')) {
        log.push('snap:' + req.url)
        res.writeHead(200, { 'Content-Type': 'image/jpeg' })
        return void res.end(JPEG)
      }
      if (req.url?.startsWith('/cgi-bin/preset')) {
        log.push('http:' + req.url)
        return void res.writeHead(200).end('OK')
      }
      res.writeHead(404).end()
    })
  })
}

async function withCamera(fn: (port: number, log: string[]) => Promise<void>): Promise<void> {
  const log: string[] = []
  const srv = fakeCamera(log)
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()))
  try {
    await fn((srv.address() as { port: number }).port, log)
  } finally {
    srv.close()
  }
}

test('HTTP: Position anfahren und Standbild mit Digest-Anmeldung', async () => {
  await withCamera(async (port, log) => {
    const c = { host: '127.0.0.1', port, protocol: 'http' as const, username: 'admin', password: 'geheim' }
    await gotoPreset(c, { number: 2, url: '/cgi-bin/preset?go={n}' })
    const img = await snapshot(c, `http://127.0.0.1:${port}/snap.jpg`)
    assert.deepEqual(log, ['http:/cgi-bin/preset?go=2', 'snap:/snap.jpg'])
    assert.equal(img.length, JPEG.length)
    await assert.rejects(snapshot({ ...c, password: 'falsch' }, `http://127.0.0.1:${port}/snap.jpg`), /Anmeldung/)
  })
})

test('ONVIF: Position nach Reihenfolge anfahren, Standbild-Adresse automatisch', async () => {
  resetOnvifCache()
  await withCamera(async (port, log) => {
    const c = { host: '127.0.0.1', port, protocol: 'onvif' as const, username: 'admin', password: 'geheim' }
    await gotoPreset(c, { number: 2 })
    await gotoPreset(c, { number: 1 })
    const img = await snapshot(c, '')
    assert.deepEqual(log, ['onvif-goto:P-B', 'onvif-goto:P-A', 'snap:/snap.jpg?a=1&b=2'])
    assert.equal(img[0], 0xff)
    await assert.rejects(gotoPreset(c, { number: 5 }), /nicht gespeichert/)
  })
})

test('VISCA over IP (UDP, Sony-Format) und VISCA TCP', async () => {
  const udp = createSocket('udp4')
  const got = new Promise<Buffer>((r) => udp.once('message', (m) => r(m)))
  await new Promise<void>((r) => udp.bind(0, '127.0.0.1', () => r()))
  await gotoPreset({ host: '127.0.0.1', port: udp.address().port, protocol: 'visca-udp', username: '', password: '' }, { number: 3 })
  const pkt = await got
  udp.close()
  assert.equal(pkt.readUInt16BE(0), 0x0100)
  assert.equal(pkt.readUInt16BE(2), 7)
  assert.deepEqual([...pkt.subarray(8)], [...viscaRecall(3)])
  assert.deepEqual([...viscaRecall(3)], [0x81, 0x01, 0x04, 0x3f, 0x02, 0x03, 0xff])

  let tcpData: Buffer | null = null
  const tcp = createTcp((s) => s.on('data', (d) => { tcpData = d; s.write(Buffer.from([0x90, 0x41, 0xff])) }))
  await new Promise<void>((r) => tcp.listen(0, '127.0.0.1', () => r()))
  await gotoPreset({ host: '127.0.0.1', port: (tcp.address() as { port: number }).port, protocol: 'visca-tcp', username: '', password: '' }, { number: 1 })
  tcp.close()
  assert.deepEqual([...tcpData!], [...viscaRecall(1)])
})
