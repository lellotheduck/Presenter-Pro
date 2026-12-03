// Erzeugt THIRD_PARTY_NOTICES.md: alle in der App enthaltenen Fremdbausteine mit Lizenztext.
// Enthalten sind: Laufzeit-Abhängigkeiten (npm ls --omit=dev) + im Renderer gebündelte Pakete + Electron.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const nm = join(root, 'node_modules')

// Im Renderer/Hauptprozess gebündelte Pakete (stehen in devDependencies, landen aber im Programm)
const BUNDLED = ['react', 'react-dom', 'scheduler', 'zustand', 'pdfjs-dist', 'electron', 'xmlbible-lut1912']

function prodTree() {
  const out = execFileSync('npm', ['ls', '--omit=dev', '--all', '--json'], { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' })
  const names = new Set()
  const walk = (deps) => {
    for (const [name, d] of Object.entries(deps ?? {})) {
      if (names.has(name)) continue
      names.add(name)
      walk(d.dependencies)
    }
  }
  walk(JSON.parse(out).dependencies)
  return [...names]
}

function findPkgDir(name) {
  const direct = join(nm, name)
  if (existsSync(join(direct, 'package.json'))) return direct
  // verschachtelt (z. B. node_modules/ffmpeg-static/node_modules/…)
  const stack = [nm]
  while (stack.length) {
    const d = stack.pop()
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (!e.isDirectory()) continue
      const p = join(d, e.name)
      if (e.name === 'node_modules') stack.push(p)
      else if (e.name.startsWith('@')) stack.push(p)
      else if (existsSync(join(p, 'node_modules'))) stack.push(join(p, 'node_modules'))
      if (p.endsWith(join('node_modules', name)) && existsSync(join(p, 'package.json'))) return p
    }
  }
  return null
}

function licenseText(dir) {
  const f = readdirSync(dir).find((x) => /^(licen[cs]e|copying)(\.(md|txt))?$/i.test(x))
  return f ? readFileSync(join(dir, f), 'utf8').trim() : ''
}

const names = [...new Set([...BUNDLED, ...prodTree()])].sort((a, b) => a.localeCompare(b))
let md = `# Drittanbieter-Software in StageDeck

StageDeck enthält die folgenden Bausteine anderer Autorinnen und Autoren. Ihre Lizenzen gelten unverändert weiter.
Diese Datei wird beim Build automatisch erzeugt (\`scripts/licenses.mjs\`).

| Paket | Version | Lizenz |
|---|---|---|
`
const sections = []
for (const name of names) {
  const dir = findPkgDir(name)
  if (!dir) continue
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  const lic = typeof pkg.license === 'string' ? pkg.license : pkg.license?.type ?? 'siehe Text'
  md += `| ${name} | ${pkg.version} | ${lic} |\n`
  let text = licenseText(dir)
  if (name === 'ffmpeg-static' && existsSync(join(dir, 'ffmpeg.LICENSE'))) {
    text += '\n\n--- Lizenz des enthaltenen FFmpeg-Programms ---\n\n' + readFileSync(join(dir, 'ffmpeg.LICENSE'), 'utf8').trim()
    if (existsSync(join(dir, 'ffmpeg.README'))) text += '\n\n--- Herkunft und Bauinformationen des FFmpeg-Programms ---\n\n' + readFileSync(join(dir, 'ffmpeg.README'), 'utf8').trim()
  }
  sections.push(`## ${name} ${pkg.version} (${lic})\n\n${pkg.homepage ? pkg.homepage + '\n\n' : ''}\`\`\`\n${text || `Lizenz: ${lic}`}\n\`\`\`\n`)
}
md += `
Electron enthält außerdem Chromium und weitere Komponenten; deren Lizenzen liegen dem Programm bei
(\`LICENSES.chromium.html\`, \`LICENSE.electron.txt\`).

**FFmpeg** (GPL-3.0) wird als eigenständiges Programm mitgeliefert und von StageDeck nur aufgerufen.
Der FFmpeg-Quellcode liegt jedem Release auf der Projektseite bei (ffmpeg-quellcode-*.tar.*) und ist unter
https://ffmpeg.org/download.html erhältlich; die Bauinformationen des enthaltenen Programms stehen unten im
Abschnitt „ffmpeg-static“. Auf Anfrage stellen wir den entsprechenden Quellcode mindestens drei Jahre lang
auch selbst zur Verfügung (siehe RECHTLICHES.md).

**Lutherbibel 1912** (xmlbible-lut1912): gemeinfrei, Datensatz unter CC0-1.0.

---

${sections.join('\n')}`
writeFileSync(join(root, 'THIRD_PARTY_NOTICES.md'), md)
mkdirSync(join(root, 'resources', 'licenses'), { recursive: true })
writeFileSync(join(root, 'resources', 'licenses', 'THIRD_PARTY_NOTICES.md'), md)
console.log(`Lizenzhinweise: ${names.length} Pakete → THIRD_PARTY_NOTICES.md`)
