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
