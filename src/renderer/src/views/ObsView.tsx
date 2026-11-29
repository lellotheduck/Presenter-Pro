import { useEffect, useState } from 'react'
import type { ServerInfo, Settings } from '@shared/types'
import { BLOCKS, blockMatches, type BlockConfig, type BlockId } from '@shared/obs'
import { useStore } from '../store'
import { useRemaining } from '../lib/countdown'

export const TARGETS: { id: Settings['obsTarget']; label: string; hint: string }[] = [
  { id: 'local', label: 'OBS auf diesem Mac', hint: 'Browserquellen mit lokalen Links (127.0.0.1) – am einfachsten, keine Verzögerung' },
  { id: 'network', label: 'OBS auf anderem Rechner (Browserquelle)', hint: 'Browserquellen mit der Netzwerk-Adresse dieses Macs' },
  { id: 'ndi', label: 'Über NDI', hint: 'Jeder Baustein als NDI-Quelle im Netzwerk (OBS mit DistroAV, vMix, NDI Studio Monitor …)' }
]

/** Übernimmt Betriebsart / Ziel und stellt Netzwerk & NDI passend ein */
export async function applyMode(s: Settings, mode: Settings['mode'], target: Settings['obsTarget']): Promise<{ settings: Settings; ndiError: string }> {
  const patch: Partial<Settings> = { mode, obsTarget: target }
  if (mode === 'obs' && target === 'network') patch.allowNetwork = true
  if (mode === 'obs') {
    const ndiOn = target === 'ndi'
    patch.obsBlocks = Object.fromEntries(
      (Object.entries(s.obsBlocks) as [BlockId, BlockConfig][]).map(([id, c]) => [id, { ...c, ndi: ndiOn && id !== 'alles' }])
    ) as Settings['obsBlocks']
  }
  const r = await window.api!.saveSettings(patch)
  useStore.setState({ settings: r.settings })
  return r
}

/** Übersicht aller Bausteine für OBS: Links / NDI-Namen, Layout, Transparenz, Live-Status */
export function ObsView() {
  const { settings, scenes, notify, liveFrame, setView } = useStore()
  const s = settings!
  const [server, setServer] = useState<ServerInfo | null>(null)
  const [ndi, setNdi] = useState<{ available: boolean; error: string; senders: string[] } | null>(null)
  const remaining = useRemaining()

  useEffect(() => {
    void window.api!.serverInfo().then(setServer)
    void window.api!.ndiStatus().then(setNdi)
  }, [s.allowNetwork, s.obsTarget])

  const save = async (patch: Partial<Settings>): Promise<void> => {
    const r = await window.api!.saveSettings(patch)
    useStore.setState({ settings: r.settings })
    if (r.ndiError) notify(`NDI: ${r.ndiError}`, 'error')
    void window.api!.ndiStatus().then(setNdi)
  }
  const setBlock = (id: BlockId, p: Partial<BlockConfig>): void => void save({ obsBlocks: { ...s.obsBlocks, [id]: { ...s.obsBlocks[id], ...p } } })

  const lan = server?.addresses.filter((a) => a !== '127.0.0.1') ?? []
  const host = s.obsTarget === 'network' ? (lan[0] ?? '127.0.0.1') : '127.0.0.1'
  const base = server ? `http://${host}:${server.port}` : ''
  const copy = (t: string): void => {
    void navigator.clipboard.writeText(t)
    notify('Kopiert')
  }

  const isLive = (id: BlockId): boolean => {
    if (id === 'countdown') return remaining !== null && remaining > 0
    if (!liveFrame || liveFrame.blackout || liveFrame.hideContent || liveFrame.content.kind === 'blank') return false
    return blockMatches(id, liveFrame.itemType)
  }

  return (
    <div className="obs-view">
      <section className="obs-head card">
        <div className="row gap wrap">
          <h3 style={{ margin: 0 }}>OBS-Ausgaben</h3>
          <span className="spacer" />
          <label className="inline">
            Weg zu OBS
            <select
              value={s.obsTarget}
              onChange={async (e) => {
                const r = await applyMode(s, 'obs', e.target.value as Settings['obsTarget'])
                if (r.ndiError) notify(`NDI: ${r.ndiError}`, 'error')
              }}
            >
              {TARGETS.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
          </label>
          <button className="small" onClick={() => setView('scenes')} title="Aussehen der Bausteine (Schrift, Position, Hintergrund) bearbeiten">▦ Layouts bearbeiten</button>
        </div>
        <p className="hint">{TARGETS.find((t) => t.id === s.obsTarget)?.hint}</p>
        {s.obsTarget === 'network' && !lan.length && <p className="danger-text">Keine Netzwerk-Adresse gefunden – ist der Mac mit dem Netzwerk verbunden?</p>}
        {s.obsTarget === 'ndi' && (
          <p>
            {ndi?.available ? (
              <span className="ok">✓ NDI läuft{ndi.senders.length ? ` – ${ndi.senders.length} Quellen werden gesendet` : ''}</span>
            ) : (
              <span className="danger-text">✗ {ndi?.error || 'NDI-Laufzeit nicht gefunden.'} Bitte die kostenlosen NDI Tools installieren (ndi.video).</span>
            )}
          </p>
        )}
      </section>

      <section className="obs-blocks">
        {BLOCKS.map((b) => {
          const cfg = s.obsBlocks[b.id]
          const link = `${base}/obs/${b.id}`
          const live = isLive(b.id)
          return (
            <div key={b.id} className={`obs-block ${live ? 'live' : ''}`}>
              <div className="row gap">
                <span className={`dot ${live ? 'on' : ''}`} title={live ? 'zeigt gerade Inhalt' : 'gerade leer'} />
                <strong>{b.label}</strong>
                <span className="muted small-text">{b.hint}</span>
                <span className="spacer" />
                {live && <span className="badge live">LIVE</span>}
              </div>
              {s.obsTarget === 'ndi' ? (
                <div className="row gap">
                  <span className="muted">NDI-Quelle:</span>
                  <code className="grow">Presenter-Pro – {b.label}</code>
                  <label className="inline"><input type="checkbox" checked={cfg.ndi} onChange={(e) => setBlock(b.id, { ndi: e.target.checked })} /> senden</label>
                </div>
              ) : (
                <div className="row gap">
                  <code className="grow">{link}</code>
                  <button className="small" onClick={() => copy(link)}>Kopieren</button>
                  <button className="small" onClick={() => void window.api!.openExternal(link)} title="Im Browser ansehen">Ansehen</button>
                </div>
              )}
              <div className="row gap wrap">
                {b.id !== 'countdown' ? (
                  <label className="inline">
                    Layout
                    <select value={cfg.sceneId} onChange={(e) => setBlock(b.id, { sceneId: e.target.value })}>
                      <option value="">wie im Ablauf eingestellt</option>
                      {scenes.map((sc) => (
                        <option key={sc.id} value={sc.id}>{sc.name}</option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <button className="small" onClick={() => setView('countdown')}>⏱ Countdown einstellen</button>
                )}
                <label className="inline" title="Durchsichtiger Hintergrund, Farbflächen werden ausgeblendet – für Einblendungen über dem Kamerabild">
                  <input type="checkbox" checked={cfg.transparent} onChange={(e) => setBlock(b.id, { transparent: e.target.checked })} /> transparent
                </label>
              </div>
            </div>
          )
        })}
      </section>

      <section className="card obs-help">
        <h3>So richtest du OBS ein</h3>
        {s.obsTarget === 'ndi' ? (
          <ol>
            <li>Auf <b>diesem Mac</b>: kostenlose <b>NDI Tools</b> installieren (ndi.video). Danach die Bausteine oben auf „senden“ stellen.</li>
            <li>Auf dem <b>OBS-Rechner</b>: Plugin <b>DistroAV</b> installieren (bringt die NDI-Laufzeit mit).</li>
            <li>In OBS: <b>Quellen → ＋ → NDI™ Source</b> → bei „Source name“ z. B. „Presenter-Pro – Liedtext“ wählen.</li>
            <li>Für jeden Baustein eine eigene Quelle anlegen und in deinen OBS-Szenen anordnen. Beide Rechner müssen im selben Netzwerk sein (am besten Kabel).</li>
          </ol>
        ) : (
          <ol>
            <li>In OBS: <b>Quellen → ＋ → Browser</b>, Namen vergeben (z. B. „Liedtext“).</li>
            <li>URL vom Baustein oben einfügen, <b>Breite 1920, Höhe 1080</b>, Haken bei „Audio über OBS steuern“.</li>
            <li>Für jeden Baustein wiederholen. In weiteren OBS-Szenen über „Vorhandene hinzufügen“ wiederverwenden.</li>
            {s.obsTarget === 'network' && <li>Der OBS-Rechner muss im selben Netzwerk sein. Die Freigabe im Netzwerk ist dafür automatisch eingeschaltet.</li>}
          </ol>
        )}
        <p className="hint">
          Ein Baustein zeigt nur dann etwas, wenn passender Inhalt live ist – sonst ist er leer (bzw. durchsichtig). Du steuerst weiter wie gewohnt in
          „Ablauf &amp; Live“; welche Quelle in der Sendung zu sehen ist, entscheidest du in OBS.
          <b> Ton:</b> Mit „Audio über OBS steuern“ kommt der Videoton in OBS an. Für Dante den Ton unter Einstellungen → Ton (Dante) auf die Dante Virtual Soundcard legen.
        </p>
      </section>
    </div>
  )
}
