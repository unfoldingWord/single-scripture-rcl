/// <reference types="jest" />
import 'regenerator-runtime/runtime'
import * as React from 'react'
import usfmjs from 'usfm-js'

// the installed version may not have it
jest.mock('translation-helps-rcl', () => ({ ...jest.requireActual('translation-helps-rcl'), CircularProgress: () => null }))

// TRICKY - see ChapterView.spec.tsx: the DOM must be there before react-dom is loaded
const { JSDOM } = require('jsdom')
const { window } = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true })
Object.assign(global, {
  window,
  document: window.document,
  navigator: window.navigator,
  getComputedStyle: window.getComputedStyle,
  HTMLElement: window.HTMLElement,
  MessageChannel: undefined, // or react-dom opens one, and jest doesn't exit
})
const ReactDOM = require('react-dom')
const { act, Simulate } = require('react-dom/test-utils')
const { default: ScripturePane } = require('./ScripturePane')
const { LOADING_STATE } = require('translation-helps-rcl')

const EDIT_DELAY = 500 // before the pane processes an edit
const { chapters } = usfmjs.toJSON(['\\id TIT', '\\c 3', '\\v 4 Four', '\\v 5 Five'].join('\n'))
const setSavedChanges = jest.fn()
let container

function render(verse, props = {}) {
  const reference = { bookId: 'tit', chapter: '3', verse }
  const allProps: any = {
    fontSize: 100,
    resourceStatus: {},
    reference,
    scriptureAlignmentEditConfig: {
      currentIndex: 0,
      enableAlignment: false,
      enableEdit: true,
      initialVerseObjects: chapters['3'][verse].verseObjects,
      isNewTestament: true,
      reference,
      scriptureConfig: {},
      scriptureSettings: {},
      setSavedChanges,
    },
    ...props,
  }
  act(() => {
    ReactDOM.render(<ScripturePane {...allProps} />, container)
  })
}

const getTextArea = () => container.querySelector('textarea')
const getText = () => Array.from(container.querySelectorAll('span')).find(({ style }: any) => style.fontSize === '100%')
const openEditor = () => act(() => {
  Simulate.click(getText())
})

function typeAndLeave(text) {
  const textArea = getTextArea()
  textArea.value = text
  act(() => {
    Simulate.blur(textArea)
  })
}

const finishEdit = async () => {
  await act(async () => {
    jest.advanceTimersByTime(EDIT_DELAY)
  })
}
const isSaved = () => setSavedChanges.mock.calls[setSavedChanges.mock.calls.length - 1][1]

beforeEach(() => {
  jest.useFakeTimers()
  jest.spyOn(console, 'log').mockImplementation(() => {})
  container = document.createElement('div')
  document.body.appendChild(container)
})

afterEach(() => {
  ReactDOM.unmountComponentAtNode(container)
  container.remove()
  jest.useRealTimers()
})

describe('ScripturePane', () => {
  it('shows the edited text, and reports it as unsaved', async () => {
    render('4')
    openEditor()
    expect(getTextArea().value.trim()).toEqual('Four')
    typeAndLeave('Four edited')
    await finishEdit()
    expect(container.textContent).toContain('Four edited')
    expect(isSaved()).toBe(false)
  })

  it('reports an edit as unsaved as soon as the user leaves the text box', () => {
    render('4')
    openEditor()
    typeAndLeave('Four edited')
    expect(isSaved()).toBe(false)
  })

  it('does not put the edit in another verse if the verse changes before it is processed', async () => {
    render('4')
    openEditor()
    typeAndLeave('Four edited')
    render('5')
    setSavedChanges.mockClear()
    await finishEdit()
    expect(container.textContent).toContain('Five')
    expect(container.textContent).not.toContain('Four')
    expect(setSavedChanges.mock.calls.filter(([, saved]) => !saved)).toEqual([])
  })

  it('opens the verse for editing with its own text when the verse changes', async () => {
    const onStartEditing = jest.fn()
    render('4')
    render('5', { startEditing: true, onStartEditing })
    expect(getTextArea().value.trim()).toEqual('Five')
    expect(onStartEditing).toHaveBeenCalledTimes(1)

    render('5')
    typeAndLeave('Five edited')
    await finishEdit()
    expect(container.textContent).toContain('Five edited')
    expect(getTextArea()).toBeNull()
  })

  it('waits for the text before opening the verse', () => {
    expect(LOADING_STATE).toBeTruthy()
    render('4')
    render('5', { startEditing: true, resourceStatus: { [LOADING_STATE]: true } })
    expect(getTextArea()).toBeNull()
    render('5', { startEditing: true })
    expect(getTextArea().value.trim()).toEqual('Five')
  })
})
