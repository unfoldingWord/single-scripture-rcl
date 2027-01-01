/// <reference types="jest" />
import 'regenerator-runtime/runtime'
import * as React from 'react'
import { JSDOM } from 'jsdom'
import { useScripture } from '../useScripture'

// each request waits until the test answers it
const mockRequests = []

jest.mock('../../utils', () => ({
  ...jest.requireActual('../../utils') as object,
  fetchBibleBookCore: params => new Promise((resolve, reject) => {
    mockRequests.push({ bookId: params.reference.bookId, resolve, reject })
  }),
}))

// the installed jest-environment-jsdom is too old for this version of jest, so make a DOM here. React DOM
// looks for one when it loads, so load it afterwards.
const { window } = new JSDOM('')
Object.assign(global, { window, document: window.document })
const ReactDOM = require('react-dom')
const { act } = require('react-dom/test-utils')

const FILES = { mat: '41-MAT', mrk: '42-MRK', luk: '43-LUK' }
const config = { server: 'https://dcs' }
const resource = { owner: 'unfoldingWord', languageId: 'el-x-koine', projectId: 'ugnt' }
const requested = () => mockRequests.map(({ bookId }) => bookId)
let container
let hook

function Harness({ bookId }) {
  // @ts-ignore
  hook = useScripture({
    config, readyForFetch: true, reference: { bookId, chapter: 1, verse: 1 }, resource, wholeBook: true,
  } as any)
  return null
}

const getBook = (bookId, branch = 'master') => ({
  name: `${FILES[bookId]}.usfm`,
  sha: `sha-${bookId}`,
  url: `https://dcs/${FILES[bookId]}.usfm?ref=${branch}`,
  bibleUsfm: `text of ${bookId}`,
  bookObjects: { chapters: { 1: { 1: { verseObjects: [{ type: 'text', text: bookId }] } } } },
})

const goTo = bookId => act(async () => {
  ReactDOM.render(<Harness bookId={bookId}/>, container)
})

const answer = (index, response) => act(async () => {
  mockRequests[index].resolve(response)
})

const expectShown = bookId => {
  expect(hook.fetchedBook).toEqual(bookId)
  expect(hook.bibleUsfm).toEqual(`text of ${bookId}`)
  expect(hook.versesForRef[0].verseData.verseObjects[0].text).toEqual(bookId)
}

describe('useScripture', () => {
  beforeEach(() => {
    mockRequests.length = 0
    container = document.createElement('div')
    jest.spyOn(console, 'log').mockImplementation(() => {})
    jest.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    act(() => {
      ReactDOM.unmountComponentAtNode(container)
    })
    jest.restoreAllMocks()
  })

  it('loads a book, and then another', async () => {
    await goTo('mat')
    await answer(0, getBook('mat'))
    expectShown('mat')
    await goTo('mrk')
    await answer(1, getBook('mrk'))
    expectShown('mrk')
    expect(requested()).toEqual(['mat', 'mrk'])
  })

  it('loads the new book if the book changes while the old one is loading', async () => {
    await goTo('mat')
    await goTo('mrk')
    await answer(0, getBook('mat'))
    expect(hook.bibleUsfm).toBeFalsy() // the old book is not shown
    expect(requested()).toEqual(['mat', 'mrk'])
    await answer(1, getBook('mrk'))
    expectShown('mrk')
  })

  it('loads only the latest of several books asked for while loading', async () => {
    await goTo('mat')
    await goTo('mrk')
    await goTo('luk')
    await answer(0, getBook('mat'))
    expect(requested()).toEqual(['mat', 'luk'])
    await answer(1, getBook('luk'))
    expectShown('luk')
  })

  it.each([
    ['is not found', request => request.resolve({ error: 'book file not found' })],
    ['fails', request => request.reject(new Error('network'))],
  ])('loads the new book if the old one %s', async (_, finish) => {
    await goTo('mat')
    await goTo('mrk')
    await act(async () => finish(mockRequests[0]))
    await answer(1, getBook('mrk'))
    expectShown('mrk')
  })

  it('can load another book after a response that was not used', async () => {
    await goTo('mat')
    await answer(0, getBook('mat', 'other-branch'))
    expect(hook.bibleUsfm).toBeFalsy()
    await goTo('mrk')
    await answer(1, getBook('mrk'))
    expectShown('mrk')
  })
})
