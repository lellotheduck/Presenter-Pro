import { useEffect, useState } from 'react'
import type { ServerInfo, Settings, Shortcuts } from '@shared/types'
import { useStore } from '../store'
import { StyleEditor } from './ScenesView'
import type { BibleInfo } from '@shared/types'
import { BLOCKS, type BlockConfig } from '@shared/obs'
import type { PptxTools } from '../../../preload/api'

const SHORTCUT_LABELS: Record<keyof Shortcuts, string> = {
  next: 'Weiter',
  prev: 'Zurück',
  nextItem: 'Nächstes Element',
  prevItem: 'Voriges Element',
  black: 'Schwarzbild',
  clear: 'Text aus',
  clearAll: 'Alles leeren'
}

export function SettingsView() {
  const { settings, notify, scenes } = useStore()
  const [s, setS] = useState<Settings>(settings!)
  const [pw, setPw] = useState('')
  const [server, setServer] = useState<ServerInfo | null>(null)
  const [tools, setTools] = useState<PptxTools | null>(null)
  const [busy, setBusy] = useState(false)
  const [bibles, setBibles] = useState<BibleInfo[]>([])
  const [ndi, setNdi] = useState<{ available: boolean; path: string; error: string; senders: string[] } | null>(null)
  const [audioOutputs, setAudioOutputs] = useState<string[]>([])

  useEffect(() => {
    void window.api!.serverInfo().then(setServer)
    void window.api!.pptxTools().then(setTools)
    void window.api!.listBibles().then(setBibles)
    void window.api!.ndiStatus().then(setNdi)
    void navigator.mediaDevices
      ?.enumerateDevices()
      .then((d) => setAudioOutputs([...new Set(d.filter((x) => x.kind === 'audiooutput' && x.label).map((x) => x.label.replace(/^Standard - |^Default - /, '')))]))
      .catch(() => {})
  }, [])

  const saveCountdown = (patch: Partial<Settings['countdown']>): void => {
    const countdown = { ...s.countdown, ...patch }
    setS({ ...s, countdown })
    void save({ countdown })
  }

  const save = async (patch: Partial<Settings>): Promise<void> => {
    const r = await window.api!.saveSettings(patch)
    setS(r.settings)
    useStore.setState({ settings: r.settings })
    if (r.ndiError) notify(`NDI: ${r.ndiError}`, 'error')
    void window.api!.ndiStatus().then(setNdi)
    if (r.shortcutErrors.length) notify(`Tastenkürzel nicht verfügbar (evtl. von anderem Programm belegt): ${r.shortcutErrors.join(', ')}`, 'error')
    void window.api!.serverInfo().then(setServer)
    useStore.getState().pushLive()
  }

  const chooseLibrary = async (): Promise<void> => {
    const dir = await window.api!.openFolder('Bibliotheksordner wählen (z. B. im Nextcloud-Ordner)')
    if (dir) await save({ libraryPath: dir })
  }

  const sync = async (test: boolean): Promise<void> => {
    setBusy(true)
    try {
      if (pw) {
        await window.api!.setWebdavPassword(pw)
        setPw('')
      }
      await save({ webdav: s.webdav, storageMode: s.storageMode })
      const r = test ? await window.api!.testSync() : await window.api!.syncNow()
      notify(r.message, r.ok ? 'info' : 'error')
      if (!test) await useStore.getState().refreshLibrary()
    } finally {
      setBusy(false)
      void window.api!.getSettings().then(setS)
    }
  }

  const base = server ? `http://${s.allowNetwork ? server.addresses[1] ?? '127.0.0.1' : '127.0.0.1'}:${server.port}` : ''
  const copy = (t: string): void => {
    void navigator.clipboard.writeText(t)
    notify('Kopiert')
  }

  return (
    <div className="settings-view">
      <section className="card">
        <h3>Bibliothek (Lieder, Ereignisse, Szenen)</h3>
        <div className="row gap">
          <code className="grow">{s.libraryPath}</code>
          <button onClick={() => void chooseLibrary()}>Ordner wählen …</button>
          <button onClick={() => void window.api!.openPath(s.libraryPath)}>Im Finder zeigen</button>
        </div>
        <p className="hint">
          Lieder werden als <b>OpenLyrics-Dateien (.xml)</b> gespeichert, Ereignisse und Szenen als JSON. Liegt der Ordner in deinem
          <b> Nextcloud-Ordner</b> (Nextcloud-Desktop-App), wird alles automatisch synchronisiert und Änderungen von anderen Rechnern erscheinen sofort.
        </p>
        <div className="row gap">
          <label className="inline">
            <input type="radio" checked={s.storageMode === 'folder'} onChange={() => void save({ storageMode: 'folder' })} /> Nur Ordner (empfohlen mit Nextcloud-Desktop-App)
          </label>
          <label className="inline">
            <input type="radio" checked={s.storageMode === 'webdav'} onChange={() => setS({ ...s, storageMode: 'webdav' })} /> Direkt mit Nextcloud verbinden (WebDAV)
          </label>
        </div>
        {s.storageMode === 'webdav' && (
          <div className="form grid2">
            <div>
              <label>Nextcloud-Adresse</label>
              <input value={s.webdav.url} placeholder="https://cloud.meine-gemeinde.de" onChange={(e) => setS({ ...s, webdav: { ...s.webdav, url: e.target.value } })} />
            </div>
            <div>
              <label>Ordner in der Nextcloud</label>
              <input value={s.webdav.remotePath} onChange={(e) => setS({ ...s, webdav: { ...s.webdav, remotePath: e.target.value } })} />
            </div>
            <div>
              <label>Benutzername</label>
              <input value={s.webdav.username} onChange={(e) => setS({ ...s, webdav: { ...s.webdav, username: e.target.value } })} />
            </div>
            <div>
              <label>App-Passwort {s.webdav.hasPassword && <span className="ok">✓ gespeichert</span>}</label>
              <input type="password" value={pw} placeholder={s.webdav.hasPassword ? '••••••••' : 'Nextcloud → Einstellungen → Sicherheit → App-Passwort'} onChange={(e) => setPw(e.target.value)} />
            </div>
            <label className="inline">
              <input type="checkbox" checked={s.webdav.autoSync} onChange={(e) => setS({ ...s, webdav: { ...s.webdav, autoSync: e.target.checked } })} /> Automatisch beim Start und nach jeder Änderung synchronisieren
            </label>
            <div className="row gap">
              <button disabled={busy} onClick={() => void sync(true)}>Verbindung testen</button>
              <button className="primary" disabled={busy} onClick={() => void sync(false)}>{busy ? 'Synchronisiere …' : 'Speichern & jetzt synchronisieren'}</button>
            </div>
          </div>
        )}
      </section>

      <section className="card">
        <h3>OBS & NDI – einzelne Bausteine</h3>
        <p className="hint">
          Jeder Baustein hat einen <b>eigenen Link</b>. So legst du in OBS für Liedtext, Bibelstelle, Noten, Folien und Countdown je eine
          <b> Browserquelle</b> (1920 × 1080) an und verwaltest sie in eigenen OBS-Szenen. Ein Baustein zeigt nur dann etwas, wenn gerade passender Inhalt live ist.
          Layout und Transparenz stellst du hier ein, der Link in OBS bleibt gleich.
        </p>
        <div className="block-table">
          <div className="block-head">
            <span>Baustein</span>
            <span>Link für OBS</span>
            <span>Layout (Szene)</span>
            <span title="Hintergrund durchsichtig, Farbflächen ausgeblendet">Transparent</span>
            <span title="Als NDI-Quelle ins Netzwerk senden">NDI</span>
          </div>
          {BLOCKS.map((b) => {
            const cfg = s.obsBlocks[b.id]
            const setCfg = (p: Partial<BlockConfig>): void => void save({ obsBlocks: { ...s.obsBlocks, [b.id]: { ...cfg, ...p } } })
            const link = `${base}/obs/${b.id}`
            return (
              <div key={b.id} className="block-row">
                <span title={b.hint}><strong>{b.label}</strong></span>
                <span className="row gap">
                  <code className="grow">{link}</code>
                  <button className="small" onClick={() => copy(link)}>Kopieren</button>
                </span>
                {b.id === 'countdown' ? (
                  <span className="muted">Einstellungen → Countdown</span>
                ) : (
                  <select value={cfg.sceneId} onChange={(e) => setCfg({ sceneId: e.target.value })}>
                    <option value="">wie live geschaltet</option>
                    {scenes.map((sc) => (
                      <option key={sc.id} value={sc.id}>{sc.name}</option>
                    ))}
                  </select>
                )}
                <input type="checkbox" checked={cfg.transparent} onChange={(e) => setCfg({ transparent: e.target.checked })} />
                <input type="checkbox" checked={cfg.ndi} onChange={(e) => setCfg({ ndi: e.target.checked })} />
              </div>
            )
          })}
        </div>
        <UrlRow label="Bühnenansicht" url={`${base}/stage`} copy={copy} />
        <p className="hint">
          Tipp für OBS: In den Eigenschaften der Browserquelle „Audio über OBS steuern“ aktivieren, dann kommt der Ton von Videos in OBS an.
          Für Einblendungen über dem Kamerabild „Transparent“ ankreuzen und eine Szene wie „Bauchbinde (für OBS)“ als Layout wählen.
        </p>

        <h4>NDI</h4>
        <p className="hint">
          Mit NDI kommen die Bausteine ohne Browserquelle als eigene Videoquellen ins Netzwerk, z. B. „Presenter-Pro – Liedtext“. Sie erscheinen in OBS
          (mit dem Plugin <b>DistroAV</b>), vMix, Resolume, NDI Studio Monitor und auf anderen Rechnern. Benötigt die kostenlosen <b>NDI Tools</b> (ndi.video).
        </p>
        <p>
          {ndi?.available ? (
            <span className="ok">✓ NDI-Laufzeit gefunden{ndi.senders.length ? ` · sendet: ${ndi.senders.map((x) => BLOCKS.find((b) => b.id === x)?.label).join(', ')}` : ''}</span>
          ) : (
            <span className="muted">– {ndi?.error || 'NDI-Laufzeit wird beim Einschalten eines Bausteins gesucht.'}</span>
          )}
        </p>
        <label>Eigener Pfad zur NDI-Bibliothek (optional, z. B. /usr/local/lib/libndi.dylib)</label>
        <div className="row gap">
          <input className="grow" value={s.ndiLibPath} onChange={(e) => setS({ ...s, ndiLibPath: e.target.value })} />
          <button onClick={() => void save({ ndiLibPath: s.ndiLibPath })}>Übernehmen</button>
        </div>

        <h4>Ton (Dante)</h4>
        <p className="hint">
          Dante überträgt <b>Ton</b>, nicht Bild. Mit der <b>Dante Virtual Soundcard</b> (oder Dante Via) erscheint Dante auf dem Mac als Audiogerät.
          Hier wählst du, auf welches Gerät der Ton von Videos aus den Ausgabefenstern geht. Leer bedeutet: Standard-Ausgabe des Mac.
        </p>
        <div className="row gap">
          <input
            className="grow"
            list="audio-outputs"
            value={s.audioOutput}
            placeholder="z. B. Dante Virtual Soundcard"
            onChange={(e) => setS({ ...s, audioOutput: e.target.value })}
            onBlur={() => void save({ audioOutput: s.audioOutput })}
          />
          <datalist id="audio-outputs">
            {audioOutputs.map((d) => (
              <option key={d} value={d} />
            ))}
            <option value="Dante Virtual Soundcard" />
            <option value="Dante Via" />
          </datalist>
        </div>
      </section>

      <section className="card">
        <h3>Bühnenansicht (Bühnenmonitore)</h3>
        <p className="hint">Zeigt Musikern und Sprechern die aktuelle und nächste Folie, Notizen, Uhr, Countdown und Nachrichten.</p>
        <label className="inline">
          <input type="checkbox" checked={s.stage.enabled} onChange={(e) => void save({ stage: { ...s.stage, enabled: e.target.checked } })} /> Bühnenansicht verwenden
        </label>
        {s.stage.enabled && (
          <>
            <label className="inline">
              <input type="radio" checked={s.stage.mode === 'window'} onChange={() => void save({ stage: { ...s.stage, mode: 'window' } })} /> Als Fenster auf einem
              erweiterten Monitor (wird beim Präsentieren ausgewählt und geöffnet)
            </label>
            <label className="inline">
              <input type="radio" checked={s.stage.mode === 'web'} onChange={() => void save({ stage: { ...s.stage, mode: 'web' } })} /> Als Webadresse zum Aufrufen (Browser,
              Tablet, Smart-TV, zweiter Rechner)
            </label>
            {s.stage.mode === 'web' && (
              <>
                {server?.addresses.map((a) => (
                  <UrlRow key={a} label={a === '127.0.0.1' ? 'Auf diesem Mac' : 'Im Netzwerk'} url={`http://${a}:${server.port}/stage`} copy={copy} />
                ))}
                {!s.allowNetwork && (
                  <p className="hint">
                    Für andere Geräte muss die Freigabe im Netzwerk aktiv sein:{' '}
                    <button className="small" onClick={() => void save({ allowNetwork: true })}>Im Netzwerk freigeben</button>
                  </p>
                )}
              </>
            )}
          </>
        )}
      </section>

      <section className="card">
        <h3>Countdown</h3>
        <p className="hint">
          Der Countdown läuft unabhängig von den Folien und hat einen eigenen OBS-Link (siehe oben). So kannst du in OBS den Countdown zeigen und
          gleichzeitig über die normale Ausgabe schon andere Inhalte vorbereiten oder senden. Auf dem Beamer zeigst du ihn mit der Szene „Countdown (Beamer)“.
        </p>
        <div className="grid2 form">
          <div>
            <label>Text darüber</label>
            <input value={s.countdown.title} onChange={(e) => setS({ ...s, countdown: { ...s.countdown, title: e.target.value } })} onBlur={() => saveCountdown({})} />
          </div>
          <div>
            <label>Text nach Ablauf</label>
            <input value={s.countdown.endText} onChange={(e) => setS({ ...s, countdown: { ...s.countdown, endText: e.target.value } })} onBlur={() => saveCountdown({})} />
          </div>
          <div>
            <label>Standarddauer (Minuten)</label>
            <input type="number" min={1} value={s.countdown.minutes} onChange={(e) => setS({ ...s, countdown: { ...s.countdown, minutes: Number(e.target.value) } })} onBlur={() => saveCountdown({})} />
          </div>
          <div>
            <label>Schriftgröße Text darüber</label>
            <input type="number" min={10} value={s.countdown.titleSize} onChange={(e) => setS({ ...s, countdown: { ...s.countdown, titleSize: Number(e.target.value) } })} onBlur={() => saveCountdown({})} />
          </div>
        </div>
        <div className="form">
          <StyleEditor style={s.countdown.style} onChange={(p) => saveCountdown({ style: { ...s.countdown.style, ...p } })} />
        </div>
      </section>

      <section className="card">
        <h3>Bibeln</h3>
        {bibles.map((b) => (
          <div key={b.id} className="row gap">
            <strong>{b.name}</strong>
            <span className="muted">{b.short}{b.builtin ? ' · mitgeliefert' : ' · importiert'}</span>
          </div>
        ))}
        <p className="hint">
          Mitgeliefert: Lutherbibel 1912 (gemeinfrei). Weitere Übersetzungen kannst du im <b>Zefania-XML-Format</b> importieren, z. B. Schlachter 1951 oder Elberfelder 1905 (frei),
          oder Module von Übersetzungen, für die du eine Lizenz hast. Neuere Übersetzungen wie Luther 2017 sind urheberrechtlich geschützt. Deren Text kannst du aber in die Bibelfolie einfügen.
        </p>
        <div>
          <button
            onClick={async () => {
              const files = await window.api!.openFiles({ title: 'Bibel (Zefania XML)', extensions: ['xml'], multi: true })
              if (!files.length) return
              const r = await window.api!.importBibles(files)
              setBibles(await window.api!.listBibles())
              notify(`${r.imported.length} Bibel(n) importiert${r.errors.length ? ` – ${r.errors.join('; ')}` : ''}`, r.errors.length ? 'error' : 'info')
            }}
          >
            Bibel importieren …
          </button>
        </div>
      </section>

      <section className="card">
        <h3>Stream Deck & Fernsteuerung</h3>
        <p className="hint">
          <b>Elgato-Software:</b> Das Presenter-Pro-Plugin installieren (Datei <code>Presenter-Pro.streamDeckPlugin</code> aus dem Download doppelklicken) – dann gibt es fertige Tasten für Weiter, Zurück, Schwarz usw. mit Anzeige der aktuellen Folie.
          Ohne Plugin: Aktion <i>„Website“</i> mit Häkchen <i>„Im Hintergrund GET-Anfrage senden“</i> und eine der Adressen unten – oder Aktion <i>„Hotkey“</i> mit den Tastenkürzeln weiter unten.
        </p>
        <p className="hint"><b>Bitfocus Companion:</b> Modul „Generic HTTP“ → GET-Anfrage auf die Adressen unten.</p>
        <div className="api-list">
          {['next', 'prev', 'nextItem', 'prevItem', 'black', 'clear', 'clearAll', 'goto/1', 'item/1', 'scene/Vollbild', 'countdown/start/5', 'countdown/until/10:00', 'countdown/stop', 'status'].map((c) => (
            <UrlRow key={c} label="" url={`${base}/api/${c}`} copy={copy} />
          ))}
        </div>
        <div className="row gap">
          <label className="inline">
            Port <input type="number" value={s.serverPort} style={{ width: 90 }} onChange={(e) => setS({ ...s, serverPort: Number(e.target.value) })} onBlur={() => void save({ serverPort: s.serverPort })} />
          </label>
          <label className="inline">
            <input type="checkbox" checked={s.allowNetwork} onChange={(e) => void save({ allowNetwork: e.target.checked })} /> Im Netzwerk freigeben (z. B. Companion oder OBS auf anderem Rechner)
          </label>
        </div>
      </section>

      <section className="card">
        <h3>Globale Tastenkürzel</h3>
        <p className="hint">Funktionieren auch, wenn ein anderes Programm im Vordergrund ist. Format z. B. <code>Control+Alt+Right</code>, <code>F13</code>, <code>CommandOrControl+Shift+N</code>.</p>
        <label className="inline">
          <input type="checkbox" checked={s.shortcutsEnabled} onChange={(e) => void save({ shortcutsEnabled: e.target.checked })} /> Aktiv
        </label>
        <div className="grid2 form">
          {(Object.keys(SHORTCUT_LABELS) as (keyof Shortcuts)[]).map((k) => (
            <div key={k}>
              <label>{SHORTCUT_LABELS[k]}</label>
              <input
                value={s.shortcuts[k]}
                onChange={(e) => setS({ ...s, shortcuts: { ...s.shortcuts, [k]: e.target.value } })}
                onBlur={() => void save({ shortcuts: s.shortcuts })}
              />
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <h3>PowerPoint-Import</h3>
        <p className="hint">
          PowerPoint-Dateien bleiben mit dem Original verknüpft. Speicherst du die Datei in PowerPoint, werden die Folien hier automatisch neu erzeugt. Sprecher-Notizen werden übernommen.
        </p>
        <div className="converter-list">
          <div>{tools?.powerpoint ? <span className="ok">✓ Microsoft PowerPoint gefunden</span> : <span className="muted">– Microsoft PowerPoint nicht gefunden</span>}</div>
          <div>{tools?.keynote ? <span className="ok">✓ Keynote gefunden</span> : <span className="muted">– Keynote nicht gefunden</span>}</div>
          <div>{tools?.libreOffice ? <span className="ok">✓ LibreOffice gefunden</span> : <span className="muted">– LibreOffice nicht installiert (nicht nötig, wenn PowerPoint da ist)</span>}</div>
        </div>
        {tools && !tools.order.length && <p className="danger-text">Kein Programm zum Umwandeln gefunden. Bitte Microsoft PowerPoint installieren.</p>}
        <label className="inline">
          Umwandeln mit
          <select value={s.pptxConverter} onChange={(e) => void save({ pptxConverter: e.target.value as typeof s.pptxConverter }).then(() => window.api!.pptxTools().then(setTools))}>
            <option value="auto">Automatisch ({tools?.order[0] === 'powerpoint' ? 'PowerPoint' : tools?.order[0] === 'keynote' ? 'Keynote' : tools?.order[0] === 'libreoffice' ? 'LibreOffice' : '–'})</option>
            <option value="powerpoint">Microsoft PowerPoint</option>
            <option value="keynote">Keynote</option>
            <option value="libreoffice">LibreOffice</option>
          </select>
        </label>
        {tools?.powerpoint && (
          <p className="hint">
            Beim ersten Import fragt macOS, ob Presenter-Pro „Microsoft PowerPoint steuern“ darf. Bitte <b>OK</b> klicken. Falls PowerPoint nach dem Zugriff auf
            einen Ordner fragt, auf <b>Zugriff gewähren</b> klicken. Später ändern kannst du das unter Systemeinstellungen → Datenschutz &amp; Sicherheit → Automation.
          </p>
        )}
      </section>

      <section className="card">
        <h3>Darstellung</h3>
        <div className="row gap">
          <label className="inline">
            Überblendung (ms)
            <input type="number" min={0} max={3000} step={50} value={s.transitionMs} style={{ width: 90 }} onChange={(e) => setS({ ...s, transitionMs: Number(e.target.value) })} onBlur={() => void save({ transitionMs: s.transitionMs })} />
          </label>
          <label className="inline">
            Standard-Szene
            <select value={s.defaultSceneId ?? ''} onChange={(e) => void save({ defaultSceneId: e.target.value || null })}>
              {scenes.map((sc) => (
                <option key={sc.id} value={sc.id}>{sc.name}</option>
              ))}
            </select>
          </label>
        </div>
      </section>
    </div>
  )
}

function UrlRow({ label, url, copy }: { label: string; url: string; copy: (t: string) => void }) {
  return (
    <div className="url-row">
      {label && <span className="url-label">{label}</span>}
      <code className="grow">{url}</code>
      <button className="small" onClick={() => copy(url)}>Kopieren</button>
    </div>
  )
}
