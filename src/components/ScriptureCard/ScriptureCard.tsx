import * as React from 'react'
import * as PropTypes from 'prop-types'
import { core, SelectionsContextProvider } from 'scripture-resources-rcl'
import usfmjs from 'usfm-js'
import { getPatch, useEdit } from 'gitea-react-toolkit'
import { IconButton, Tooltip } from '@mui/material'
import { MdOutlineShortText, MdOutlineSubject } from 'react-icons/md'
import { RxLink2, RxLinkBreak2 } from 'react-icons/rx'
import {
  Card,
  ErrorDialog,
  ERROR_STATE,
  MANIFEST_NOT_LOADED_ERROR,
  TOOLTIP_STYLE,
  UpdateBranchButton,
  ValidationProblemsPopup,
  useBranchMerger,
  useCardState,
  useContentUpdateProps,
  useMasterMergeProps,
  useUserBranch,
} from 'translation-helps-rcl'
// @ts-ignore
import { getQuoteMatchesInBookRef } from 'uw-quote-helpers'
import { AlignmentHelpers, UsfmFileConversionHelpers } from 'word-aligner-rcl'
import { isEqual } from '@react-hookz/deep-equal'
import { getVerses } from 'bible-reference-range'
import { ScripturePane, ScriptureSelector } from '..'
import { useScriptureSettings } from '../../hooks/useScriptureSettings'
import {
  cleanupVerseObjects,
  emptyContent,
  fetchBibleBook,
  fixOccurrence,
  getBookNameFromUsfmFileName,
  getResourceLink,
  getResourceMessage,
  getScriptureRepoUrl,
  getScriptureResourceSettings,
  getScriptureVersionSettings,
  isOriginalBible,
} from '../../utils/ScriptureSettings'
import { getVerseKey, getVersesForChapter } from '../../utils/chapterVerses'
import { delay } from '../../utils/delay'
import { areMapsTheSame } from '../../utils/maps'
import { ChapterView } from '../ChapterView'
import { Subtitle, Title } from '../ScripturePane/styled'
import {
  localize,
  NT_ORIG_LANG,
  ORIGINAL_SOURCE,
  OT_ORIG_LANG,
} from '../../utils'
import { VerseSelectorPopup } from '../VerseSelectorPopup'
import { ScriptureReferenceType, VerseObjectsType } from '../../types'

const KEY_FONT_SIZE_BASE = 'scripturePaneFontSize_'
const KEY_CHAPTER_VIEW_BASE = 'scripturePaneChapterView_'
const label = 'Version'
const style = { marginTop: '16px', width: '500px' }

/**
 * create a short comparison verse ref object without all the verseData
 * @param verseRef
 */
function compareObject(verseRef) {
  const {
    chapter,
    verse,
    verseData,
  } = verseRef || {}
  const verseObjects = verseData?.verseObjects?.length ? JSON.stringify(verseData.verseObjects) : ''
  return {
    chapter,
    verse,
    verseObjects,
  }
}

/**
 * compare two verse refs to see if they are substantially similar
 * @param versesForRef1
 * @param versesForRef2
 */
function areVersesSame(versesForRef1: any[], versesForRef2: any[]) {
  versesForRef1 = versesForRef1 || []
  versesForRef2 = versesForRef2 || []
  let areSame = false

  if (versesForRef1.length === versesForRef2.length) {
    areSame = true

    for (let i = 0, l= versesForRef1.length; i < l; i++) {
      const verse1 = compareObject(versesForRef1[i])
      const verse2 = compareObject(versesForRef2[i])
      areSame = isEqual(verse1, verse2)

      if (!areSame) {
        break
      }
    }
  }

  return areSame
}

/**
 * get the USFM for bookId from scriptureConfig.
 * @param {object} scriptureConfig
 * @param {string} bookId
 */
export const getCurrentBook = (scriptureConfig, bookId) => {
  const latestBible = scriptureConfig?.resourceState?.resource?.projectId
  const filename = scriptureConfig?.resourceState?.resource?.name // Like "57-TIT.usfm"
  let isBookValid = false
  const bookName = getBookNameFromUsfmFileName(filename)
  isBookValid = bookName?.toLowerCase()?.includes(bookId)
  if (!isBookValid) {
    console.warn(`Current bookId is ${bookId} and USFM file is ${filename}`)
  }
  if (latestBible?.toLowerCase() !== bookId) {
    console.warn(`Current bookId is ${bookId} but fetched projectId is ${latestBible}`)
    isBookValid = false
  }
  if (isBookValid) {
    const bibleUsfm = scriptureConfig?.bibleUsfm;
    if (bibleUsfm) {
      return bibleUsfm
    }
    console.error(`getCurrentBook() - Bible USFM missing`)
  }
  console.error(`getCurrentBook() - Expected ${bookId} but got file ${filename}`)
  return null
}

export default function ScriptureCard({
  appRef,
  authentication,
  bookIndex,
  cardNum,
  classes,
  disableWordPopover,
  getLanguage,
  getLexiconData,
  greekRepoUrl,
  hebrewRepoUrl,
  httpConfig,
  id,
  isDefaultBranch = false,
  isNT,
  loggedInUser,
  mergeCheck,
  onMinimize,
  onRemoveCard,
  onResourceError,
  originalScriptureBookObjects,
  readOnly = false,
  reference: reference_,
  resource: {
    owner,
    languageId,
    resourceId,
    originalLanguageOwner,
  },
  resourceLink,
  selectedQuote,
  server,
  setCardsLoadingMerge,
  setCardsLoadingUpdate,
  setCardsSaving,
  setSavedChanges,
  setWordAlignerStatus,
  onBookLoaded,
  onChapterViewChange,
  onVerseSelect,
  translate,
  title,
  useUserLocalStorage,
  updateMergeState,
}) {
  const saveInProgress = React.useRef(false); // Add ref to track save operation
  const bookId = reference_?.bookId || reference_?.projectId // older versions use projectId, so fall back to that
  const reference = {
    bookId,
    chapter: reference_?.chapter,
    verse: reference_?.verse,
  }
  const [state, setState_] = React.useState({
    checkForEditBranch: 0,
    contextLines: 4,
    currentReference: null,
    editBranchReady: false,
    editVerse: null,
    foundOriginalContent: false,
    haveUnsavedChanges: false,
    lastSelectedQuote: null,
    readyForFetch: false,
    removedAlignments: null,
    ref: appRef,
    saveClicked: false,
    saveContent: null,
    saveDiffPatch: false,
    saveFullBibleContent: null,
    selections: new Map(),
    selectionsRefs: '',
    showAlignmentPopup: false,
    showProblemsPopup: false,
    verseToConfirmForAlignment: null,
    verseToEdit: null,
    startSave: false,
    urlError: null,
    usingUserBranch: false,
    unsavedChangesList: {},
    versesAlignmentProblems: {},
    versesAlignmentStatus: null,
    versesForRef: null,
    verseObjectsMap: new Map(),
    verseSelectedForAlignment: null,
  })
  const {
    checkForEditBranch,
    contextLines,
    currentReference,
    editBranchReady,
    editVerse, // keep track of verse being editted
    foundOriginalContent,
    haveUnsavedChanges,
    lastSelectedQuote,
    readyForFetch,
    removedAlignments,
    ref,
    saveClicked,
    saveContent,
    saveDiffPatch,
    saveFullBibleContent,
    selections,
    selectionsRefs,
    showAlignmentPopup,
    showProblemsPopup,
    startSave,
    urlError,
    usingUserBranch,
    unsavedChangesList,
    verseObjectsMap,
    verseSelectedForAlignment,
    verseToConfirmForAlignment,
    verseToEdit, // { chapter, verse } to open for editing when the app goes to it
    versesAlignmentProblems,
    versesAlignmentStatus,
    versesForRef,
  } = state

  const [fontSize, setFontSize] = useUserLocalStorage(KEY_FONT_SIZE_BASE + cardNum, 100)
  const [isChapterView, setIsChapterView] = useUserLocalStorage(KEY_CHAPTER_VIEW_BASE + cardNum, false)
  const isNT_ = isNT(bookId)

  function setState(newState) {
    setState_(prevState => ({ ...prevState, ...newState }))
  }

  httpConfig = {
    ...httpConfig,
    cache: { maxAge: 0 },
    noCache: true,
  } // disable http caching

  const {
    isNewTestament,
    scriptureConfig,
    setScripture,
    scriptureSettings,
    scriptureVersionHist,
  } = useScriptureSettings({
    appRef: ref,
    cardNum,
    disableWordPopover,
    greekRepoUrl,
    hebrewRepoUrl,
    httpConfig,
    isNT,
    languageId,
    originalLanguageOwner,
    owner,
    readOnly,
    readyForFetch,
    reference: currentReference || reference,
    resourceId,
    resourceLink,
    setUrlError: (error) => setState({ urlError: error }),
    server,
    title,
    useUserLocalStorage,
    wholeBook: true,
  })

  const fetchedResource = scriptureConfig?.resourceState
  // @ts-ignore
  const repo = `${scriptureConfig?.resource?.languageId}_${scriptureConfig?.resource?.projectId}`
  const usingOriginalBible = isOriginalBible(scriptureConfig['resource']?.projectId)


  // @ts-ignore
  const cardResourceId = scriptureConfig?.resource?.projectId || resourceId
  // @ts-ignore
  let ref_ = scriptureConfig?.resource?.ref || appRef
  const isEditable = !readOnly && !usingOriginalBible // original language bibles are always read-only
  const canUseEditBranch = !!(!readOnly && loggedInUser && authentication && (resourceId !== ORIGINAL_SOURCE) && // TRICKY if not original language and we have login data, then we can use the edit branch
    ((ref_ === 'master') || (ref_.includes(loggedInUser)))) // also make sure not a version tag

  const {
    state: {
      branchDetermined,
      userEditBranchName,
      usingUserBranch: _usingUserBranch,
      workingResourceBranch,
    },
    actions: {
      startEdit: startEditBranch,
      finishEdit,
    },
  } = useUserBranch({
    appRef,
    authentication: canUseEditBranch ? authentication : null,
    bookId,
    cardId: id,
    cardResourceId,
    checkForEditBranch,
    languageId,
    loggedInUser: canUseEditBranch ? loggedInUser : null,
    owner,
    onResourceError,
    server,
    useUserLocalStorage,
  })

  const _useBranchMerger = useBranchMerger({
    server,
    owner,
    repo,
    userBranch: userEditBranchName,
    tokenid: authentication?.token?.sha1,
    userId: authentication?.user?.login
  })
  const {
    state: {
      mergeStatus: mergeToMaster,
      updateStatus: mergeFromMaster,
    },
    actions: {
      checkMergeStatus,
    }
  } = _useBranchMerger

  React.useEffect(() => {
    if (!readOnly && mergeCheck > 0 && checkMergeStatus) {
      // Wrap in try/catch — dcs-branch-merger can throw on 404/409 from /pulls endpoints
      // when no PR exists for a resource's user branch. This is normal and should not crash the app.
      try {
        const result = checkMergeStatus()
        if (result && typeof result.catch === 'function') {
          result.catch(err => console.warn(`ResourceCard(${cardResourceId}) merge check failed:`, err?.message || err))
        }
      } catch (err) {
        console.warn(`ResourceCard(${cardResourceId}) merge check threw:`, err?.message || err)
      }
    }
  }, [mergeCheck])

  const updateButtonProps = useContentUpdateProps({
    isSaving: startSave,
    useBranchMerger: _useBranchMerger,
    onUpdate: () => {
      delay(500).then(() => scriptureConfig?.reloadResource())
    },
  })

  const {
    callUpdateUserBranch,
    isErrorDialogOpen,
    onCloseErrorDialog,
    isLoading: isUpdateLoading,
    dialogMessage,
    dialogTitle,
    dialogLink,
    dialogLinkTooltip,
  } = updateButtonProps

  const onMerge = () => {
    finishEdit()
    console.log(`onMerge() switching back to master after merge appRef:`, appRef)
    setState({
      readyForFetch: false,
      ref: appRef,
    })
    delay(500).then(() => {
      setState({
        checkForEditBranch: checkForEditBranch + 1, // trigger recheck of user branch which will switch the branch back to master
        readyForFetch: false,
      })
    })
  }

  const { isLoading: isMergeLoading, callMergeUserBranch } = useMasterMergeProps({
    isSaving: startSave,
    useBranchMerger: _useBranchMerger,
    onMerge,
  })

  // Since original text (Greek/Hebrew) and read-only cards should not be edited, do not include
  // them in merge state since user will not merge/push changes.
  React.useEffect(() => {
    if (cardResourceId && isEditable) {
      updateMergeState && updateMergeState(
        cardResourceId,
        scriptureConfig.title || scriptureSettings.title,
        mergeFromMaster,
        mergeToMaster,
        callUpdateUserBranch,
        callMergeUserBranch,
      )
    }
  },[cardResourceId, scriptureConfig.title, mergeFromMaster, mergeToMaster])

  React.useEffect(() => {
    if (readOnly) {
      return // the loading state is by resource, and another card could have the same one
    }

    if (isUpdateLoading) {
      setCardsLoadingUpdate?.(prevCardsLoading => [...prevCardsLoading, cardResourceId])
    } else {
      setCardsLoadingUpdate?.(prevCardsLoading => prevCardsLoading.filter(cardId => cardId !== cardResourceId))
    }
  }, [isUpdateLoading])

  React.useEffect(() => {
    if (readOnly) {
      return
    }

    if (isMergeLoading) {
      setCardsLoadingMerge?.(prevCardsLoading => [...prevCardsLoading, cardResourceId])
    } else {
      setCardsLoadingMerge?.(prevCardsLoading => prevCardsLoading.filter(cardId => cardId !== cardResourceId))
    }
  }, [isMergeLoading])

  const workingRef = canUseEditBranch ? workingResourceBranch : appRef

  // tell the app about the book this card has loaded (from its working branch, which is the user's
  // edit branch when there is one), and again whenever it changes: reloaded, another branch, or
  // verses edited in the card
  const loadedBookObjects = scriptureConfig?.bookObjects
  const loadedBookId = scriptureConfig?.fetchedBook
  React.useEffect(() => {
    if (onBookLoaded) {
      // @ts-ignore
      const resource = scriptureConfig?.resource
      onBookLoaded({
        cardNum,
        resourceId: cardResourceId,
        owner: resource?.owner,
        languageId: resource?.languageId,
        ref: workingRef,
        bookId: loadedBookId || '',
        bookObjects: loadedBookObjects || null,
      })
    }
  }, [loadedBookObjects, loadedBookId, workingRef, cardResourceId]) // eslint-disable-line react-hooks/exhaustive-deps

  let scriptureTitle

  if (!canUseEditBranch && !readyForFetch) { // if bible not eligible for user branch, make sure it's ready
    setState({ readyForFetch: true })
  }

  React.useEffect(() => {
    console.log(`ScriptureCard book changed`, { bookId, owner, languageId, resourceId })

    if (canUseEditBranch) { // if bible eligible for user branch, refresh it
      setState({ readyForFetch: false, checkForEditBranch: checkForEditBranch + 1 })
    }
  }, [bookId, owner, languageId, resourceId])

  React.useEffect(() => {
    if (!isEqual(reference, currentReference)) {
      // console.log(`ScriptureCard reference changed`, reference)
      setState({ currentReference: reference, editVerse: null })
    }
  }, [reference])

  React.useEffect(() => { // waiting for branch fetch to complete
    if (!readyForFetch && branchDetermined ) {
      console.log(`ScriptureCard branchDetermined is ${branchDetermined} and workingRef is ${workingRef}`)
      setState({ readyForFetch: true, ref: workingRef })
    }
  }, [branchDetermined])

  React.useEffect(() => { // select correct working ref - could be master, user branch, or release
    if (_usingUserBranch !== usingUserBranch) {
      setState({ usingUserBranch: _usingUserBranch })
    }
  }, [_usingUserBranch, usingUserBranch])

  React.useEffect(() => { // update display status if error
    const error = scriptureConfig?.resourceStatus?.[ERROR_STATE]

    if (error) { // if error was found do callback
      const resourceStatus = scriptureConfig?.resourceStatus
      // @ts-ignore
      const resourceLink = getResourceLink(scriptureConfig?.resource)
      const message = getResourceMessage(resourceStatus, server, resourceLink, isNT_)
      const isAccessError = resourceStatus[MANIFEST_NOT_LOADED_ERROR]
      onResourceError && onResourceError(message, isAccessError, resourceStatus)
    }
  }, [scriptureConfig?.resourceStatus?.[ERROR_STATE]])

  if (scriptureConfig.title && scriptureConfig.version) {
    scriptureTitle = `${scriptureConfig.title} v${scriptureConfig.version}`
    scriptureVersionHist.updateTitle(scriptureConfig.resourceLink, scriptureTitle)
  } else {
    scriptureTitle = `Title missing from project manifest`
  }

  /** Dynamically creates the scripture selection dropdown to be inserted into card settings */
  function getScriptureSelector() {
    const scriptureSelectionConfig = getScriptureVersionSettings({
      label,
      resourceLink: scriptureConfig.resourceLink,
      setScripture,
      scriptureVersionHist,
    })

    return <ScriptureSelector {...scriptureSelectionConfig} style={style} errorMessage={urlError} />
  }

  /**
   * set edit state for specific verse
   * @param {string} verseRef - reference of verse being edited or finished edit
   * @param {boolean} editing - true when editing
   */
  function setEditVerse(verseRef, editing) {
    if (editing && (verseRef !== editVerse)) { // check if we need to set flag that we are editing this verse
      setState({ editVerse: verseRef })
    } else if (!editing && (verseRef === editVerse)) { // clear edit flag if it is for current edit verse
      setState({ editVerse: null })
    }
  }

  /**
   * ask the app to go to another verse of the chapter view
   * @param {object} selected - { chapter, verse }
   * @param {boolean} edit - if true then open the verse for editing when the app goes to it
   */
  async function selectVerse(selected, edit) {
    setState({ verseToEdit: edit ? selected : null })
    const isGoing = await onVerseSelect(selected)

    if (isGoing === false) { // the user stayed at the current verse
      setState({ verseToEdit: null })
    }
  }

  const disableChangeButtons = !!editVerse // we don't want to allow clicking on change buttons while editing

  function onMenuClose() {
    // console.log(`onMenuClose()`)
    setState({ urlError: null })
  }

  // @ts-ignore
  const languageId_ = scriptureConfig?.resource?.languageId
  const language = getLanguage({ languageId: languageId_ })
  const direction = (language?.direction) || 'ltr'
  const _reference = currentReference || reference

  const isHebrew = (languageId_ === 'hbo')
  const fontFactor = isHebrew ? 1.4 : 1 // we automatically scale up font size for Hebrew
  const scaledFontSize = fontSize * fontFactor

  const items = null
  const {
    state: {
      headers, filters, itemIndex, markdownView,
    },
    actions: {
      setFilters, setItemIndex, setMarkdownView,
    },
  } = useCardState({ items })

  const refStyle = React.useMemo(() => ({
    fontFamily: 'Noto Sans',
    fontSize: `${Math.round(scaledFontSize * 0.9)}%`,
  }), [scaledFontSize])

  const contentStyle = React.useMemo(() => ({
    fontFamily: 'Noto Sans',
    fontSize: `${scaledFontSize}%`,
    ...(isHebrew ? {lineHeight: '2.0em'} : {})
  }), [scaledFontSize])

  let disableWordPopover_ = disableWordPopover

  if (disableWordPopover === undefined) { // if not specified, then determine if original language resource
    disableWordPopover_ = !usingOriginalBible
  }

  const enableEdit = isEditable
  const enableAlignment = isEditable && foundOriginalContent
  const originalRepoUrl = isNewTestament ? greekRepoUrl : hebrewRepoUrl
  const repoUrl = getScriptureRepoUrl(
    getScriptureResourceSettings(bookId, scriptureSettings, isNewTestament, originalRepoUrl, languageId, owner),
    server,
  )
  const scriptureLabel = (
    <Tooltip
      title={repoUrl ? <span>{repoUrl}</span> : ''}
      placement='top'
      componentsProps={{ tooltip: { sx: TOOLTIP_STYLE } }}
    >
      <div>
        <Title>{scriptureTitle}</Title>
        {readOnly && (
          <Subtitle id={`read_only_label_${cardNum}`}>
            {localize(translate, isDefaultBranch ? 'card.read_only_default' : 'card.read_only_ref', { branch: appRef })}
          </Subtitle>
        )}
      </div>
    </Tooltip>
  )
  const scriptureAlignmentEditConfig = {
    authentication: canUseEditBranch ? authentication : null,
    bookIndex,
    currentVerseRef: _reference,
    enableEdit,
    enableAlignment,
    httpConfig,
    // @ts-ignore
    isNewTestament,
    loggedInUser: canUseEditBranch ? loggedInUser : null,
    originalLanguageOwner,
    // @ts-ignore
    originalRepoUrl,
    scriptureConfig,
    scriptureSettings,
    startEditBranch,
    setSavedChanges: _setSavedChanges,
    sourceLanguage: isNT_ ? NT_ORIG_LANG : OT_ORIG_LANG,
    targetLanguage: language,
    title: scriptureTitle,
    workingResourceBranch: ref,
  }

  /**
   * this gets called whenever a scripture pane has a change in save state
   * @param {number} currentIndex
   * @param {boolean} saved
   * @param {function} getChanges - will be called whenever user clicks save button
   * @param {function} clearChanges - will be called whenever save has completed
   * @param {object} state - current state of word alignment/edit
   */
  function _setSavedChanges(currentIndex, saved, { getChanges = null, clearChanges = null, state = null }) {
    const _unsavedChangesList = { ...unsavedChangesList }

    if (saved) {
      if (_unsavedChangesList.hasOwnProperty(currentIndex)) {
        delete _unsavedChangesList[currentIndex]
      }
    } else {
      _unsavedChangesList[currentIndex] = { getChanges, clearChanges, state } // update with latest
    }

    const _haveUnsavedChanges = !!Object.keys(_unsavedChangesList).length

    if (haveUnsavedChanges != _haveUnsavedChanges) {
      setSavedChanges && setSavedChanges(resourceId, !_haveUnsavedChanges)
      setState({ haveUnsavedChanges: _haveUnsavedChanges })
    }

    if (!isEqual(_unsavedChangesList, unsavedChangesList)) {
      setState({ unsavedChangesList: _unsavedChangesList })
    }
  }

  /**
   * search chapter or verse chunk to line that starts with findItem
   * @param {number|string} findItem
   * @param {string[]} chunks
   */
  function findRefInArray(findItem, chunks) {
    const ref_ = findItem + ''
    const refLen = ref_.length
    const index = chunks.findIndex((chunk, idx) => {
      if (idx > 0) {
        if (chunk.substring(0, refLen) === ref_) {
          const nextChar = chunk[refLen]

          if ((nextChar > '9') || (nextChar < '0')) {
            return true
          }
        }
      }
      return false
    })
    return index
  }

  function getBookName() {
    // @ts-ignore
    const bookCaps = scriptureConfig?.reference?.bookId ? scriptureConfig.reference.bookId.toUpperCase() : ''
    return `${bookIndex}-${bookCaps}.usfm`
  }

  const filepath = getBookName()
  const sha = fetchedResource?.sha

  // keep track of verse edit state
  const {
    error: saveError,
    isError: isSaveError,
    onSaveEdit,
    onSaveEditPatch,
  } = useEdit({
    sha,
    owner,
    content: saveContent,
    config: {
      cache: { maxAge: 0 },
      ...authentication?.config,
      dontCreateBranch: true,
      token: authentication?.token,
      // @ts-ignore
      timeout: httpConfig?.serverTimeOut || httpConfig?.timeout || 10000,
      server,
    },
    author: loggedInUser,
    email: authentication?.user?.email,
    token: authentication?.token,
    branch: workingResourceBranch,
    filepath,
    repo,
  })

  React.useEffect(() => { // when we get a save saveError
    if (saveError && isSaveError && !startSave) { // if error then show after save completes, since we may retry
      console.log(`save error`, saveError)
      onResourceError && onResourceError(null, false, null, `Error saving ${languageId}_${cardResourceId} ${saveError}`, true)
      saveInProgress.current = false; // Reset the flag on error
    }
  }, [saveError, isSaveError, startSave])

  React.useEffect(() => { // when startSave goes true, save edits to user branch and then clear startSave
    function _saveSuccesful() {
      console.log(`saveChangesToCloud() - save scripture edits success`)
      setCardsSaving(prevCardsSaving => prevCardsSaving.filter(cardId => cardId !== cardResourceId))
      setState({
        startSave: false,
      })

      const unsavedCardIndices = Object.keys(unsavedChangesList)

      if (unsavedCardIndices?.length) {
        for (const cardIndex of unsavedCardIndices) {
          const {clearChanges} = unsavedChangesList[cardIndex]
          clearChanges && clearChanges()
        }
      }

      console.info('saveChangesToCloud() - Reloading resource')
      setState({
        startSave: false,
        readyForFetch: true,
        saveFullBibleContent: null,
        saveContent: null,
        ref: userEditBranchName,
      })
      delay(100).then(() => {
        setCardsSaving(prevCardsSaving => prevCardsSaving.filter(cardId => cardId !== cardResourceId))
        scriptureConfig?.reloadResource(sha, userEditBranchName)
      })
      saveInProgress.current = false; // Reset the flag on success
      return true
    }

    function logChanged(comment, initial, final, diff, sha) {
      console.error(`${comment} - sha:`, sha)
      console.error(`initial`, initial)
      console.error(`final`, final)
      console.error(`diff`, diff)
    }

    const _saveEdit = async () => { // begin uploading new USFM
      if (saveInProgress.current) {
        console.log('saveChangesToCloud() - Save already in progress, skipping duplicate call');
        return;
      }

      saveInProgress.current = true;
      console.info(`saveChangesToCloud() - Using sha: ${sha}`)
      let uploadFunction = onSaveEdit
      if (saveDiffPatch) {
        uploadFunction = onSaveEditPatch // if we are sending up a diffpatch, we will use this method
      }

      let success = await uploadFunction(userEditBranchName).then(r => r).catch(() => false)// push change to server
      let error = success ? null : 'saving changed scripture failed'

      if (!success) { // if save failed, attempt a retry
        // logChanged('saveChangesToCloud() - saving changed scripture failed, sent', saveFullBibleContent?.initial, saveFullBibleContent?.new, saveContent, sha)
        console.error(`saveChangesToCloud() - saving changed scripture failed, retrying - context lines are ${contextLines}, diff:\n`, saveContent)
        await delay(500) // since we had an error, wait for data to update on server before getting the latest
        // @ts-ignore
        // fetch the latest book content, so we can tell if latest changes were saved and have the latest file sha
        const results = await fetchBibleBook(server, httpConfig, scriptureConfig?.resource, scriptureConfig?.reference)
        error = results?.error
        let _saveContent = saveContent
        let fileSha = null
        const savedBibleUsfm = results?.bibleUsfm
        const editedBibleUsfm = saveFullBibleContent?.new
        let upToDate = savedBibleUsfm === editedBibleUsfm // check if new bible content differs from latest on repo

        if (!error) {
          if (upToDate) { // if the data we are trying to save matches what is now on the server there is nothing to do
            console.log('saveChangesToCloud() - data was correctly uploaded, so nothing more to do')
            success = true
          } else {
            let newContextLines = contextLines + 1
            if (saveDiffPatch) {
              await delay(100) // allow UI to update before running computationally expensive function
              // regenerate the patch against the latest content and add more lines of context
              // TRICKY - we have noticed that DCS will fail the patch sometimes, but if we increase the context line count it will succeed, so we are increasing the context line count
              console.log(`saveChangesToCloud() - context lines are now ${newContextLines}`)
              const diffPatch = getPatch(saveFullBibleContent?.filename, savedBibleUsfm, editedBibleUsfm, false, newContextLines)
              _saveContent = diffPatch
              fileSha = results?.sha
            }

            success = await uploadFunction(userEditBranchName, _saveContent, fileSha) // push change to server
            if (!success) {
              logChanged('saveChangesToCloud() - saving changed scripture failed on second attempt, sent', savedBibleUsfm, editedBibleUsfm, _saveContent, fileSha)
              error = 'saving changed scripture failed on second attempt'
              newContextLines++ // if failed increase the count for next attempt
            } else {
              console.log('saveChangesToCloud() - save successful on second with diff', _saveContent)
            }
            if (newContextLines > 10) {
              newContextLines = 4
            }
            setState({contextLines: newContextLines})
          }
        }
      }

      if (!error && success) { // if no error message and save was a success
        return _saveSuccesful() // nothing to do
      }

      console.error(`saveChangesToCloud() - ${error || 'unknown save error'}`)
      setCardsSaving(prevCardsSaving => prevCardsSaving.filter(cardId => cardId !== cardResourceId))
      setState({startSave: false})
      saveInProgress.current = false; // Reset the flag on failure
      return false
    }

    if (startSave) {
      if (!editBranchReady) {
        // console.log(`saveChangesToCloud - edit branch not yet created`)
      } else if (!sha) {
        // console.log(`saveChangesToCloud - save sha not yet ready`)
      } else {
        // console.log(`saveChangesToCloud - calling _saveEdit()`)
        setCardsSaving(prevCardsSaving => [...prevCardsSaving, cardResourceId])
        _saveEdit()
      }
    }

  }, [startSave, editBranchReady, sha])

  /**
   * convert updatedVerseObjects to USFM and merge into the bibleUsfm
   * @param {string} bibleUsfm - USFM of bible
   * @param {ScriptureReferenceType} ref - reference of verse to merge in
   * @param {VerseObjectsType} updatedVerseObjects - new verse in verseObject format
   * @param {number} cardNum
   */
  function mergeVerseObjectsIntoBibleUsfm(bibleUsfm: string, ref: ScriptureReferenceType, updatedVerseObjects: VerseObjectsType, cardNum: number) {
    let newUsfm
    const chapterChunks = bibleUsfm?.split('\\c ')
    const chapterIndex = findRefInArray(ref?.chapter, chapterChunks)

    if (chapterIndex >= 0) {
      const currentChapter = chapterChunks[chapterIndex]
      let verseChunks = currentChapter.split('\\v ')
      const verseIndex = findRefInArray(ref?.verse, verseChunks)
      const frontMatter = ref?.verse === 'front'

      if (frontMatter || verseIndex >= 0) {
        const newVerseUsfm = UsfmFileConversionHelpers.convertVerseDataToUSFM(updatedVerseObjects)
        console.log(`saveChangesToCloud() - new USFM for card ${cardNum}, verse ${ref?.verse}:} - ${newVerseUsfm.substring(0, 100)}`)
        if (frontMatter) { // front matter goes before first verse
          const oldVerse = verseChunks[0]
          const prefixLen = oldVerse.indexOf('\n') // characters before the front matter text
          verseChunks[0] = oldVerse.substring(0, prefixLen + 1) + newVerseUsfm
        } else {
          const oldVerse = verseChunks[verseIndex]
          const verseNumLen = (ref?.verse + '').length // characters before the verse text
          verseChunks[verseIndex] = oldVerse.substring(0, verseNumLen + 1) + newVerseUsfm
        }
        const newChapter = verseChunks.join('\\v ')
        chapterChunks[chapterIndex] = newChapter
        newUsfm = chapterChunks.join('\\c ')
      }
    }
    return newUsfm
  }

  React.useEffect(() => { // for each unsaved change, call into scripturePane to get latest changes for verse to save
    async function getReadyForSave() {
      if (saveClicked) {
        let createEditBranch = !_usingUserBranch

        if (!createEditBranch) { // if already using the user branch
          if (workingResourceBranch !== userEditBranchName) {
            console.warn(`saveChangesToCloud - state conflict - should be in user branch ${userEditBranchName}, but actually using ${workingResourceBranch}`)
            createEditBranch = true
          } else {
            console.log(`saveChangesToCloud - already using edit branch: ${workingResourceBranch}`)
            setState({ editBranchReady: true })
          }
        }

        if (createEditBranch) { // if not yet using the user branch, create it
          console.log(`saveChangesToCloud - creating edit branch`)
          setState({
            editBranchReady: false,
            readyForFetch: false,
            sha: null,
          }) // we will need a new sha for book/branch

          const branch = await startEditBranch()

          if (branch) {
            console.log(`saveChangesToCloud - edit branch created`)
            setState({
              editBranchReady: true,
              readyForFetch: true,
              ref: branch,
            })
          } else {
            console.error('saveChangesToCloud() - error creating edit branch')
            onResourceError && onResourceError(null, false, null, `Error creating edit branch ${languageId_}_${resourceId}`, true)
            setState({ saveClicked: false })
            return
          }
        }

        console.log(`saveChangesToCloud - getting verse changes`)
        const unsavedCardIndices = Object.keys(unsavedChangesList)

        if (unsavedCardIndices?.length) {
          let bibleUsfmInitial = getCurrentBook(scriptureConfig, bookId) // get original USFM
          let bibleUsfmNew = bibleUsfmInitial // make a copy to edit
          let mergeFail = false

          if (bibleUsfmInitial) {
            let cardNum = 0

            for (const cardIndex of unsavedCardIndices) {
              cardNum = parseInt(cardIndex)
              const { getChanges, state } = unsavedChangesList[cardNum]

              if (getChanges) {
                let newUsfm
                const {
                  ref,
                  updatedVerseObjects,
                } = getChanges(state)

                if (updatedVerseObjects && bibleUsfmNew) { // just replace verse
                  newUsfm = mergeVerseObjectsIntoBibleUsfm(bibleUsfmNew, ref, updatedVerseObjects, cardNum)
                }

                if (newUsfm) {
                  bibleUsfmNew = newUsfm
                } else {
                  mergeFail = true
                  break
                }
              }
            }
          }

          let saveDiffPatch = false // if true then we will send up a diffpatch instead of the whole book
          let _saveFullBibleContent = null
          let _saveContent = bibleUsfmNew

          if (mergeFail) { // if we failed to merge, fallback to brute force verse objects to USFM
            console.log(`saveChangesToCloud(${cardNum}) - verse not found, falling back to inserting verse object`)
            let newBookJson

            for (const cardIndex of unsavedCardIndices) {
              const cardNum = parseInt(cardIndex)
              const { getChanges, state } = unsavedChangesList[cardNum]

              if (getChanges) {
                let newUsfm
                const {
                  newVerseText,
                  ref,
                  updatedVerseObjects,
                } = getChanges(state)

                if (updatedVerseObjects && !newUsfm) {
                  let targetVerseObjects_ = null

                  if (ref) {
                    if (newVerseText) {
                      const { targetVerseObjects } = AlignmentHelpers.updateAlignmentsToTargetVerse(updatedVerseObjects, newVerseText)
                      targetVerseObjects_ = targetVerseObjects
                    } else {
                      targetVerseObjects_ = updatedVerseObjects
                    }
                    newBookJson = targetVerseObjects_ && scriptureConfig?.updateVerse(ref.chapter, ref.verse, {verseObjects: targetVerseObjects_})
                  }
                }
              }
            }

            _saveContent = usfmjs.toUSFM(newBookJson, { forcedNewLines: true })
          } else { // if only changed a few verses, we will just make a diffpatch instead of sending the whole book
            const filename = scriptureConfig?.resourceState?.resource?.name // Like "57-TIT.usfm"
            if (filename && bibleUsfmNew && bibleUsfmInitial) { // make sure we have everything needed to make a patch
              if (bibleUsfmInitial === bibleUsfmNew) { // if no data change, then skip save because DCS crashes on an empty patch
                console.warn(`saveChangesToCloud() - there is nothing to save, skipping`)
                setState({ saveClicked: false })
                return
              }
              const diffPatch = getPatch(filename, bibleUsfmInitial, bibleUsfmNew, false, contextLines)
              saveDiffPatch = true
              _saveContent = diffPatch // replace whole book content with just patch data (much faster uploads)
              _saveFullBibleContent = {  // keep track of patch data in case we need to retry save
                filename,
                initial: bibleUsfmInitial,
                new: bibleUsfmNew,
              }
            }
          }

          if (bibleUsfmNew) {
            console.log(`saveChangesToCloud() - saving new USFM: ${bibleUsfmNew.substring(0, 100)}...`)
            setCardsSaving(prevCardsSaving => [...prevCardsSaving, cardResourceId])
            setState({
              saveContent: _saveContent,
              saveClicked: false,
              saveDiffPatch,
              saveFullBibleContent: _saveFullBibleContent,
              startSave: true,
            })
          } else {
            console.error(`saveChangesToCloud() - Error retrieving the correct book data: incorrect book ${languageId_}_${resourceId}`)
            onResourceError && onResourceError(null, false, null, `Error retrieving the correct book data ${languageId_}_${resourceId}`, true)
            setState({ saveClicked: false })
          }
        }
      }
    }

    getReadyForSave()
  }, [saveClicked])

  // @ts-ignore
  const { chapter } = _reference || {}

  React.useEffect(() => {
    const _versesForRef = scriptureConfig?.versesForRef
    let newSelections = new Map()
    let updateSelections = false
    const _map = newSelections
    const originalBookId = originalScriptureBookObjects?.bookId
    const bookVerseObject = originalScriptureBookObjects?.chapters
    let newSelectedQuote = null

    // if we have everything we need to calculate selections
    if (_versesForRef?.length &&
      bookVerseObject &&
      (bookId === originalBookId) &&
      bookVerseObject[chapter] && // we need to have data for chapter
      selectedQuote?.quote
    ) {
      // if quote is different than last
      if (!isEqual(lastSelectedQuote, selectedQuote) ||
        !isEqual(versesForRef, _versesForRef)) {
        const originalVerses = {}
        const substitute = {} // keep track of verse substitutions
        let startVerse = _versesForRef[0].verse

        if (typeof startVerse === 'string') {
          startVerse = parseInt(startVerse)
        }

        let lastVerse = startVerse

        for (let i = 0, l = _versesForRef.length; i < l; i++) {
          const verseRef = _versesForRef[i]
          const {
            chapter,
            verse,
          } = verseRef
          // TRICKY - we remap verses in reference range to a linear series of verses so verse spans don't choke getQuoteMatchesInBookRef
          let _verse = startVerse + i
          lastVerse = _verse
          substitute[`${chapter}:${_verse}`] = `${chapter}:${verse}`

          if (!originalVerses[chapter]) {
            originalVerses[chapter] = {}
          }

          let verseObjects = []

          if ((typeof verse === 'string') && (verse.includes('-'))) {
            const verses = getVerses(bookVerseObject, `${chapter}:${verse}`)

            for (const verseItem of verses) {
              const vo = verseItem.verseData?.verseObjects || []
              verseObjects = verseObjects.concat(vo)
            }
          } else {
            verseObjects = bookVerseObject[chapter]?.[verse]?.verseObjects
          }

          if (verseObjects) {
            verseObjects = cleanupVerseObjects(verseObjects)
            originalVerses[chapter][_verse] = { verseObjects }
            _map.set(`${chapter}:${verse}`, verseObjects)
          }
        }

        // create new reference range for new linear verse range
        const [chapter] = selectedQuote?.reference?.split(':')
        let subRef = `${chapter}:${startVerse}`

        if (lastVerse != startVerse) {
          subRef += `-${lastVerse}`
        }

        const quoteMatches = getQuoteMatchesInBookRef({
          bookObject: originalVerses,
          ref: subRef,
          quote: selectedQuote?.quote,
          occurrence: selectedQuote?.occurrence,
        })

        const selections = new Map()

        if (quoteMatches?.size) {
          quoteMatches.forEach((words, key) => {
            const _key = substitute[key]

            selections.set(_key, words.map(word => (
              { ...word, text: core.normalizeString(word.text) }
            )))
          })
        }
        newSelections = selections
        newSelectedQuote = selectedQuote
        updateSelections = true
      }
    }

    const newState: any = {}

    // update states that have changed
    if (!areMapsTheSame(verseObjectsMap, _map)) {
      newState.verseObjectsMap = _map
      // @ts-ignore
      newState.selectionsRefs = _map ? [..._map.keys()].join(';') : '' // combine all the verse references into a single verse reference for the selections
    }

    const booksNotSame = reference?.bookId !== currentReference?.bookId

    if (booksNotSame || !areVersesSame(versesForRef, _versesForRef)) {
      newState.versesForRef = _versesForRef
      newState.lastSelectedQuote = newSelectedQuote
      newState.selections = newSelections
    }

    if (newSelectedQuote) {
      newState.lastSelectedQuote = newSelectedQuote
    }

    if (updateSelections) {
      if (!areMapsTheSame(selections || (new Map()), newSelections)) {
        newState.selections = newSelections
      }
    }

    if (Object.keys(newState).length) {
      setState(newState)
    }
  }, [
    owner,
    resourceId,
    bookId,
    languageId_,
    scriptureConfig?.versesForRef,
    originalScriptureBookObjects,
    selectedQuote,
  ])


  // Check if original language content is available for the current verses.
  // This sets foundOriginalContent state, which in turn is used to determine if
  // alignment functionality should be enabled
  React.useEffect(() => {
    const originalBookId = originalScriptureBookObjects?.bookId
    const bookVerseObject = originalScriptureBookObjects?.chapters
    let _foundOriginalContent = false

    // check if we have everything we need to get original verses
    if (_versesForRef?.length &&
      bookVerseObject &&
      (bookId === originalBookId) &&
      bookVerseObject?.[chapter] // we need to have data for chapter
    ) {
      for (let i = 0, l = _versesForRef.length; i < l; i++) {
        const verseRef = _versesForRef[i]
        const {
          chapter,
          verse,
        } = verseRef

        let verseObjects = []

        if ((typeof verse === 'string') && (verse.includes('-'))) {
          const verses = getVerses(bookVerseObject, `${chapter}:${verse}`)

          for (const verseItem of verses) {
            const vo = verseItem.verseData?.verseObjects || []
            verseObjects = verseObjects.concat(vo)
          }
        } else {
          verseObjects = bookVerseObject[chapter]?.[verse]?.verseObjects
        }

        if (verseObjects) {
          verseObjects = cleanupVerseObjects(verseObjects)

          const isVerseNotEmpty = !emptyContent(verseObjects)
          if (isVerseNotEmpty) {
            _foundOriginalContent = true
          }
        }
      }
    }

    if (_foundOriginalContent != foundOriginalContent) {
      setState({ foundOriginalContent: _foundOriginalContent })
    }
  }, [
    bookId,
    languageId_,
    scriptureConfig?.versesForRef,
    originalScriptureBookObjects,
  ])

  React.useEffect(() => { // clear settings on verse change
    setState({
      removedAlignments: null,
      showProblemsPopup: false,
      verseToConfirmForAlignment: null,
      versesAlignmentStatus: null,
      unsavedChangesList: {},
      haveUnsavedChanges: false,
    })
  }, [_reference])

  const updateVersesAlignmentStatus = (reference: ScriptureReferenceType, aligned: boolean) => {
    setState_(prevState => ({
      ...prevState,
      versesAlignmentStatus: { ...prevState.versesAlignmentStatus, [`${reference.chapter}:${reference.verse}`]: aligned },
    }))
  }

  const getProblemsKey = ({ bookId, chapter, verse }: ScriptureReferenceType) => `${bookId}:${chapter}:${verse}`

  const updateVersesAlignmentProblems = (reference: ScriptureReferenceType, problems) => {
    const key = getProblemsKey(reference)
    setState_(prevState => {
      if (!problems.length && !prevState.versesAlignmentProblems[key]) {
        return prevState
      }
      const versesAlignmentProblems = { ...prevState.versesAlignmentProblems }

      if (problems.length) {
        versesAlignmentProblems[key] = problems
      } else {
        delete versesAlignmentProblems[key]
      }
      return { ...prevState, versesAlignmentProblems }
    })
  }

  let _versesForRef = scriptureConfig?.versesForRef

  React.useEffect(() => {
    if (_versesForRef?.length) {
      const { reference, resourceLink } = scriptureConfig || {}
      console.log(`ScriptureCard._versesForRef changed`, { reference, resourceLink })
    }
  }, [_versesForRef])

  if (!_versesForRef?.length) { // if empty of references, create single empty reference
    _versesForRef = [{ ...reference }]
  }

  const chapterShown = _versesForRef[0]?.chapter
  // empty while the book is loading, or if it has no such chapter, so that only the current verse shows its message
  const chapterVerses = React.useMemo(() => (
    isChapterView && loadedBookId === bookId ? getVersesForChapter(chapterShown, loadedBookObjects) : []
  ), [isChapterView, chapterShown, loadedBookObjects, loadedBookId, bookId])

  // tell the app which chapter is shown, such as to load the lexicon entries of its words
  const wholeChapterShown = chapterVerses.length ? `${chapterShown}` : null
  React.useEffect(() => {
    onChapterViewChange && onChapterViewChange(wholeChapterShown)
  }, [wholeChapterShown]) // eslint-disable-line react-hooks/exhaustive-deps

  const renderedScripturePanes = _versesForRef?.map((_currentVerseData, index) => {
    const initialVerseObjects = _currentVerseData?.verseData?.verseObjects || []
    // @ts-ignore
    const { chapter, verse } = _currentVerseData || {}
    const bookId_ = currentReference?.bookId || bookId
    const _reference = {
      ..._versesForRef,
      chapter,
      bookId: bookId_,
      verse,
    }
    const _scriptureAlignmentEditConfig = {
      ...scriptureAlignmentEditConfig,
      currentIndex: index,
      initialVerseObjects,
      reference: _reference,
      isNewTestament,
    }

    let isVerseSelectedForAlignment = false

    if (verseSelectedForAlignment) {
      isVerseSelectedForAlignment = verseSelectedForAlignment.chapter == chapter && verseSelectedForAlignment.verse == verse
    }

    // a verse span such as 2-3 is opened by its first verse
    const startEditing = !!verseToEdit && !!_currentVerseData?.verseData &&
      verseToEdit.chapter === `${chapter}` && verseToEdit.verse === `${parseInt(verse)}`

    return (
      <ScripturePane
        {...scriptureConfig}
        contentStyle={contentStyle}
        currentIndex={index}
        determiningBranch={!readyForFetch}
        direction={direction}
        disableWordPopover={disableWordPopover_}
        fontSize={fontSize}
        getLexiconData={getLexiconData}
        isNT={isNT_}
        isVerseSelectedForAlignment={isVerseSelectedForAlignment}
        key={index}
        onAlignmentFinish={() => setState({ verseSelectedForAlignment: null })}
        onAlignmentsRemoved={({ chapter, verse }, problems) => setState({
          removedAlignments: { reference: `${chapter}:${verse}`, problems },
        })}
        onStartEditing={() => setState({ verseToEdit: null })}
        originalScriptureBookObjects={originalScriptureBookObjects}
        refStyle={refStyle}
        reference={_reference}
        saving={startSave}
        // @ts-ignore
        scriptureAlignmentEditConfig={_scriptureAlignmentEditConfig}
        setEditVerse={setEditVerse}
        setWordAlignerStatus={setWordAlignerStatus}
        server={server}
        startEditing={startEditing}
        translate={translate}
        updateVersesAlignmentProblems={updateVersesAlignmentProblems}
        updateVersesAlignmentStatus={updateVersesAlignmentStatus}
      />
    )
  })

  /** alignments of a verse that don't match the original verse, as { reference, message } to show */
  const getVerseProblems = ({ chapter, verse }) => {
    if (!enableAlignment || resourceId === ORIGINAL_SOURCE) {
      return []
    }
    const problems = versesAlignmentProblems[getProblemsKey({ bookId: currentReference?.bookId || bookId, chapter, verse })]
    return (problems || []).map(({ key, params }) => ({
      reference: `${chapter}:${verse}`,
      message: localize(translate, key, params),
    }))
  }

  // the aligner drops alignments that don't match the original verse, so tell the user before it opens
  const selectVerseForAlignment = (verse) => {
    if (getVerseProblems(verse).length) {
      setState({ verseToConfirmForAlignment: verse, showAlignmentPopup: false })
    } else {
      setState({ verseSelectedForAlignment: verse, showAlignmentPopup: false })
    }
  }

  const handleAlignButtonClick = () => {
    if (versesForRef?.length > 1) { // if there are multiple verses shown in card, need to prompt user for which verse to align
      setState({ showAlignmentPopup: true })
    } else if (versesForRef?.length === 1) { // if only one verse is shown on card, then edit that verse
      selectVerseForAlignment(versesForRef[0])
    }
  }

  const onRenderToolbar = ({ items }) => {
    const newItems = [...items]

    let allVersesAligned = false

    // Check if all values in versesAlignmentStatus are true
    if (versesAlignmentStatus) {
      allVersesAligned = Object.values(versesAlignmentStatus).every(alignStatus => alignStatus === true)
    }

    let alignIcon = null
    let alignButtonText = ''

    if (allVersesAligned) {
      alignIcon = <RxLink2 id={`valid_icon_${resourceId}`} color='#BBB' />
      alignButtonText = localize(translate, 'alignment.valid')
    } else {
      const color = disableChangeButtons ? '#BBB' : '#000' // gray out button if disabled
      alignIcon = <RxLinkBreak2 id={`invalid_alignment_icon_${resourceId}`} color={color} />
      alignButtonText = localize(translate, 'alignment.invalid')
    }

    if (!readOnly && foundOriginalContent && setWordAlignerStatus && resourceId !== 'ORIGINAL_SOURCE') {
      newItems.push(
        <IconButton
          id={`alignment_icon_${resourceId}`}
          key='checking-button'
          onClick={disableChangeButtons ? null : handleAlignButtonClick}
          title={alignButtonText}
          aria-label={alignButtonText}
          style={{ cursor: 'pointer' }}
        >
          {alignIcon}
        </IconButton>
      )
    }

    const chapterButtonText = localize(translate, isChapterView ? 'card.verse_view' : 'card.chapter_view')
    const chapterButtonColor = disableChangeButtons ? '#BBB' : '#000' // gray out button if disabled

    newItems.push(
      <IconButton
        id={`chapter_view_button_${cardNum}`}
        key='chapter-view-button'
        onClick={disableChangeButtons ? null : () => setIsChapterView(!isChapterView)}
        title={chapterButtonText}
        aria-label={chapterButtonText}
      >
        {isChapterView ? <MdOutlineShortText color={chapterButtonColor} /> : <MdOutlineSubject color={chapterButtonColor} />}
      </IconButton>
    )

    // Only show the update from main button if scripture can be edited.
    isEditable && newItems.push(
      <>
        <UpdateBranchButton {...updateButtonProps} isLoading={isUpdateLoading || startSave}/>
        <ErrorDialog title={dialogTitle} content={dialogMessage} open={isErrorDialogOpen} onClose={onCloseErrorDialog} isLoading={ isUpdateLoading || startSave } link={dialogLink} linkTooltip={dialogLinkTooltip} />
      </>
    )

    return newItems
  }

  // problems of the verses shown (the state can also have verses shown earlier)
  const alignmentProblems = []
  _versesForRef.forEach(verseRef => alignmentProblems.push(...getVerseProblems(verseRef)))
  const problemsToConfirm = verseToConfirmForAlignment ? getVerseProblems(verseToConfirmForAlignment) : []
  const problemsTitle = localize(translate, `validation.problems_${alignmentProblems.length === 1 ? 'one' : 'many'}`, { count: alignmentProblems.length })
  const cardLabels = {
    markdown: localize(translate, 'card.markdown'),
    minimize: localize(translate, 'card.minimize'),
    preview: localize(translate, 'card.preview'),
    remove: localize(translate, 'card.remove'),
    save: localize(translate, 'card.save'),
    saved: localize(translate, 'card.saved'),
  }

  const selectionBookObjects = originalScriptureBookObjects?.chapters

  // we only want to check the target alignment if not using original bible
  const targetVersesForRef = usingOriginalBible ? null : _versesForRef

  return (
    <SelectionsContextProvider
      highlightOnlyCompleteQuotes={true}
      occurrence={fixOccurrence(selectedQuote?.occurrence)}
      onSelections={newSelections => {
        // console.log('onSelections', newSelections)
      }}
      originalBookObjects={selectionBookObjects || {}}
      quote={selectedQuote?.quote || ''}
      refString={selectionsRefs}
      selections={selections}
      targetVersesForRef={targetVersesForRef}
    >
      <Card
        id={`scripture_card_${cardNum}`}
        alert={!!alignmentProblems.length}
        alertTitle={problemsTitle}
        onAlertClick={() => setState({ showProblemsPopup: true })}
        labels={cardLabels}
        title={scriptureLabel}
        settingsTitle={scriptureTitle + ' Settings'}
        items={items}
        classes={classes}
        headers={headers}
        filters={filters}
        fontSize={fontSize}
        itemIndex={itemIndex}
        setFilters={setFilters}
        setFontSize={setFontSize}
        setItemIndex={setItemIndex}
        markdownView={markdownView}
        setMarkdownView={setMarkdownView}
        getCustomComponent={readOnly ? undefined : getScriptureSelector}
        hideMarkdownToggle
        onMenuClose={onMenuClose}
        onMinimize={onMinimize ? () => onMinimize(id, scriptureTitle) : null}
        onRemoveCard={onRemoveCard ? () => onRemoveCard(id, scriptureTitle) : undefined}
        editable={enableEdit || enableAlignment}
        saved={disableChangeButtons || startSave || !haveUnsavedChanges} // gray out save button if disabled, if saving, or if no unsaved changes
        onSaveEdit={() => setState({ saveClicked: true })}
        onRenderToolbar={onRenderToolbar}
      >
        <div id="scripture-pane-list">
          <ChapterView
            contentStyle={contentStyle}
            currentVerses={_versesForRef.map(getVerseKey)}
            direction={direction}
            disableVerseSelect={disableChangeButtons}
            disableWordPopover={disableWordPopover_}
            getLexiconData={getLexiconData}
            onVerseEdit={onVerseSelect && enableEdit ? selected => selectVerse(selected, true) : undefined}
            onVerseSelect={onVerseSelect ? selected => selectVerse(selected, false) : undefined}
            refStyle={refStyle}
            translate={translate}
            verses={chapterVerses}
          >
            {renderedScripturePanes}
          </ChapterView>
        </div>
      </Card>
      {!!alignmentProblems.length && (
        <ValidationProblemsPopup
          id={`alignment_problems_${cardNum}`}
          open={showProblemsPopup}
          onClose={() => setState({ showProblemsPopup: false })}
          title={localize(translate, 'validation.problems_title', { reference: `${reference.chapter}:${reference.verse}` })}
          closeLabel={localize(translate, 'validation.close')}
          problems={alignmentProblems}
        />
      )}
      {!!problemsToConfirm.length && (
        <ValidationProblemsPopup
          id={`aligner_problems_${cardNum}`}
          open
          onClose={() => setState({ verseToConfirmForAlignment: null })}
          onAction={() => setState({
            verseSelectedForAlignment: verseToConfirmForAlignment,
            verseToConfirmForAlignment: null,
          })}
          title={localize(translate, 'validation.aligner_title', { reference: problemsToConfirm[0].reference })}
          description={localize(translate, 'validation.aligner_description')}
          actionLabel={localize(translate, 'validation.aligner_open')}
          closeLabel={localize(translate, 'validation.cancel')}
          problems={problemsToConfirm}
        />
      )}
      {removedAlignments && (
        <ValidationProblemsPopup
          id={`removed_alignments_${cardNum}`}
          open
          onClose={() => setState({ removedAlignments: null })}
          title={localize(translate, 'validation.removed_title', { reference: removedAlignments.reference })}
          description={localize(translate, 'validation.removed_description')}
          closeLabel={localize(translate, 'validation.close')}
          problems={removedAlignments.problems.map(({ params }) => ({
            message: localize(translate, 'validation.removed_alignment', params),
          }))}
        />
      )}
      <VerseSelectorPopup
        resourceId={resourceId}
        open={showAlignmentPopup}
        onClose={() => setState({ showAlignmentPopup: false })}
        versesForRef={versesForRef}
        versesAlignmentStatus={versesAlignmentStatus}
        onVerseSelect={selectVerseForAlignment}
      />
    </SelectionsContextProvider>
  )
}

ScriptureCard.propTypes = {
  /** repo branch or tag such as master */
  appRef: PropTypes.string.isRequired,
  /** authentication info */
  authentication: PropTypes.object,
  /** index for current book (e.g. '01' for 'gen')*/
  bookIndex: PropTypes.string,
  /** scripture card number (0 to 2 for example) */
  cardNum: PropTypes.number.isRequired,
  /** CSS classes */
  classes: PropTypes.object,
  /** if true then word data hover is shown */
  disableWordPopover: PropTypes.bool,
  /** get language details */
  getLanguage: PropTypes.func.isRequired,
  /** function to get latest lexicon data */
  getLexiconData: PropTypes.func,
  /** optional url for greek repo */
  greekRepoUrl: PropTypes.string,
  /** optional url for hebrew repo */
  hebrewRepoUrl: PropTypes.string,
  /** optional http timeout in milliseconds for fetching resources, default is 0 (very long wait) */
  httpConfig: PropTypes.object,
  /** html identifier to use for card */
  id: PropTypes.string,
  /** method to determine if NT or OT */
  isNT: PropTypes.func.isRequired,
  /** user-name */
  loggedInUser: PropTypes.string,
  mergeCheck: PropTypes.number, // if this changes, need to recheck merge status
  /** function to minimize the card (optional) */
  onMinimize: PropTypes.func,
  /** optional: called with (id, title) when the user clicks remove in the card settings; without it there is no
   * remove button */
  onRemoveCard: PropTypes.func,
  /** optional callback if error loading resource, parameter returned are:
   *    ({string} errorMessage, {boolean} isAccessError, {object} resourceStatus)
   *      - isAccessError - is true if this was an error trying to access file
   *      - resourceStatus - is object containing details about problems fetching resource */
  onResourceError: PropTypes.func,
  /** the original scripture bookObjects for current book */
  originalScriptureBookObjects: PropTypes.object,
  /** if true then the scripture can't be edited, aligned, or switched to another one. It is shown from appRef and
   * never from a user branch, and its merge state is not reported to the app */
  readOnly: PropTypes.bool,
  /** for a read-only card: true if appRef is the default branch of the repo, to tell the user */
  isDefaultBranch: PropTypes.bool,
  reference: PropTypes.shape({
    /** book ID to use, older libraries used projectId */
    bookId: PropTypes.string.isRequired,
    /** older libraries used projectId instead of bookId */
    projectId: PropTypes.string,
    /** current chapter number */
    chapter: PropTypes.oneOfType([PropTypes.number, PropTypes.string]).isRequired,
    /** current verse number */
    verse: PropTypes.oneOfType([PropTypes.number, PropTypes.string]).isRequired,
  }),
  /** resource object */
  resource: PropTypes.shape({
    /** resource language to use */
    languageId: PropTypes.string.isRequired,
    /** repo owner such as unfoldingWord */
    owner: PropTypes.string.isRequired,
    /** resourceId to use (e.g. ugnt) */
    resourceId: PropTypes.string.isRequired,
    /** repo owner for original languages such as unfoldingWord */
    originalLanguageOwner: PropTypes.string.isRequired,
  }),
  /** resourceLink */
  resourceLink: PropTypes.any,
  /**This is currently selected quote */
  selectedQuote: PropTypes.object,
  /** server (e.g. 'https://git.door43.org') */
  server: PropTypes.string.isRequired,
  /** callback to update loading state */
  setAreResourcesLoading: PropTypes.func,
  /** callback to update saving state*/
  setAreResourcesSaving: PropTypes.func,
  /** callback to report card merge status */
  setCardsLoadingMerge: PropTypes.func,
  /** callback to report card update status */
  setCardsLoadingUpdate: PropTypes.func,
  /** callback to report card saving status */
  setCardsSaving: PropTypes.func,
  /** function to set state in app that there are unsaved changes */
  setSavedChanges: PropTypes.func,
  /** callback to update word aligner state */
  setWordAlignerStatus: PropTypes.func,
  /** optional: called with ({ cardNum, resourceId, owner, languageId, ref, bookId, bookObjects }) when the
   * card's book is loaded or changes (reloaded, another branch, or verses edited); bookObjects is null
   * while there is none */
  onBookLoaded: PropTypes.func,
  /** optional: called with the chapter number (string) when the card shows a whole chapter, or null when it shows only
   * the current verse */
  onChapterViewChange: PropTypes.func,
  /** optional: called with ({ chapter, verse }) when the user clicks the number of another verse in the chapter view,
   * or its text if the card can be edited. The app should check for unsaved changes before it changes the reference. It
   * can return a promise of false if the user stays at the current verse; after a click on the text, the card opens the
   * verse for editing when the app goes to it */
  onVerseSelect: PropTypes.func,
  /** title for scripture card */
  title: PropTypes.string.isRequired,
  /** optional function for localization */
  translate: PropTypes.func,
  /** callback to update the card's merge state in app */
  updateMergeState: PropTypes.func,
  /** use method for using local storage specific for user */
  useUserLocalStorage: PropTypes.func.isRequired,
}
