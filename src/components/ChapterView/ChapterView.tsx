import * as React from 'react'
import { VerseObjects } from 'scripture-resources-rcl'
import type { VerseReferencesType } from '../../types'
import { Container, Content } from '../ScripturePane/styled'

const CURRENT_VERSE_STYLE = {
  backgroundColor: 'rgba(49, 173, 227, 0.1)',
  boxShadow: 'inset 3px 0 0 #31ADE3',
}
// TRICKY - the card scrolls its content to the top 100 ms after it is first shown, so scroll to the verse after that
const SCROLL_DELAY = 150
const SCROLL_MARGIN = 8

interface Props {
  contentStyle: any;
  /** the verses the user is at, such as ['1:3'] */
  currentVerses: string[];
  direction: string;
  disableWordPopover: boolean;
  getLexiconData: Function;
  refStyle: any;
  translate: Function;
  /** every verse of the chapter, see getVersesForChapter */
  verses: VerseReferencesType;
}

const getVerseKey = ({ chapter, verse }) => `${chapter}:${verse}`

/** scroll the card (and not the page) to its top, or to an element if it isn't fully shown */
function scrollIntoCard(element: HTMLElement, toTop: boolean) {
  let card = element.parentElement

  while (card && !/auto|scroll/.test(getComputedStyle(card).overflowY)) {
    card = card.parentElement
  }

  if (card && card !== document.body && card !== document.documentElement) {
    const elementRect = element.getBoundingClientRect()
    const cardRect = card.getBoundingClientRect()

    if (toTop) {
      card.scrollTop = 0
    } else if (elementRect.top < cardRect.top || elementRect.bottom > cardRect.bottom) {
      card.scrollTop += elementRect.top - cardRect.top - SCROLL_MARGIN
    }
  }
}

/** read-only view of a whole chapter, with the current verse marked */
export default function ChapterView({
  contentStyle,
  currentVerses,
  direction,
  disableWordPopover,
  getLexiconData,
  refStyle,
  translate,
  verses,
}: Props) {
  const currentVerseRef = React.useRef(null)
  const firstCurrentVerse = currentVerses[0]
  // at the first verse, also show the title above it
  const firstVerse: any = verses.find(({ verse }: any) => verse !== 'front')
  const isAtStart = !!firstVerse && getVerseKey(firstVerse) === firstCurrentVerse

  React.useEffect(() => {
    const timer = setTimeout(() => {
      currentVerseRef.current && scrollIntoCard(currentVerseRef.current, isAtStart)
    }, SCROLL_DELAY)
    return () => clearTimeout(timer)
  }, [firstCurrentVerse, verses])

  return (
    <>
      {verses.map((verseRef: any) => {
        const verseKey = getVerseKey(verseRef)
        const isCurrent = currentVerses.includes(verseKey)

        return (
          <div
            key={verseKey}
            ref={verseKey === firstCurrentVerse ? currentVerseRef : null}
            aria-current={isCurrent ? 'true' : undefined}
            style={isCurrent ? CURRENT_VERSE_STYLE : undefined}
          >
            {/* @ts-ignore */}
            <Container style={{ direction, paddingBottom: '0.5em' }}>
              <Content>
                {verseRef.verse !== 'front' && <span style={refStyle}> {verseKey}&nbsp;</span>}
                <span style={contentStyle}>
                  <VerseObjects
                    verseKey={verseKey}
                    verseObjects={verseRef.verseData.verseObjects}
                    disableWordPopover={disableWordPopover}
                    getLexiconData={getLexiconData}
                    translate={translate}
                  />
                </span>
              </Content>
            </Container>
          </div>
        )
      })}
    </>
  )
}
