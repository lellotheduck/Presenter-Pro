import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openLyricsToSong, sectionKey, sectionLabel, sectionsToText, sngToSong, songToOpenLyrics, textToSections } from '../src/shared/songs.ts'
import { songSlides } from '../src/shared/slides.ts'

test('Abschnittsnamen', () => {
  assert.equal(sectionKey('Strophe 2'), 'v2')
  assert.equal(sectionKey('Refrain'), 'c')
  assert.equal(sectionKey('Chorus 2'), 'c2')
  assert.equal(sectionKey('Bridge'), 'b')
  assert.equal(sectionLabel('v3'), 'Strophe 3')
  assert.equal(sectionLabel('c'), 'Refrain')
})

test('Editor-Text ↔ Abschnitte', () => {
  const text = '[Strophe 1]\nA\nB\n\nC\n\n[Refrain]\nR1\nR2\n\n[Refrain]\nR3'
  const s = textToSections(text)
  assert.deepEqual(s.map((x) => x.key), ['v1', 'c', 'c2'])
  assert.deepEqual(s[0].slides, ['A\nB', 'C'])
  assert.deepEqual(textToSections(sectionsToText(s)), s)
})

test('Text ohne Überschrift wird Strophe 1', () => {
  assert.deepEqual(textToSections('Hallo\nWelt'), [{ key: 'v1', slides: ['Hallo\nWelt'] }])
})

test('OpenLyrics Rundreise inkl. Sonderzeichen', () => {
  const song = {
    id: 'x', title: 'Groß & <klein>', author: 'A, B', copyright: '© 2020', ccli: '123', keywords: '',
    verseOrder: ['v1', 'c', 'v1'], updatedAt: '2026-01-01T00:00:00.000Z',
    sections: [{ key: 'v1', slides: ['Zeile "1"\nZeile 2', 'Zeile 3'] }, { key: 'c', slides: ['Ref'] }]
  }
  const back = openLyricsToSong(songToOpenLyrics(song), 'x')
  assert.deepEqual(back, song)
  assert.equal(songSlides(back, 'i').length, 5)
})

test('OpenLyrics mit Akkorden und Kommentaren (OpenLP)', () => {
  const xml = `<song><properties><titles><title>T</title></titles></properties><lyrics>
    <verse name="v1"><lines><comment>x</comment><chord name="G"/>Hal<chord name="D"/>lo<br/>  Welt  </lines></verse></lyrics></song>`
  assert.deepEqual(openLyricsToSong(xml, 'id').sections, [{ key: 'v1', slides: ['Hallo\nWelt'] }])
})

test('SongBeamer .sng', () => {
  const sng = '#Title=Mein Lied\n#Author=Jemand\n---\nVerse 1\nZeile a\nZeile b\n---\nZeile c\n---\nChorus\nRef a\n'
  const s = sngToSong(sng, '')
  assert.equal(s.title, 'Mein Lied')
  assert.deepEqual(s.sections, [{ key: 'v1', slides: ['Zeile a\nZeile b', 'Zeile c'] }, { key: 'c', slides: ['Ref a'] }])
})
