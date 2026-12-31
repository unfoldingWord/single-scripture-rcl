**Chapter view:** the toolbar has a button to show the whole chapter. The current verse can still be edited and aligned,
and the other verses are read-only text.

- `onVerseSelect({ chapter, verse })` (optional): called when the user clicks the number of another verse, or its text if the
  card can be edited. The app should check for unsaved changes, and then change `reference`. After a click on the text,
  the card opens the verse for editing once the app goes to it. If the user can choose to stay, return a promise of
  `false` when they do. Without this prop, the verses can't be clicked.
- `onChapterViewChange(chapter)` (optional): called with the chapter number when the whole chapter is shown, or `null` when
  only the current verse is. The app can use it to load the lexicon entries of the chapter's words.

```js
import { useState } from 'react'
import { SelectionsContextProvider } from "scripture-resources-rcl";
import { Card, useCardState } from "translation-helps-rcl";
import { makeStyles } from "@material-ui/core/styles";
import {
  ScriptureCard,
  ORIGINAL_SOURCE,
  TARGET_LITERAL
} from "../.."
import { useScripture } from '../../hooks'
import * as translation from './translation.json'

const showNT = true; // set to false to show OT
const ntRef = {
  bookId: "tit",
  chapter: 1,
  verse: 5,
}
const otRef = {
  bookId: "psa",
  chapter: 119,
  verse: 166,
}
const reference = showNT ? ntRef : otRef;

const messageToGloss = (message) => {
  return {
    brief: message,
    long: message,
  }
}

const getLexiconData = (lexiconId, entryId) => {
  let gloss = null
  const lexiconGlosses = translation && translation[lexiconId]

  if (lexiconGlosses && Object.keys(lexiconGlosses).length && entryId) {
    gloss = lexiconGlosses[entryId.toString()]

    if (!gloss) { // show reason we can't find gloss
      const message = `### ERROR: Gloss not found`
      gloss = messageToGloss(message)
    }
  } else { // show error or reason glosses are not loaded
    const message = `Not ready - glosses not yet available`
    gloss = messageToGloss(message)
  }
  return { [lexiconId]: { [entryId]: gloss } }
}

function translate(key) {
  console.log('translate() find key', key)
  return key
}

const common = {
  reference,
  translate,
  getLexiconData,
  getSha: () => null,
  generateEditFilePath: () => null,
}

const EnglishExample = {
  ...common,
  appRef: 'master',
  isNT: () => true,
  resource: {
    owner: "unfoldingWord",
    originalLanguageOwner: "unfoldingWord",
    languageId: "en",
    resourceId: TARGET_LITERAL
  },
  getLanguage: () => ({direction: 'ltr'}),
}

const HebrewExample = {
  ...common,
  appRef: 'master',
  isNT: () => false,
  resource: {
    owner: "unfoldingWord",
    originalLanguageOwner: "unfoldingWord",
    languageId: "hbo",
    resourceId: ORIGINAL_SOURCE
  },
  getLanguage: () => ({direction: 'rtl'}),
}

const GreekExample = {
  ...common,
  appRef: 'master',
  isNT: () => true,
  resource: {
    owner: "unfoldingWord",
    originalLanguageOwner: "unfoldingWord",
    languageId: "el-x-koine",
    resourceId: ORIGINAL_SOURCE
  },
  getLanguage: () => ({direction: 'ltr'}),
}

const EnglishUSTExample = {
  ...common,
  appRef: 'master',
  isNT: () => true,
  resource: {
    languageId: "en",
    projectId: "ust",
    resourceId: "ust",
    owner: "unfoldingWord",
    originalLanguageOwner: "unfoldingWord",
  },
  getLanguage: () => ({direction: 'ltr'}),
};

const greekScripture = GreekExample;
const hebrewScripture = HebrewExample;
const englishScripture = EnglishExample;
const englishUstScripture = EnglishUSTExample;
const userName = 'test-user'

const config = {
  server: "https://git.door43.org",
  cache: { maxAge: 1 * 1 * 1 * 60 * 1000 },
  branch: 'master',
};
const useStyles = makeStyles({
  header: {
    fontFamily: "Noto Sans",
    fontSize: 12,
  },
  children: {
    display: "flex",
    maxHeight: '400px !important'
  },
});

function useUserLocalStorage(userName, key, initialValue) {
  // State to store our value
  // Pass initial state function to useState so logic is only executed once
  const [storedValue, setStoredValue] = useState(() => {
    return refreshFromLocalStorage();
  })

  function getUserKey(username, baseKey) {
    const key_ = username ? `${username}_${baseKey}` : baseKey // get user key
    return key_
  }

  function refreshFromLocalStorage() {
    const key_ = getUserKey(userName, key)
    try {
      // Get from local storage by key
      const item = localStorage.getItem(key_)
      // Parse stored json or if none return initialValue
      return item ? JSON.parse(item) : initialValue
    } catch (error) {
      // If error also return initialValue
      console.log(`useLocalStorage(${key_}) - init error:'`, error)
      return initialValue
    }
  }

  // Return a wrapped version of useState's setter function that ...
  // ... persists the new value to localStorage.
  const setValue = value => {
    const key_ = getUserKey(userName, key)

    try {
      // Allow value to be a function so we have same API as useState
      const valueToStore =
        value instanceof Function ? value(storedValue) : value
      // Save state
      setStoredValue(valueToStore)
      // Save to local storage
      let valueJSON = JSON.stringify(valueToStore)
      localStorage.setItem(key_, valueJSON)
    } catch (error) {
      // A more advanced implementation would handle the error case
      console.log(`useLocalStorage.setValue(${key_}) - error:'`, error)
    }
  }

  return [storedValue, setValue, refreshFromLocalStorage]
}

function Component() {
  const [selections, setSelections] = useState([]);
  const classes = useStyles();

  let origLangResource, origLangScripture;
  if (showNT) {
    origLangScripture = greekScripture;
    origLangResource = 'ugnt';
  } else {
    origLangScripture = hebrewScripture;
    origLangResource = 'uhb';
  }

  const origLangConfig = useScripture({
    ...origLangScripture,
    resource: {
      ...origLangScripture.resource,
      resourceId: origLangResource,
      projectId: origLangResource,
    },
    config,
  });

  /** wrapper that applies current username */
  function useUserLocalStorage_(key, initialValue) {
    return useUserLocalStorage(userName, key, initialValue)
  }

  return (
    <div style={{display: "flex", maxHeight: '600px'}}>
      <SelectionsContextProvider
        quote={"χάριν"}
        occurrence={1}
        selections={selections}
        verseObjects={origLangConfig.verseObjects || []}
        onSelections={setSelections}
      >
        <ScriptureCard
          cardNum={0}
          title='Scripture'
          classes={classes}
          server={config.server}
          branch={config.branch}
          useUserLocalStorage={useUserLocalStorage_}
          {...origLangScripture}
        />
        <ScriptureCard
          cardNum={1}
          title='Scripture'
          classes={classes}
          server={config.server}
          branch={config.branch}
          useUserLocalStorage={useUserLocalStorage_}
          {...englishScripture}
        />
        <ScriptureCard
          cardNum={2}
          title='Scripture'
          classes={classes}
          server={config.server}
          branch={config.branch}
          useUserLocalStorage={useUserLocalStorage_}
          {...englishUstScripture}
        />
      </SelectionsContextProvider>
    </div>
  );
}

<Component/>;
```
