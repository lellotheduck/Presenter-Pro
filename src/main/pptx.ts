// PowerPoint-Import: Die Original-Datei bleibt verknüpft. Wir konvertieren sie in ein PDF
// (LibreOffice oder – falls nicht vorhanden – Keynote), der Renderer zeichnet daraus PNGs.
// Ändert sich die Original-Datei, wird automatisch neu konvertiert.
import { app, BrowserWindow } from 'electron'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, watch, writeFileSync, type FSWatcher } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import JSZip from 'jszip'
import type { PptxInfo } from '@shared/types'
import { decodeXml } from '@shared/songs'
import { getSettings } from './settings'

interface Meta { mtimeMs: number; notes: string[]; count: number }

export type PptxLoadResult =
  | { status: 'ready'; info: PptxInfo }
  | { status: 'render'; pdfPath: string; mtimeMs: number; notes: string[]; notesAll: string[] }
  | { status: 'error'; error: string }

const cacheRoot = (): string => join(app.getPath('userData'), 'cache', 'pptx')
export const cacheDirFor = (path: string): string =>
  join(cacheRoot(), createHash('sha1').update(path).digest('hex').slice(0, 16))

function readMeta(dir: string): Meta | null {
  try {
    return JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as Meta
  } catch {
    return null
  }
}

function slideImage(dir: string, i: number): string {
  return join(dir, `slide-${String(i + 1).padStart(3, '0')}.png`)
}

function infoFromCache(path: string, dir: string, meta: Meta): PptxInfo {
  return {
    path,
    mtimeMs: meta.mtimeMs,
    slides: Array.from({ length: meta.count }, (_, i) => ({ image: slideImage(dir, i), notes: meta.notes[i] ?? '' }))
  }
}

export async function loadPptx(path: string, force = false): Promise<PptxLoadResult> {
  if (!existsSync(path)) return { status: 'error', error: `Datei nicht gefunden: ${path}` }
  const st = statSync(path)
  const dir = cacheDirFor(path)
  const meta = readMeta(dir)
  watchPptx(path)
  if (!force && meta && meta.mtimeMs === st.mtimeMs && existsSync(slideImage(dir, meta.count - 1))) {
    return { status: 'ready', info: infoFromCache(path, dir, meta) }
  }
  try {
    rmSync(dir, { recursive: true, force: true })
    mkdirSync(dir, { recursive: true })
    if (/\.pdf$/i.test(path)) return { status: 'render', pdfPath: path, mtimeMs: st.mtimeMs, notes: [], notesAll: [] }
    const empty = { visible: [] as string[], all: [] as string[] }
    const [pdfPath, notes] = await Promise.all([convertToPdf(path, dir), /\.pptx$/i.test(path) ? extractNotes(path).catch(() => empty) : Promise.resolve(empty)])
    return { status: 'render', pdfPath, mtimeMs: st.mtimeMs, notes: notes.visible, notesAll: notes.all }
  } catch (e) {
    return { status: 'error', error: (e as Error).message }
  }
}

/** Vom Renderer aufgerufen, nachdem er die PDF-Seiten als PNG gezeichnet hat */
export function saveRenderedSlides(path: string, mtimeMs: number, notes: string[], pngs: Uint8Array[]): PptxInfo {
  const dir = cacheDirFor(path)
  mkdirSync(dir, { recursive: true })
  pngs.forEach((png, i) => writeFileSync(slideImage(dir, i), png))
  const meta: Meta = { mtimeMs, notes, count: pngs.length }
  writeFileSync(join(dir, 'meta.json'), JSON.stringify(meta))
  return infoFromCache(path, dir, meta)
}

// ------------------------------------------------------------------ Konvertierung

function run(cmd: string, args: string[], timeoutMs = 180_000, env?: Record<string, string>): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: timeoutMs, maxBuffer: 10 * 1024 * 1024, env: env ? { ...process.env, ...env } : undefined, windowsHide: true }, (err, stdout, stderr) => {
      if (err) reject(new Error(`${basename(cmd)}: ${stderr || err.message}`))
      else resolve(stdout)
    })
  })
}

export function findLibreOffice(): string | null {
  const custom = getSettings().libreOfficePath
  const candidates = [
    custom,
    '/Applications/LibreOffice.app/Contents/MacOS/soffice',
    join(app.getPath('home'), 'Applications/LibreOffice.app/Contents/MacOS/soffice'),
    '/opt/homebrew/bin/soffice',
    '/usr/local/bin/soffice',
    '/usr/bin/soffice',
    '/usr/bin/libreoffice',
    'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
    'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe'
  ].filter(Boolean)
  return candidates.find((c) => existsSync(c)) ?? null
}

export function hasKeynote(): boolean {
  return process.platform === 'darwin' && existsSync('/Applications/Keynote.app')
}

export const POWERPOINT_APP = '/Applications/Microsoft PowerPoint.app'
const WIN_POWERPOINT = [
  'C:\\Program Files\\Microsoft Office\\root\\Office16\\POWERPNT.EXE',
  'C:\\Program Files (x86)\\Microsoft Office\\root\\Office16\\POWERPNT.EXE',
  'C:\\Program Files\\Microsoft Office\\Office16\\POWERPNT.EXE',
  'C:\\Program Files (x86)\\Microsoft Office\\Office16\\POWERPNT.EXE',
  'C:\\Program Files\\Microsoft Office\\root\\Office15\\POWERPNT.EXE'
]
export function hasPowerPoint(): boolean {
  if (process.platform === 'darwin') return existsSync(POWERPOINT_APP)
  if (process.platform === 'win32') return WIN_POWERPOINT.some((p) => existsSync(p))
  return false
}

export type Converter = 'powerpoint' | 'keynote' | 'libreoffice'

/** Welche Konverter sind verfügbar – in der Reihenfolge, in der sie probiert werden */
export function availableConverters(): Converter[] {
  const pref = getSettings().pptxConverter
  const all: Converter[] = []
  if (hasPowerPoint()) all.push('powerpoint')
  if (hasKeynote()) all.push('keynote')
  if (findLibreOffice()) all.push('libreoffice')
  if (pref && pref !== 'auto') return all.includes(pref) ? [pref, ...all.filter((c) => c !== pref)] : all
  return all
}

async function convertToPdf(path: string, outDir: string): Promise<string> {
  const converters = availableConverters()
  if (!converters.length) {
    throw new Error(
      'Für den PowerPoint-Import wird Microsoft PowerPoint, Keynote oder LibreOffice benötigt.'
    )
  }
  const errors: string[] = []
  for (const c of converters) {
    try {
      if (c === 'powerpoint') return await viaPowerPoint(path, outDir)
      if (c === 'keynote') return await viaKeynote(path, outDir)
      return await viaLibreOffice(path, outDir)
    } catch (e) {
      errors.push(`${c}: ${(e as Error).message}`)
    }
  }
  throw new Error(`Umwandlung fehlgeschlagen.\n${errors.join('\n')}`)
}

/**
 * Microsoft PowerPoint (per AppleScript) speichert die Präsentation als PDF.
 * PowerPoint ist „sandboxed“ und darf nur in seinen eigenen Ordner schreiben –
 * deshalb landet das PDF zuerst dort und wird dann in unseren Cache kopiert.
 * Ist die Datei in PowerPoint schon geöffnet, bleibt sie offen; startet PowerPoint
 * nur für die Umwandlung, wird es danach wieder beendet.
 */
async function viaPowerPoint(path: string, outDir: string): Promise<string> {
  if (process.platform === 'win32') return viaPowerPointWindows(path, outDir)
  const ppDocs = join(app.getPath('home'), 'Library/Containers/com.microsoft.Powerpoint/Data/Documents')
  const tmpName = `presenter-pro-${createHash('sha1').update(path + Date.now()).digest('hex').slice(0, 10)}.pdf`
  const ppOut = join(ppDocs, tmpName)
  const script = `
    on run argv
      set inPath to item 1 of argv
      set outPath to item 2 of argv
      set wasRunning to application "Microsoft PowerPoint" is running
      tell application "Microsoft PowerPoint"
        set countBefore to count of presentations
        open (POSIX file inPath)
        delay 0.5
        set pres to active presentation
        set openedByUs to ((count of presentations) > countBefore)
        try
          save pres in outPath as save as PDF
        on error
          save pres in ((POSIX file outPath) as text) as save as PDF
        end try
        if openedByUs then close pres saving no
        if (not wasRunning) and ((count of presentations) = 0) then quit
      end tell
    end run`
  await run('/usr/bin/osascript', ['-e', script, path, ppOut], 240_000)
  // PowerPoint schreibt manchmal leicht verzögert
  for (let i = 0; i < 20 && !existsSync(ppOut); i++) await new Promise((r) => setTimeout(r, 250))
  if (!existsSync(ppOut)) throw new Error('PowerPoint hat kein PDF erzeugt.')
  const out = join(outDir, 'slides.pdf')
  copyFileSync(ppOut, out)
  rmSync(ppOut, { force: true })
  return out
}

/** Windows: PowerPoint über die Office-Schnittstelle (COM) per PowerShell als PDF speichern */
async function viaPowerPointWindows(path: string, outDir: string): Promise<string> {
  const out = join(outDir, 'slides.pdf')
  const script = [
    "$ErrorActionPreference = 'Stop'",
    '$app = New-Object -ComObject PowerPoint.Application',
    '$before = $app.Presentations.Count',
    // ReadOnly = msoTrue (-1), Untitled = msoFalse (0), WithWindow = msoFalse (0)
    '$pres = $app.Presentations.Open($env:PP_IN, -1, 0, 0)',
    '$pres.SaveAs($env:PP_OUT, 32)', // ppSaveAsPDF
    '$pres.Close()',
    'if ($before -eq 0 -and $app.Presentations.Count -eq 0) { $app.Quit() }'
  ].join('; ')
  await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], 240_000, { PP_IN: path, PP_OUT: out })
  if (!existsSync(out)) throw new Error('PowerPoint hat kein PDF erzeugt.')
  return out
}

async function viaKeynote(path: string, outDir: string): Promise<string> {
  const out = join(outDir, 'slides.pdf')
  const script = `
    on run argv
      set inFile to POSIX file (item 1 of argv)
      set outFile to POSIX file (item 2 of argv)
      tell application "Keynote"
        set doc to open inFile
        export doc to outFile as PDF with properties {PDF image quality:Best, skipped slides:false}
        close doc saving no
      end tell
    end run`
  await run('/usr/bin/osascript', ['-e', script, path, out])
  if (!existsSync(out)) throw new Error('Keynote hat kein PDF erzeugt.')
  return out
}

async function viaLibreOffice(path: string, outDir: string): Promise<string> {
  const soffice = findLibreOffice()!
  const profile = pathToFileURL(join(app.getPath('userData'), 'libreoffice-profile')).href
  await run(soffice, [`-env:UserInstallation=${profile}`, '--headless', '--norestore', '--convert-to', 'pdf', '--outdir', outDir, path])
  const pdf = readdirSync(outDir).find((f) => f.toLowerCase().endsWith('.pdf'))
  if (!pdf) throw new Error('LibreOffice hat kein PDF erzeugt.')
  return join(outDir, pdf)
}

/** Liest die Sprecher-Notizen in Folienreihenfolge (ausgeblendete Folien werden übersprungen) */
export async function extractNotes(path: string): Promise<{ visible: string[]; all: string[] }> {
  const zip = await JSZip.loadAsync(readFileSync(path))
  const read = async (p: string): Promise<string> => (await zip.file(p)?.async('string')) ?? ''
  const pres = await read('ppt/presentation.xml')
  const presRels = parseRels(await read('ppt/_rels/presentation.xml.rels'))
  const ids = [...pres.matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)].map((m) => m[1])
  const notes: string[] = []
  const all: string[] = []
  for (const rid of ids) {
    const target = presRels.get(rid)
    if (!target) continue
    const slidePath = join('ppt', target).replace(/\\/g, '/')
    const slideXml = await read(slidePath)
    const hidden = /<p:sld\b[^>]*\bshow="(0|false)"/.test(slideXml)
    const rels = parseRels(await read(join(dirname(slidePath), '_rels', basename(slidePath) + '.rels').replace(/\\/g, '/')))
    const notesTarget = [...rels.entries()].find(([, t]) => /notesSlide/i.test(t))?.[1]
    const text = notesTarget ? notesText(await read(join(dirname(slidePath), notesTarget).replace(/\\/g, '/'))) : ''
    all.push(text)
    if (!hidden) notes.push(text)
  }
  return { visible: notes, all }
}

function parseRels(xml: string): Map<string, string> {
  const map = new Map<string, string>()
  for (const m of xml.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = /Id="([^"]+)"/.exec(m[1])?.[1]
    const target = /Target="([^"]+)"/.exec(m[1])?.[1]
    if (id && target) map.set(id, target)
  }
  return map
}

function notesText(xml: string): string {
  const shapes = xml.split(/<p:sp>|<p:sp\s/).slice(1)
  const body = shapes.filter((s) => /<p:ph\b[^>]*type="body"/.test(s))
  return body
    .map((s) =>
      s
        .split('</a:p>')
        .map((p) => [...p.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => decodeXml(m[1])).join(''))
        .join('\n')
    )
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// ------------------------------------------------------------------ Überwachung der Original-Dateien

const watchers = new Map<string, FSWatcher>()
const debounce = new Map<string, NodeJS.Timeout>()

function watchPptx(path: string): void {
  if (watchers.has(path)) return
  try {
    const w = watch(path, () => {
      clearTimeout(debounce.get(path))
      debounce.set(
        path,
        setTimeout(() => {
          for (const win of BrowserWindow.getAllWindows()) win.webContents.send('pptx:changed', path)
        }, 1500)
      )
    })
    w.on('error', () => watchers.delete(path))
    watchers.set(path, w)
  } catch {
    /* Datei evtl. auf Netzlaufwerk – dann ohne Überwachung */
  }
}

export function closeWatchers(): void {
  for (const w of watchers.values()) w.close()
  watchers.clear()
}
