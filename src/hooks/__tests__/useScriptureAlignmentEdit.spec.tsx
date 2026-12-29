/// <reference types="jest" />
import 'regenerator-runtime/runtime'
import * as React from 'react'
import { JSDOM } from 'jsdom'
import { UsfmFileConversionHelpers, usfmHelpers } from 'word-aligner-rcl'
import { useScriptureAlignmentEdit } from '../useScriptureAlignmentEdit'

const original = usfmHelpers.usfmVerseToJson(
  '\\w Παῦλος|lemma="Παῦλος" strong="G1" x-morph="Gr,N"\\w* \\w δοῦλος|lemma="δοῦλος" strong="G2" x-morph="Gr,N"\\w*')
const aligned = (word, target) =>
  `\\zaln-s |x-strong="G1" x-lemma="${word}" x-morph="Gr,N" x-occurrence="1" x-occurrences="1" x-content="${word}"\\*\\w ${target}|x-occurrence="1" x-occurrences="1"\\w*\\zaln-e\\*`
const verseObjects = usfmHelpers.usfmVerseToJson(`${aligned('Παῦλος', 'Paul')} ${aligned('Κυρίου', 'servant')}`)
const originalScriptureBookObjects = { bookId: 'tit', languageId: 'el-x-koine', chapters: { 1: { 1: { verseObjects: original } } } }
const reference = { bookId: 'tit', chapter: 1, verse: 1 }
const initialVerseText = UsfmFileConversionHelpers.getUsfmForVerseContent({ verseObjects })

// the installed jest-environment-jsdom is too old for this version of jest, so make a DOM here. React DOM
// looks for one when it loads, so load it afterwards.
const { window } = new JSDOM('')
Object.assign(global, { window, document: window.document })
const ReactDOM = require('react-dom')
const { act } = require('react-dom/test-utils')

let hook

function Harness() {
  // @ts-ignore
  hook = useScriptureAlignmentEdit({
    currentIndex: 0,
    enableAlignment: true,
    enableEdit: true,
    initialVerseObjects: verseObjects,
    initialVerseText,
    isNewTestament: true,
    originalScriptureBookObjects,
    reference,
    scriptureSettings: {},
  } as any)
  return null
}

async function edit(text) {
  let removed

  await act(async () => {
    await hook.actions.setEditing(true)
  })
  await act(async () => {
    removed = await hook.actions.setEditing(false, text)
  })
  return removed.map(({ params }) => params)
}

describe('useScriptureAlignmentEdit', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => {})
    act(() => {
      ReactDOM.render(<Harness/>, document.createElement('div'))
    })
  })

  it('reports the alignments removed by the first text edit only', async () => {
    expect(hook.state.alignmentProblems.length).toEqual(1)
    expect(await edit(`${initialVerseText}!`)).toEqual([{ target: 'servant', word: 'Κυρίου' }])
    expect(hook.state.alignmentProblems).toEqual([])
    expect(await edit(`${initialVerseText}?`)).toEqual([])
  })

  it('removes nothing when the text did not change', async () => {
    expect(await edit(initialVerseText)).toEqual([])
    expect(hook.state.alignmentProblems.length).toEqual(1)
  })
})
