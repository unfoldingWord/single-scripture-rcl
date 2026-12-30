import { useEffect, useState } from 'react'
import { isEqual } from '@react-hookz/deep-equal'
import { KEY_SCRIPTURE_VER_HISTORY, ScriptureVersionHistory } from '../utils/ScriptureVersionHistory'
import {
  NT_ORIG_LANG_BIBLE,
  NT_ORIG_LANG,
  ORIGINAL_SOURCE,
  OT_ORIG_LANG_BIBLE,
  OT_ORIG_LANG,
  setLocalStorageValue,
} from '..'
import {
  getResourceLink,
  getScriptureObject,
} from '../utils/ScriptureSettings'
import { getScriptureFromUrl } from '../utils/getScriptureFromUrl'
import useScriptureResources from './useScriptureResources'

const KEY_SETTINGS_BASE = 'scripturePaneConfig_'
const KEY_TARGET_BASE = 'scripturePaneTarget_'

function fixScriptureSettings(versionHist, scriptureSettings, languageId, cardNum, owner) {
  // clean up hard-coded original sources
  if ((scriptureSettings.resourceId === NT_ORIG_LANG_BIBLE) || (scriptureSettings.resourceId === OT_ORIG_LANG_BIBLE)) {
    if ((scriptureSettings.languageId !== NT_ORIG_LANG) && (scriptureSettings.languageId !== OT_ORIG_LANG)) { // if this is track with current selected language and testament of book
      const newScriptureSettings = { ...scriptureSettings }
      newScriptureSettings.languageId = languageId
      newScriptureSettings.resourceId = ORIGINAL_SOURCE
      newScriptureSettings.owner = owner
      newScriptureSettings.resourceLink = getResourceLink(newScriptureSettings)
      setLocalStorageValue(KEY_SETTINGS_BASE + cardNum, newScriptureSettings)
      versionHist.addItemToHistory(newScriptureSettings)
    }
  }

  // clean history of original sources
  let history = versionHist.getLatest() || []
  let modified = false

  for (let i = 0; i < history.length; i++) { // search for original source duplicates in history
    const item = history[i]
    const resourceId = item.resourceId

    if ((resourceId === NT_ORIG_LANG_BIBLE) || (resourceId === OT_ORIG_LANG_BIBLE) || (resourceId === ORIGINAL_SOURCE)) {
      for ( let j = i + 1; j < history.length; j++) { // search rest of list for duplicates of item at i
        const match_item = history[j]
        const match_resourceId = match_item.resourceId

        if ((match_resourceId === resourceId)) {
          if ((item.owner === match_item.owner) &&
            (item.ref === match_item.ref) &&
            (item.server === match_item.server) &&
            (item.resourceId === match_item.resourceId)) {
            history.splice(j, 1) // remove duplicate item
            modified = true
            j-- // back up index since contents shifted
          }
        }
      }
    }
  }

  if (modified) {
    versionHist.saveHistory(history)
  }
}

export function useScriptureSettings({
  appRef,
  cardNum,
  disableWordPopover,
  greekRepoUrl,
  hebrewRepoUrl,
  httpConfig,
  isNT,
  languageId,
  originalLanguageOwner,
  owner,
  reference,
  resourceId,
  resourceLink,
  readOnly = false,
  readyForFetch = false,
  server,
  setUrlError,
  title,
  useUserLocalStorage,
  wholeBook = false,
}) {
  const bookId = reference?.bookId
  const isNewTestament = isNT(bookId)
  const scriptureDefaultSettings = getScriptureObject({
    disableWordPopover,
    languageId,
    originalLanguageOwner,
    owner,
    ref: appRef,
    resourceId,
    resourceLink,
    server,
    title,
  })
  const [versionHistory, saveVersionHist, refreshVersionHist] = useUserLocalStorage(KEY_SCRIPTURE_VER_HISTORY, [])
  const scriptureVersionHist = new ScriptureVersionHistory(versionHistory, saveVersionHist, refreshVersionHist)

  const [savedScriptureSettings, setScriptureSettings] = useUserLocalStorage(KEY_SETTINGS_BASE + cardNum, scriptureDefaultSettings)
  const scriptureSettings = readOnly ? scriptureDefaultSettings : savedScriptureSettings // a read-only card can't be switched to another scripture
  const currentTarget = {
    server,
    owner,
    languageId,
  }
  const [target, setTarget] = useUserLocalStorage(KEY_TARGET_BASE + cardNum, currentTarget)
  const [cleanUp, setCleanUp] = useState(true)

  useEffect(() => {
    if (!readOnly && languageId && owner) { // make sure we have languageId and owner selected first
      if (cleanUp) { // do initial cleanup
        fixScriptureSettings(scriptureVersionHist, scriptureSettings, languageId, cardNum, owner)
        setCleanUp(false)
      }

      if (!isEqual(currentTarget, target)) { // when target changes, switch back to defaults
        const oldDefaultSettings = { ...scriptureDefaultSettings, ...target }
        oldDefaultSettings.resourceLink = getResourceLink(oldDefaultSettings)
        scriptureVersionHist.removeItem(oldDefaultSettings) // remove old default settings from history
        fixScriptureSettings(scriptureVersionHist, scriptureSettings, languageId, cardNum, owner)

        setScriptureSettings(scriptureDefaultSettings)
        setTarget(currentTarget)
      } else {
        scriptureVersionHist.addItemToHistory(scriptureSettings) // make sure current scripture version persisted in history
      }
    }
  }, [languageId, owner, cleanUp])

  const originalRepoUrl = isNewTestament ? greekRepoUrl : hebrewRepoUrl
  const scriptureConfig = useScriptureResources({
    appRef,
    currentLanguageId: languageId,
    currentOwner: owner,
    httpConfig,
    isNewTestament,
    originalRepoUrl,
    readyForFetch,
    reference,
    scriptureSettings,
    wholeBook,
  })

  /**
   * callback to either add new scripture item or select existing item in history
   * @param {object} item - new item to add or existing item to select from history
   * @param {function} validationCB - callback function to pass back if item url was valid or not
   */
  const setScripture = async (item, validationCB = null) => {
    setUrlError(null) // clear previous warnings

    if (item?.url) {
      const { scripture, error } = await getScriptureFromUrl(item.url, {
        disableWordPopover,
        originalLanguageOwner,
        reference,
      })

      if (scripture) {
        scripture['userAdded'] = true
        scriptureVersionHist.addItemToHistory(scripture) // persist in local storage
        setScriptureSettings(scripture)
      }
      scriptureVersionHist.removeUrl(item.url)
      setUrlError(error)
      validationCB && validationCB(!error, scripture)
    } else { // selected a previous setting
      setScriptureSettings(item)
      validationCB && validationCB(true)
    }
  }

  return {
    isNewTestament,
    scriptureConfig,
    scriptureSettings,
    scriptureVersionHist,
    setScripture,
  }
}

export default useScriptureSettings
