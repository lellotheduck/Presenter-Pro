import { useEffect, useState } from 'react'
import type { ServerInfo, Settings, Shortcuts } from '@shared/types'
import { useStore } from '../store'
import { StyleEditor } from './ScenesView'
import type { BibleInfo } from '@shared/types'
import { applyMode, TARGETS } from './ObsView'
import { BLOCKS } from '@shared/obs'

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
  const [busy, setBusy] = useState(false)
  const [bibles, setBibles] = useState<BibleInfo[]>([])
  const [ndi, setNdi] = useState<{ available: boolean; path: string; error: string; senders: string[] } | null>(null)
  const [audioOutputs, setAudioOutputs] = useState<string[]>([])

  useEffect(() => {
    void window.api!.serverInfo().then(setServer)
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
      <section className="card mode-card">
        <h3>Betriebsart</h3>
        <div className="mode-options">
          <button
            className={`mode-option ${s.mode === 'standalone' ? 'selected' : ''}`}
            onClick={async () => {
              const r = await applyMode(s, 'standalone', s.obsTarget)
              setS(r.settings)
            }}
          >
            <strong>🖥 Eigenständig (ohne OBS)</strong>
            <span>Presenter-Pro steuert Beamer und Bildschirme selbst. Mit den Szenen-Knöpfen im Live-Bereich wählst du, was zu sehen ist: Vollbild, Bibelstelle, Bauchbinde, Countdown, Noten …</span>
          </button>
          <button
            className={`mode-option ${s.mode === 'obs' ? 'selected' : ''}`}
            onClick={async () => {
              const r = await applyMode(s, 'obs', s.obsTarget)
              setS(r.settings)
              if (r.ndiError) notify(`NDI: ${r.ndiError}`, 'error')
            }}
          >
            <strong>🎬 Über OBS steuern</strong>
            <span>Presenter-Pro liefert jeden Baustein einzeln (Liedtext, Bibelstelle, Noten, Folien, Countdown). In OBS entscheidest du, was gesendet wird.</span>
          </button>
        </div>
        {s.mode === 'obs' && (
          <>
            <label>Wo läuft OBS?</label>
            <div className="mode-targets">
              {TARGETS.map((t) => (
                <label key={t.id} className="inline">
                  <input
                    type="radio"
                    checked={s.obsTarget === t.id}
                    onChange={async () => {
                      const r = await applyMode(s, 'obs', t.id)
                      setS(r.settings)
                      if (r.ndiError) notify(`NDI: ${r.ndiError}`, 'error')
                    }}
                  />
                  <span><b>{t.label}</b> – {t.hint}</span>
                </label>
              ))}
            </div>
            <p className="hint">
              Die Einstellungen werden automatisch angepasst (Netzwerk-Freigabe, NDI-Quellen). Oben erscheint der Bereich <b>OBS-Ausgaben</b> mit allen Links.
              Ton per Dante: siehe „Ton (Dante)“ weiter unten.
            </p>
            <div>
              <button className="primary" onClick={() => useStore.setState({ view: 'obs' })}>OBS-Ausgaben öffnen</button>
            </div>
          </>
        )}
      </section>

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
        <h3>OBS & NDI</h3>
        <p className="hint">
          Die einzelnen Bausteine (Liedtext, Bibelstelle, Noten, Folien, Countdown) mit ihren Links bzw. NDI-Quellen findest du im Bereich <b>OBS-Ausgaben</b>.
        </p>
        <div>
          <button onClick={() => useStore.setState({ view: 'obs' })}>OBS-Ausgaben öffnen</button>
        </div>
        <UrlRow label="Bühnenansicht" url={`${base}/stage`} copy={copy} />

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
        <p className="hint">Alles zum Countdown (Start, Texte, Schrift, OBS/NDI) findest du oben im eigenen Bereich <b>⏱ Countdown</b>.</p>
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
      <AboutCard />
    </div>
  )
}

/** Über das Programm: Version, Lizenz, Hinweise */
function AboutCard() {
  const [info, setInfo] = useState<{ version: string; electron: string; platform: string; arch: string } | null>(null)
  useEffect(() => void window.api!.appInfo().then(setInfo), [])
  return (
    <section className="card about-card">
      <h3>Über Presenter-Pro</h3>
      <p>
        <b>Version {info?.version}</b> <span className="muted">· {info?.platform === 'darwin' ? 'macOS' : info?.platform === 'win32' ? 'Windows' : info?.platform} {info?.arch} · Electron {info?.electron}</span>
      </p>
      <p className="hint">{ABOUT.copyright} · Lizenz: {ABOUT.license}</p>
      <p className="hint">
        Dieses Programm wird ohne Gewähr bereitgestellt. Presenter-Pro arbeitet vollständig auf diesem Rechner und sendet keine Daten an die Entwickler.
      </p>
      <div className="row gap wrap">
        <button className="small" onClick={() => void window.api!.openLegal('LICENSE.txt')}>Lizenz</button>
        <button className="small" onClick={() => void window.api!.openLegal('THIRD_PARTY_NOTICES.md')}>Lizenzen von Drittanbietern</button>
        <button className="small" onClick={() => void window.api!.openLegal('DATENSCHUTZ.md')}>Datenschutz</button>
        <button className="small" onClick={() => void window.api!.openLegal('RECHTLICHES.md')}>Rechtliche Hinweise</button>
        <button className="small" onClick={() => void window.api!.openExternal('https://github.com/lellotheduck/Presenter-Pro')}>Projektseite</button>
      </div>
      <p className="hint small-text">
        NDI® ist eine eingetragene Marke der Vizrt NDI AB (ndi.video). OBS Studio, Stream Deck (Elgato/Corsair), Bitfocus Companion, Nextcloud, Dante (Audinate) und Chameye sind Marken ihrer
        jeweiligen Inhaber. Presenter-Pro steht in keiner Verbindung zu diesen Herstellern. Enthält FFmpeg (GPL-3.0) und die Lutherbibel 1912 (gemeinfrei).
      </p>
    </section>
  )
}

/** Angaben zu Urheber und Lizenz (vor der Veröffentlichung festlegen) */
export const ABOUT = { copyright: '© 2026 [HERAUSGEBER]', license: '[LIZENZ]' }

function UrlRow({ label, url, copy }: { label: string; url: string; copy: (t: string) => void }) {
  return (
    <div className="url-row">
      {label && <span className="url-label">{label}</span>}
      <code className="grow">{url}</code>
      <button className="small" onClick={() => copy(url)}>Kopieren</button>
    </div>
  )
}
