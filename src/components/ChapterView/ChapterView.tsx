import * as React from 'react'
import { SelectionsContext, VerseObjects } from 'scripture-resources-rcl'
import type { VerseReferencesType } from '../../types'
import { arrangeVerses, getVerseKey } from '../../utils/chapterVerses'
import { localize } from '../../utils/localize'
import { Container, Content } from '../ScripturePane/styled'

const CURRENT_VERSE_STYLE = {
  backgroundColor: 'rgba(49, 173, 227, 0.1)',
  boxShadow: 'inset 3px 0 0 #31ADE3',
}
const VERSE_BUTTON_STYLE: any = {
  background: 'none',
  border: 0,
  color: 'inherit',
  cursor: 'pointer',
  font: 'inherit',
  letterSpacing: 'inherit',
  padding: 0,
}
// TRICKY - the card scrolls its content to the top 100 ms after it is first shown, so scroll to the verse after that
const SCROLL_DELAY = 150
const SCROLL_MARGIN = 8

interface Props {
  contentStyle: any;
  /** the panes of the current verses, in the same order as currentVerses */
  children: any;
  /** the verses the user is at, such as ['1:3'] */
  currentVerses: string[];
  direction: string;
  disableWordPopover: boolean;
  getLexiconData: Function;
  /** if true then the verse numbers can't be clicked, such as while the current verse is being edited */
  disableVerseSelect?: boolean;
  /** optional: called with { chapter, verse } when the user clicks the text of another verse, to edit it */
  onVerseEdit?: Function;
  /** optional: called with { chapter, verse } when the user clicks the number of another verse */
  onVerseSelect?: Function;
  refStyle: any;
  translate: Function;
  /** every verse of the chapter, see getVersesForChapter. If empty, only the current verses are shown */
  verses: VerseReferencesType;
}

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

/** the callback with the chapter and verse; a verse span such as 2-3 goes to its first verse */
const callWithVerse = (callback, { chapter, verse }) => callback?.({ chapter: `${chapter}`, verse: `${parseInt(verse)}` })

/** true if the user is selecting text, such as to copy it, and not just clicking */
const isSelectingText = () => !!window.getSelection?.()?.toString()

/**
 * text of a verse other than the current ones. It is only rendered again if its props change, since a long chapter has
 * thousands of words and the card renders often
 */
const OtherVerse = React.memo(function OtherVerse({
  contentStyle,
  direction,
  disableVerseSelect,
  disableWordPopover,
  getLexiconData,
  onEdit,
  onSelect,
  refStyle,
  translate,
  verseRef,
}: any) {
  const verseKey = getVerseKey(verseRef)
  const canEdit = onEdit && !disableVerseSelect && verseRef.verse !== 'front'
  const label = localize(translate, 'card.go_to_verse', { reference: verseKey })

  return (
    // the selected quote is only in the current verses, so don't render again when it changes
    <SelectionsContext.Provider value={null}>
      {/* @ts-ignore */}
      <Container style={{ direction, paddingBottom: '0.5em' }}>
        <Content>
          {verseRef.verse !== 'front' && (
            <span style={refStyle}> {onSelect ? (
              <button
                type='button'
                aria-disabled={disableVerseSelect ? 'true' : undefined}
                aria-label={label}
                onClick={disableVerseSelect ? undefined : () => onSelect(verseRef)}
                style={VERSE_BUTTON_STYLE}
                title={label}
              >
                {verseKey}
              </button>
            ) : verseKey}&nbsp;</span>
          )}
          <span
            onClick={canEdit ? () => !isSelectingText() && onEdit(verseRef) : undefined}
            style={canEdit ? { ...contentStyle, cursor: 'pointer' } : contentStyle}
          >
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
    </SelectionsContext.Provider>
  )
})

/** the panes of the current verses and, if there are `verses`, the rest of the chapter around them as read-only text */
export default function ChapterView({
  children,
  contentStyle,
  currentVerses,
  direction,
  disableVerseSelect,
  disableWordPopover,
  getLexiconData,
  onVerseEdit,
  onVerseSelect,
  refStyle,
  translate,
  verses,
}: Props) {
  const currentVerseRef = React.useRef(null)
  const panes = React.Children.toArray(children)
  const isChapterShown = !!verses.length
  const firstCurrentVerse = currentVerses[0]
  // at the first verse, also show the title above it
  const firstVerse: any = verses.find(({ verse }: any) => verse !== 'front')
  const isAtStart = !!firstVerse && getVerseKey(firstVerse) === firstCurrentVerse

  // the latest callbacks, so that a new function from the app doesn't render every verse again
  const callbacksRef = React.useRef(null)
  callbacksRef.current = { onVerseEdit, onVerseSelect }
  const onSelect = React.useCallback(verseRef => callWithVerse(callbacksRef.current.onVerseSelect, verseRef), [])
  const onEdit = React.useCallback(verseRef => callWithVerse(callbacksRef.current.onVerseEdit, verseRef), [])

  React.useEffect(() => {
    if (!isChapterShown) {
      return undefined
    }

    const timer = setTimeout(() => {
      currentVerseRef.current && scrollIntoCard(currentVerseRef.current, isAtStart)
    }, SCROLL_DELAY)
    return () => clearTimeout(timer)
  }, [firstCurrentVerse, verses])

  return (
    <>
      {arrangeVerses(verses, currentVerses).map(({ paneIndex, verseRef }) => (
        paneIndex >= 0 ? (
          // TRICKY - the key and elements must be the same with and without the chapter, or the pane would be mounted
          // again and lose its unsaved changes
          <div
            key={`pane-${paneIndex}`}
            ref={paneIndex === 0 ? currentVerseRef : null}
            aria-current={isChapterShown ? 'true' : undefined}
            style={isChapterShown ? CURRENT_VERSE_STYLE : undefined}
          >
            {panes[paneIndex]}
          </div>
        ) : (
          <OtherVerse
            key={getVerseKey(verseRef)}
            contentStyle={contentStyle}
            direction={direction}
            disableVerseSelect={disableVerseSelect}
            disableWordPopover={disableWordPopover}
            getLexiconData={getLexiconData}
            onEdit={onVerseEdit ? onEdit : undefined}
            onSelect={onVerseSelect ? onSelect : undefined}
            refStyle={refStyle}
            translate={translate}
            verseRef={verseRef}
          />
        )
      ))}
    </>
  )
}
