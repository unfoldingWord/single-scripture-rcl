/// <reference types="jest" />
import usfmjs from 'usfm-js'
import { getVersesForChapter } from '../chapterVerses'

const book = usfmjs.toJSON([
  '\\id PSA',
  '\\c 3', '\\d A psalm of David', '\\q1', '\\v 1 Yahweh', '\\v 2-3 Many', '\\v 10 Ten', '\\v 4 You',
  '\\c 4', '\\p', '\\v 1 Answer me',
].join('\n'))

const getVerseIds = chapter => getVersesForChapter(chapter, book).map(({ verse }: any) => verse)

describe('getVersesForChapter', () => {
  it('returns the title, verses and verse spans in reading order', () => {
    expect(getVerseIds('3')).toEqual(['front', '1', '2-3', '4', '10'])
  })

  it('makes the title showable without changing the book', () => {
    const [front]: any = getVersesForChapter('3', book)
    expect(front.verseData.verseObjects[0]).toMatchObject({ tag: 'd', type: 'text', text: 'A psalm of David\n' })
    expect(book.chapters['3'].front.verseObjects[0].type).toBeUndefined()
  })

  it('leaves out an empty front', () => {
    expect(getVerseIds(4)).toEqual(['1'])
  })

  it('returns nothing for a missing chapter or book', () => {
    expect(getVerseIds('5')).toEqual([])
    expect(getVersesForChapter('1', null)).toEqual([])
  })
})
