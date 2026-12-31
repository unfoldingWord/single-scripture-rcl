import type { BookObjectsType, VerseReferencesType } from '../types'
import { emptyContent } from './ScriptureSettings'

const FRONT = 'front' // the text before verse 1

/** a title that isn't aligned (such as `\d A psalm of David`) has no type, and would not be shown */
const showTitle = verseObject => (
  verseObject.tag === 'd' && verseObject.text && !verseObject.type ? { ...verseObject, type: 'text' } : verseObject
)

/**
 * get every verse of a chapter in reading order: any text before verse 1 (verse `front`), then the verses and verse spans
 * @param {string|number} chapter
 * @param {object} bookObjects - parsed usfm for book
 * @return {array} - empty if the book doesn't have the chapter
 */
export function getVersesForChapter(chapter: string | number, bookObjects: BookObjectsType | null): VerseReferencesType {
  const verses = bookObjects?.chapters?.[chapter] || {}
  const getOrder = (verse: string) => (verse === FRONT ? 0 : parseInt(verse))

  const versesForChapter = Object.keys(verses)
    .filter(verse => !isNaN(getOrder(verse)))
    .sort((a, b) => getOrder(a) - getOrder(b))
    .map(verse => {
      // @ts-ignore
      const verseObjects = verses[verse]?.verseObjects || []
      return {
        chapter,
        verse,
        verseData: { verseObjects: verse === FRONT ? verseObjects.map(showTitle) : verseObjects },
      }
    })
    .filter(({ verse, verseData }) => verse !== FRONT || !emptyContent(verseData.verseObjects))
  // @ts-ignore
  return versesForChapter
}

export const getVerseKey = ({ chapter, verse }: any): string => `${chapter}:${verse}`

/**
 * get what to show in a card, in order: the verses of the chapter, with the current verses replaced by their panes
 * @param {array} chapterVerses - see getVersesForChapter; empty to show only the current verses
 * @param {string[]} currentVerses - the verses the user is at, such as ['1:3']
 * @return {array} for a current verse, `paneIndex` is its index in currentVerses; otherwise it is -1. Current verses that
 *    aren't in the chapter (such as a missing verse, or one in the next chapter) are last, so every pane is shown.
 */
export function arrangeVerses(chapterVerses: VerseReferencesType, currentVerses: string[]): { paneIndex: number, verseRef: any }[] {
  const items = chapterVerses.map((verseRef: any) => ({ paneIndex: currentVerses.indexOf(getVerseKey(verseRef)), verseRef }))
  const others = currentVerses
    .map((_, paneIndex) => ({ paneIndex, verseRef: null }))
    .filter(({ paneIndex }) => !items.some(item => item.paneIndex === paneIndex))
  return [...items, ...others]
}
