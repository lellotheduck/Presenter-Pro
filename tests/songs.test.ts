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
    verseOrder: ['v1', 'c', 'v1'], updatedAt: '2026-01-01T00:00:00.000Z', songbooks: [{ name: 'Feiern & Loben', entry: '12' }, { name: 'Gemeinde', entry: '' }],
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

import { parseVerseOrder, songToTxt, txtToSongs, SONG_TXT_TEMPLATE } from '../src/shared/songs.ts'

test('TXT-Vorlage: Platzhalter leer, Reihenfolge, Abschnitte', () => {
  const [s] = txtToSongs(SONG_TXT_TEMPLATE, 'Dateiname')
  assert.equal(s.title, 'Dateiname')
  assert.equal(s.author, '')
  assert.equal(s.ccli, '')
  assert.deepEqual(s.verseOrder, ['v1', 'c', 'v2', 'c', 'b', 'c', 'e'])
  assert.deepEqual(s.sections.map((x) => x.key), ['v1', 'c', 'v2', 'b', 'e'])
  assert.deepEqual(s.sections[0].slides, ['Erste Folie, Zeile 1\nErste Folie, Zeile 2', 'Zweite Folie, Zeile 1\nZweite Folie, Zeile 2'])
  assert.equal(songSlides(s, 'x').length, 2 + 2 + 2 + 2 + 1 + 2 + 1)
})

test('TXT: ausgefüllt, mehrere Lieder in einer Datei, Windows-Zeilenenden', () => {
  const txt = 'Titel: Lied A\r\nAutor(en): Text: X · Musik: Y\r\nCopyright: © 2020 Verlag\r\nCCLI-Nr.: 12345\r\nReihenfolge: Strophe 1, Refrain\r\n\r\n[Strophe 1]\r\nA1\r\n\r\n[Refrain]\r\nR1\r\n\r\nTitel: Lied B\r\n\r\n[Strophe 1]\r\nB1\r\n'
  const songs = txtToSongs(txt, 'f')
  assert.equal(songs.length, 2)
  assert.equal(songs[0].title, 'Lied A')
  assert.equal(songs[0].author, 'Text: X · Musik: Y')
  assert.equal(songs[0].copyright, '© 2020 Verlag')
  assert.equal(songs[0].ccli, '12345')
  assert.deepEqual(songs[0].verseOrder, ['v1', 'c'])
  assert.equal(songs[1].title, 'Lied B')
  assert.deepEqual(songs[1].sections, [{ key: 'v1', slides: ['B1'] }])
})

test('TXT ohne Kopfzeilen (altes Format) und Export-Rundreise', () => {
  const [old] = txtToSongs('Mein Lied\n\n[Refrain]\nHallo', 'f')
  assert.equal(old.title, 'Mein Lied')
  const [s] = txtToSongs('Titel: X\nReihenfolge: v1 c v1\n\n[Strophe 1]\nA\n\n[Refrain]\nB', 'f')
  const [back] = txtToSongs(songToTxt(s), 'f')
  assert.deepEqual({ ...back, updatedAt: '' }, { ...s, updatedAt: '' })
  assert.deepEqual(parseVerseOrder('Strophe 1 Refrain Strophe 2 Bridge Schluss'), ['v1', 'c', 'v2', 'b', 'e'])
})

test('TXT: Liedermappe und Nummer', () => {
  const [s] = txtToSongs('Titel: A\nLiedermappe: Feiern & Loben\nNr.: 123\n\n[Strophe 1]\nx', 'f')
  assert.deepEqual(s.songbooks, [{ name: 'Feiern & Loben', entry: '123' }])
  const [n] = txtToSongs('Titel: B\nNr.: 7\n\n[Strophe 1]\nx', 'f')
  assert.deepEqual(n.songbooks, [{ name: '', entry: '7' }])
  const [t] = txtToSongs(SONG_TXT_TEMPLATE, 'f')
  assert.deepEqual(t.songbooks, [])
  const [back] = txtToSongs(songToTxt(s), 'f')
  assert.deepEqual(back.songbooks, s.songbooks)
})
