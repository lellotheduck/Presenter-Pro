// Baut das Stream-Deck-Plugin und packt es als Presenter-Pro.streamDeckPlugin (ZIP)
import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const plugin = join(here, 'com.presenterpro.remote.sdPlugin')
await build({
  entryPoints: [join(here, 'src/plugin.ts')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  outfile: join(plugin, 'bin/plugin.js'),
  external: ['bufferutil', 'utf-8-validate']
})
const dist = join(here, 'dist')
mkdirSync(dist, { recursive: true })
const out = join(dist, 'Presenter-Pro.streamDeckPlugin')
rmSync(out, { force: true })
execFileSync('zip', ['-r', '-q', out, 'com.presenterpro.remote.sdPlugin', '-x', '*.DS_Store'], { cwd: here })
console.log('Erstellt:', out)
