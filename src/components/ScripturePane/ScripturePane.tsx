import * as React from 'react'
import useDeepCompareEffect from 'use-deep-compare-effect'
import { VerseObjects, SelectionsContext } from 'scripture-resources-rcl'
import { UsfmFileConversionHelpers } from 'word-aligner-rcl'
import { CircularProgress } from 'translation-helps-rcl'
import { BookObjectsType, ScriptureReferenceType } from '../../types'
import {
  delay,
  emptyContent,
  getResourceMessage,
  LOADING_RESOURCE,
  verseObjectsHaveWords,
} from '../../utils'
import { useScriptureAlignmentEdit } from '../../hooks/useScriptureAlignmentEdit'
// a type-only import, so the Babel build drops it from dist (a plain import is
// kept, and bundlers such as esbuild reject importing a name that isn't exported)
import type { ScriptureALignmentEditProps } from '../../hooks/useScriptureAlignmentEdit'
import {
  Container,
  Content,
  EmptyContent,
} from './styled'
import { isEqual } from "@react-hookz/deep-equal";
import cloneDeep from 'lodash/cloneDeep';
import { useContext } from "react";

interface Props {
  /** optional styles to use for content **/
  contentStyle: any;
  // index number for this scripture pane
  currentIndex: number,
  // waiting to determine branch
  determiningBranch: boolean,
  /** language direction to use **/
  direction: string|undefined;
  /** if true then do not display lexicon popover on hover **/
  disableWordPopover: boolean|undefined;
  /** font size for messages */
  fontSize: number;
  /** function to get latest lexicon data */
  getLexiconData: Function;
  /** true if browsing NT */
  isNT: boolean;
  /** whether or not this current verse has been selected for alignment */
  isVerseSelectedForAlignment: boolean;
  /** function to be called when verse alignment has finished */
  onAlignmentFinish: Function;
  // original scripture bookObjects for current book
  originalScriptureBookObjects: BookObjectsType,
  /** current reference **/
  reference: ScriptureReferenceType;
  /** optional styles to use for reference **/
  refStyle: any;
  /** object that contains resource loading status or fetching errors */
  resourceStatus: object|undefined;
  /** resource that was loaded */
  resourceLink: string|undefined;
  /** true if currently saving updated text and alignments */
  saving: boolean;
  // initialization for useScriptureAlignmentEdit
  scriptureAlignmentEditConfig: ScriptureALignmentEditProps,
  /** server */
  server: string|undefined;
  /** callback to flag that we are editing */
  setEditVerse: Function;
  /** callback to flag unsaved status */
  setSavedChanges: Function;
  // callback for change in word alignment status
  setWordAlignerStatus: Function;
  /** optional function for localization */
  translate: Function;
  /** optional: if true then open the verse for editing, once its text is loaded */
  startEditing?: boolean;
  /** called when the verse was opened because of startEditing */
  onStartEditing?: Function;
  /** called when a text edit removed alignments that don't match the original verse */
  onAlignmentsRemoved?: Function;
  /** function to be called to update the verse's alignment problems */
  updateVersesAlignmentProblems?: Function;
  /** function to be called to update verse alignment status */
  updateVersesAlignmentStatus: Function;
}

const MessageStyle = {
  direction: 'ltr',
  whiteSpace: 'pre-wrap',
  lineHeight: 'normal',
  display: 'flex',
  justifyContent: 'center',
  alignItems: 'center',
  height: '100%',
  width: '100%',
  fontSize: '16px',
  fontFamily: 'Noto Sans',
  fontWeight: 'bold',
}

const TextAreaStyle = {
  height: '60%',
  width: '100%',
  minWidth: '220px',
  minHeight: '100px',
  fontSize: '16px',
}

function ScripturePane({
  currentIndex,
  contentStyle,
  determiningBranch,
  direction,
  disableWordPopover,
  fontSize,
  getLexiconData,
  isNT,
  isVerseSelectedForAlignment,
  onAlignmentFinish,
  onAlignmentsRemoved,
  onStartEditing,
  originalScriptureBookObjects,
  reference,
  refStyle,
  resourceStatus,
  resourceLink,
  saving,
  scriptureAlignmentEditConfig,
  setEditVerse,
  setSavedChanges,
  setWordAlignerStatus,
  server,
  startEditing,
  translate,
  updateVersesAlignmentProblems,
  updateVersesAlignmentStatus,
} : Props) {
  const [state, setState_] = React.useState({
    doingAlignment: false,
    lastVerseObject: null,
    newText: null,
    processingEdit: false,
  })
  const {
    doingAlignment,
    lastVerseObject,
    newText,
    processingEdit, // true when we are processing edit text after onBlur
  } = state

  function setState(newState) {
    setState_(prevState => ({ ...prevState, ...newState }))
  }

  const [initialVerseText, setInitialVerseText] = React.useState(null)
  const [loadedVerseKey, setLoadedVerseKey] = React.useState(null) // the verse that initialVerseText is for
  const pendingEdit = React.useRef(null) // the text edit being processed, if any

  let resourceMessage = ''
  const _selectionsContext = useContext(SelectionsContext);

  if (saving) {
    resourceMessage = 'Saving Changes...'
  } else if (determiningBranch) {
    resourceMessage = 'Pre-' + LOADING_RESOURCE
  } else {
    resourceMessage = getResourceMessage(resourceStatus, server, resourceLink, isNT)
  }

  const {
    chapter,
    bookId,
    verse,
  } = reference || {}
  const verseKey = `${bookId} ${chapter}:${verse}`
  direction = direction || 'ltr'

  refStyle = refStyle || {
    fontFamily: 'Noto Sans',
    fontSize: '90%',
  }

  contentStyle = contentStyle || {
    fontFamily: 'Noto Sans',
    fontSize: '100%',
  }

  const _scriptureAlignmentEditConfig = {
    ...scriptureAlignmentEditConfig,
    initialVerseText,
    originalScriptureBookObjects,
  }

  const _scriptureAlignmentEdit = useScriptureAlignmentEdit(_scriptureAlignmentEditConfig)
  const {
    actions: {
      clearChanges,
      handleAlignmentClick,
      reportTextEdit,
      setEditing,
      setVerseChanged,
    },
    state: {
      aligned,
      alignerData,
      alignmentProblems,
      currentVerseObjects,
      editing,
      enableEdit,
      initialVerseObjects,
      newVerseText,
    },
  } = _scriptureAlignmentEdit

  React.useEffect(() => { // monitor if we need to start alignment
    if (isVerseSelectedForAlignment && !alignerData && !doingAlignment) { // check if edit for this verse is selected and not already doing alignment
      if (!editing && !processingEdit) { // make sure not still editing or processing edit
        console.log(`ScripturePane - verse selected for alignment`, reference)
        handleAlignmentClick()
      } else {
        console.log(`ScripturePane - still editing verse, not ready for alignment`, {editing, processingEdit})
      }
    }
  }, [isVerseSelectedForAlignment, alignerData, doingAlignment, editing, processingEdit])

  React.useEffect(() => {
    updateVersesAlignmentStatus && updateVersesAlignmentStatus(reference, aligned)
  }, [aligned, chapter, verse, bookId])

  React.useEffect(() => {
    updateVersesAlignmentProblems && updateVersesAlignmentProblems(reference, alignmentProblems)
  }, [alignmentProblems, chapter, verse, bookId])

  React.useEffect(() => {
    if (alignerData && !doingAlignment) {
      setWordAlignerStatus && setWordAlignerStatus(_scriptureAlignmentEdit)
      setState({ doingAlignment: true })
    } else {
      if (!doingAlignment) {
        console.log(`ScripturePane - alignerData went false unexpected`, { reference, alignerData, doingAlignment })
      }

      setWordAlignerStatus && setWordAlignerStatus(_scriptureAlignmentEdit)
      setState({ doingAlignment: false })
      onAlignmentFinish && onAlignmentFinish()
    }
  }, [_scriptureAlignmentEdit?.state?.alignerData])

  // dynamically adjust font size
  const calculatedFontSize = React.useMemo(() => (
    parseFloat(TextAreaStyle.fontSize) * fontSize / 100 + 'px'
  ), [fontSize])

  const textAreaStyle = {
    ...contentStyle,
    ...TextAreaStyle,
    fontSize: calculatedFontSize,
  }

  useDeepCompareEffect(() => {
    const verseText = UsfmFileConversionHelpers.getUsfmForVerseContent({ verseObjects: initialVerseObjects })
    clearChanges()
    setInitialVerseText(verseText)
    setLoadedVerseKey(verseKey)
    setState({ newText: null })
  }, [{ reference, initialVerseObjects }])

  React.useEffect(() => { // if the verse changes (or the pane is removed), drop an edit that is still being processed
    setState({ processingEdit: false })
    return () => {
      pendingEdit.current = null
    }
  }, [verseKey])

  React.useEffect(() => { // open the verse for editing if asked to, once its text is there
    if (startEditing && enableEdit && !resourceMessage && !processingEdit && loadedVerseKey === verseKey) {
      setEditing(true)
      onStartEditing && onStartEditing()
    }
  }, [startEditing, enableEdit, resourceMessage, processingEdit, loadedVerseKey, verseKey])

  /**
   * when focus is changed from text editing, get final text and do processing of final text
   * @param {React.ChangeEvent<HTMLTextAreaElement>} event - DOM event info
   */
  function onBlur(event: React.ChangeEvent<HTMLTextAreaElement>) {
    const newVerseText = event?.target?.value // get new text
    const edit = {}
    pendingEdit.current = edit
    reportTextEdit(newVerseText)
    setState({ newText: newVerseText, processingEdit: true }) // show spinner while processing edit text
    delay(500).then(() => { // allow state to update before processing new text
      if (pendingEdit.current !== edit) { // the verse has changed, so this text isn't for it
        return
      }
      pendingEdit.current = null
      setEditing(false, newVerseText).then((removedAlignments) => { // process the latest edit text
        setState({processingEdit: false}) // now done, remove spinner
        removedAlignments.length && onAlignmentsRemoved && onAlignmentsRemoved(reference, removedAlignments)
      })
    })
  }

  React.useEffect(() => { // monitor for edit state changes and call back to scripture card with edit status
    const _editing = editing || processingEdit
    const verseRef = `${reference?.chapter}:${reference?.verse}`
    setEditVerse && setEditVerse(verseRef, _editing)
  }, [editing, processingEdit])

  const verseObjects = currentVerseObjects || initialVerseObjects || []
  const noWords = React.useMemo(() => !verseObjectsHaveWords(verseObjects), [currentVerseObjects, initialVerseObjects])

  React.useEffect(() => { // monitor for verse object changes and call back to scripture card
    let update = false;
    if(currentVerseObjects?.length) {
      const _currentVerseObjects = cloneDeep(currentVerseObjects)
      if (lastVerseObject?.length) {
        if (!isEqual(_currentVerseObjects, lastVerseObject)) {
          // @ts-ignore
          _selectionsContext?.actions?.handleChangedVerse?.(reference, _currentVerseObjects);
          update = true;
        }
      } else {
        update = true;
      }

      if (update) {
        setState({lastVerseObject: _currentVerseObjects});
      }
    }
  }, [currentVerseObjects])

  /**
   * determine what UI to show based on state
   * @param {boolean} editing - if true show edit mode
   * @param {boolean} enableEdit - if true then edit is enabled
   * @param {boolean} noWords - if true then there are no displayable words
   * @param {boolean} processingEdit - if true then edit is being processed
   */
  function verseContent(editing, enableEdit, noWords, processingEdit) {
    if (processingEdit) { // put up spinner while processing the edit
      return <CircularProgress size={40}/>
    }

    if (editing) {
      return <textarea
        defaultValue={newVerseText || initialVerseText}
        onBlur={onBlur}
        style={textAreaStyle}
        autoFocus
      />
    }

    const noVerseContent = noWords && emptyContent(verseObjects); //TRICKY - just because there are no words doesn't mean there is not visible content, so also check for that
    if (noVerseContent && enableEdit) { // show a clickable message in the case that there is no text to click on
      return <EmptyContent>
        Click to Edit
      </EmptyContent>
    }

    return <VerseObjects
      verseKey={`${reference.chapter}:${reference.verse}`}
      verseObjects={verseObjects}
      disableWordPopover={disableWordPopover}
      getLexiconData={getLexiconData}
      translate={translate}
    />
  }

  return (
    <Container style={{ direction, width: '100%', paddingBottom: '0.5em' }}>
      {resourceMessage ?
        // @ts-ignore
        <div style={MessageStyle}>
          <div style={{ fontSize: `${fontSize}%` }}> {resourceMessage} </div>
        </div>
        :
        <Content>
          <span style={refStyle}> {chapter}:{verse}&nbsp;</span>
          <span style={contentStyle} onClick={() => {
            setEditing && setEditing(true)
          }}
          >
            {verseContent(editing, enableEdit, noWords, processingEdit)}
          </span>
        </Content>
      }
    </Container>
  )
}

ScripturePane.defaultProps = { verseObjects: [] }

export default ScripturePane
