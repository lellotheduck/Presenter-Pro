import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildBibleSlides, findBook, formatReference, parseReference } from '../src/shared/bible.ts'

test('Bücher erkennen', () => {
  assert.equal(findBook('Joh'), 43)
  assert.equal(findBook('Johannes'), 43)
  assert.equal(findBook('1. Joh'), 62)
  assert.equal(findBook('1Kor'), 46)
  assert.equal(findBook('1. Mose'), 1)
  assert.equal(findBook('Gen'), 1)
  assert.equal(findBook('Röm'), 45)
  assert.equal(findBook('Roemer'), 45)
  assert.equal(findBook('Ps'), 19)
  assert.equal(findBook('Offenb'), 66)
  assert.equal(findBook('Mt'), 40)
  assert.equal(findBook('Matthäus'), 40)
  assert.equal(findBook('Xyz'), null)
})

test('Stellenangaben parsen', () => {
  assert.deepEqual(parseReference('Joh 3,16'), { book: 43, segments: [{ chapter: 3, from: 16, to: 16 }] })
  assert.deepEqual(parseReference('Joh 3:16-18'), { book: 43, segments: [{ chapter: 3, from: 16, to: 18 }] })
  assert.deepEqual(parseReference('1. Kor 13,4-7'), { book: 46, segments: [{ chapter: 13, from: 4, to: 7 }] })
  assert.deepEqual(parseReference('Ps 23'), { book: 19, segments: [{ chapter: 23, from: 1, to: Infinity }] })
  assert.deepEqual(parseReference('Ps 23-24').segments.length, 2)
  assert.deepEqual(parseReference('Röm 8,28.31'), { book: 45, segments: [{ chapter: 8, from: 28, to: 28 }, { chapter: 8, from: 31, to: 31 }] })
  assert.deepEqual(parseReference('Joh 3,16f'), { book: 43, segments: [{ chapter: 3, from: 16, to: 17 }] })
  assert.deepEqual(parseReference('Joh 3,16; 4,2'), { book: 43, segments: [{ chapter: 3, from: 16, to: 16 }, { chapter: 4, from: 2, to: 2 }] })
  assert.deepEqual(parseReference('Joh 3,36-4,2'), { book: 43, segments: [{ chapter: 3, from: 36, to: Infinity }, { chapter: 4, from: 1, to: 2 }] })
  assert.ok('error' in parseReference('Hallo'))
})

test('Stellen formatieren', () => {
  const v = (chapter: number, verse: number) => ({ book: 43, chapter, verse })
  assert.equal(formatReference([v(3, 16)]), 'Johannes 3,16')
  assert.equal(formatReference([v(3, 16), v(3, 17), v(3, 18)]), 'Johannes 3,16–18')
  assert.equal(formatReference([v(3, 16), v(3, 18)]), 'Johannes 3,16.18')
  assert.equal(formatReference([v(3, 36), v(4, 1)]), 'Johannes 3,36–4,1')
  assert.equal(formatReference([v(3, 16), v(4, 2)]), 'Johannes 3,16; 4,2')
})

test('Bibelfolien', () => {
  const verses = [16, 17, 18].map((n) => ({ book: 43, chapter: 3, verse: n, text: `Vers ${n}` }))
  const s = buildBibleSlides(verses, { versesPerSlide: 2, showNumbers: true, translation: 'LUT1912' })
  assert.equal(s.length, 2)
  assert.equal(s[0].caption, 'Johannes 3,16–17 (LUT1912)')
  assert.equal(s[0].text, '¹⁶ Vers 16 ¹⁷ Vers 17')
  assert.equal(buildBibleSlides(verses, { versesPerSlide: 0, showNumbers: false })[0].text, 'Vers 16 Vers 17 Vers 18')
})
