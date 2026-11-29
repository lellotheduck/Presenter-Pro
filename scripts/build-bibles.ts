// Wandelt die mitgelieferte Lutherbibel 1912 (Zefania XML, CC0) in eine kompakte JSON-Datei um.
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { emptyBible, parseZefania } from '../src/main/zefania.ts'

const out = join(import.meta.dirname, '..', 'resources', 'bibles')
const target = join(out, 'LUT1912.json')
if (!existsSync(target)) {
  const dir = join(import.meta.dirname, '..', 'node_modules', 'xmlbible-lut1912', 'text')
  const bible = emptyBible('LUT1912')
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.xml')).sort()) parseZefania(readFileSync(join(dir, f), 'utf8'), bible)
  bible.name = 'Luther 1912'
  bible.short = 'LUT1912'
  mkdirSync(out, { recursive: true })
  writeFileSync(target, JSON.stringify(bible))
  const verses = Object.values(bible.books).flat(2).filter(Boolean).length
  console.log(`Bibel erstellt: ${target} (${Object.keys(bible.books).length} Bücher, ${verses} Verse)`)
}
