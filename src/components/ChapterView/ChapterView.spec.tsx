/// <reference types="jest" />
import 'regenerator-runtime/runtime'
import * as React from 'react'
import usfmjs from 'usfm-js'
import { getVersesForChapter } from '../../utils/chapterVerses'

// TRICKY - the installed jest-environment-jsdom is too old for jest 29, so make the DOM here. It must be there before
// react-dom is loaded, so these use require.
const { JSDOM } = require('jsdom')
const { window } = new JSDOM('<!doctype html><body></body>', { pretendToBeVisual: true })
Object.assign(global, {
  window,
  document: window.document,
  navigator: window.navigator,
  getComputedStyle: window.getComputedStyle,
  MouseEvent: window.MouseEvent,
})
const ReactDOM = require('react-dom')
const { act } = require('react-dom/test-utils')
const { ChapterView } = require('.')

const book = usfmjs.toJSON(['\\id PSA', '\\c 3', '\\d A psalm', '\\v 1 One', '\\v 2-3 Two', '\\v 4 Four'].join('\n'))
const chapterVerses = getVersesForChapter('3', book)
let container

// stands in for ScripturePane, with unsaved text
const Pane = ({ verse }: any) => <input id='pane' aria-label={verse} defaultValue='' />

function render(props = {}, verse = '3:1') {
  const allProps: any = {
    contentStyle: {},
    currentVerses: [verse],
    direction: 'ltr',
    disableWordPopover: true,
    getLexiconData: () => null,
    refStyle: {},
    translate: null,
    verses: chapterVerses,
    ...props,
  }
  act(() => {
    ReactDOM.render(<ChapterView {...allProps}><Pane key={0} verse={verse} /></ChapterView>, container)
  })
}

const getButtons = (): any[] => Array.from(container.querySelectorAll('button'))
const click = element => act(() => {
  element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
})

beforeEach(() => {
  container = document.createElement('div')
  document.body.appendChild(container)
})

afterEach(() => {
  ReactDOM.unmountComponentAtNode(container)
  container.remove()
})

describe('ChapterView', () => {
  it('shows the pane of the current verse, and the text of the others', () => {
    render()
    expect(container.querySelector('[aria-current] #pane')).toBeTruthy()
    expect(container.textContent).toContain('A psalm')
    expect(container.textContent).not.toContain('One')
    expect(container.textContent).toContain('Two')
    expect(container.textContent).toContain('Four')
  })

  it('keeps unsaved text when switching between the verse and the chapter', () => {
    render({ verses: [] })
    const pane = container.querySelector('#pane')
    pane.value = 'unsaved'
    expect(container.querySelector('[aria-current]')).toBeNull()

    render()
    expect(container.querySelector('#pane')).toBe(pane)
    render({ verses: [] })
    expect(container.querySelector('#pane')).toBe(pane)
    expect(pane.value).toEqual('unsaved')
  })

  it('goes to the verse clicked, or the first verse of a span', () => {
    const onVerseSelect = jest.fn()
    render({ onVerseSelect })
    expect(getButtons().map(({ title }) => title)).toEqual(['Go to 3:2-3', 'Go to 3:4'])
    getButtons().forEach(click)
    expect(onVerseSelect.mock.calls).toEqual([[{ chapter: '3', verse: '2' }], [{ chapter: '3', verse: '4' }]])
  })

  it('does not go to a verse while it is disabled', () => {
    const onVerseSelect = jest.fn()
    render({ onVerseSelect, disableVerseSelect: true })
    getButtons().forEach(click)
    expect(onVerseSelect).not.toHaveBeenCalled()
  })

  it('has no verse buttons without onVerseSelect', () => {
    render()
    expect(getButtons()).toEqual([])
    expect(container.textContent).toContain('3:4')
  })

  it('asks to edit the verse whose text is clicked, but not while the user selects text', () => {
    const onVerseEdit = jest.fn()
    const onVerseSelect = jest.fn()
    const clickText = text => click(Array.from(container.querySelectorAll('span'))
      .filter((span: any) => span.textContent.trim() === text).pop())
    const selection = jest.fn(() => '')
    window.getSelection = () => ({ toString: selection })

    render({ onVerseEdit, onVerseSelect })
    clickText('Two')
    clickText('A psalm')
    expect(onVerseEdit.mock.calls).toEqual([[{ chapter: '3', verse: '2' }]])
    expect(onVerseSelect).not.toHaveBeenCalled()

    selection.mockReturnValue('Fo')
    clickText('Four')
    selection.mockReturnValue('')
    render({ onVerseEdit, onVerseSelect, disableVerseSelect: true })
    clickText('Four')
    render({ onVerseSelect })
    clickText('Four')
    expect(onVerseEdit).toHaveBeenCalledTimes(1)
  })
})
