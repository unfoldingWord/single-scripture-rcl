/// <reference types="jest" />
import usfmjs from 'usfm-js'
import { arrangeVerses, getVersesForChapter } from '../chapterVerses'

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

describe('arrangeVerses', () => {
  const arrange = (chapter, currentVerses) => arrangeVerses(getVersesForChapter(chapter, book), currentVerses)
    .map(({ paneIndex, verseRef }) => (paneIndex >= 0 ? `pane ${paneIndex}` : verseRef.verse))

  it('puts the panes of the current verses in place of their text, also for a verse span', () => {
    expect(arrange('3', ['3:2-3', '3:4'])).toEqual(['front', '1', 'pane 0', 'pane 1', '10'])
  })

  it('shows only the panes without a chapter', () => {
    expect(arrange('5', ['3:1', '3:2'])).toEqual(['pane 0', 'pane 1'])
  })

  it('keeps the panes of verses that are not in the chapter', () => {
    expect(arrange('4', ['4:1', '5:1'])).toEqual(['pane 0', 'pane 1'])
    expect(arrange('4', ['4:9'])).toEqual(['1', 'pane 0'])
  })
})
