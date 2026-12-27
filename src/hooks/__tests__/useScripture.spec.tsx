import * as React from 'react'
import { JSDOM } from 'jsdom'
import { fetchBibleBookCore } from '../../utils'
import { useScripture } from '../useScripture'

jest.mock('../../utils', () => ({
  ...jest.requireActual('../../utils'),
  fetchBibleBookCore: jest.fn(),
}))

const fetchMock: any = fetchBibleBookCore

let ReactDOM
let act
let container
let current // latest value returned by hook
let requests // fetches in order, each can be finished by the test

function link(projectId, ref = 'master') {
  return `ru_gl/ru/${projectId}/${ref}`
}

function TestComponent(props) {
  current = useScripture(props)
  return null
}

function render(projectId, { bookId = 'tit', readyForFetch = true } = {}) {
  const props = {
    config: { server: 'https://git.door43.org' },
    readyForFetch,
    reference: {
      bookId,
      chapter: 1,
      verse: 1,
    },
    resource: {
      owner: 'ru_gl',
      languageId: 'ru',
      projectId,
      ref: 'master',
    },
    resourceLink: link(projectId),
    wholeBook: true,
  }

  act(() => {
    ReactDOM.render(<TestComponent {...props} />, container)
  })
}

async function finish(index, { bookId = 'tit', ref = 'master' } = {}) {
  const { fetchParams, resolve } = requests[index]

  await act(async () => {
    resolve({
      bibleUsfm: fetchParams.resourceLink,
      bookObjects: { chapters: {} },
      manifest: {},
      name: `57-${bookId.toUpperCase()}.usfm`,
      sha: `sha-${index}`,
      url: `https://git.door43.org/api/v1/repos/x/contents/57-TIT.usfm?ref=${ref}`,
    })
  })
}

function fetchedLinks() {
  return requests.map(({ fetchParams }) => fetchParams.resourceLink)
}

beforeAll(() => {
  const { window } = new JSDOM('<!doctype html><body></body>')
  // @ts-ignore
  global.window = window
  global.document = window.document
  // load after there is a DOM
  ReactDOM = require('react-dom')
  act = require('react-dom/test-utils').act
})

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {})
  requests = []
  fetchMock.mockImplementation(fetchParams => new Promise(resolve => {
    requests.push({ fetchParams, resolve })
  }))
  container = document.createElement('div')
})

afterEach(() => {
  act(() => {
    ReactDOM.unmountComponentAtNode(container)
  })
  jest.restoreAllMocks()
})

describe('useScripture fetching', () => {
  it('should wait for readyForFetch', () => {
    render('glt', { readyForFetch: false })
    expect(fetchedLinks()).toEqual([])
    render('glt')
    expect(fetchedLinks()).toEqual([link('glt')])
  })

  it('should fetch again when resource id changes after loading', async () => {
    render('glt')
    await finish(0)
    expect(current.bibleUsfm).toEqual(link('glt'))

    render('rlob')
    expect(fetchedLinks()).toEqual([link('glt'), link('rlob')])
    await finish(1)
    expect(current.bibleUsfm).toEqual(link('rlob'))
  })

  it('should not fetch again when nothing changed', async () => {
    render('glt')
    render('glt')
    await finish(0)
    render('glt')
    expect(fetchedLinks()).toEqual([link('glt')])
  })

  it('should only run the latest request when resource id changes while loading', async () => {
    render('glt')
    render('abc')
    render('rlob')
    expect(fetchedLinks()).toEqual([link('glt')])

    await finish(0)
    expect(current.bibleUsfm).toBeNull() // replaced response is not shown
    expect(fetchedLinks()).toEqual([link('glt'), link('rlob')])

    await finish(1)
    expect(current.bibleUsfm).toEqual(link('rlob'))
  })

  it('should run the waiting request when current fetch fails', async () => {
    render('glt')
    render('rlob')
    await act(async () => {
      requests[0].resolve({ error: 'loading resource manifest' })
    })
    await finish(1)
    expect(current.bibleUsfm).toEqual(link('rlob'))
  })

  it('should drop the waiting request when changed back to what is loading', async () => {
    render('glt')
    render('rlob')
    render('glt')
    await finish(0)
    expect(fetchedLinks()).toEqual([link('glt')])
    expect(current.bibleUsfm).toEqual(link('glt'))
  })

  it('should load the new book when book changes while loading', async () => {
    render('glt')
    render('glt', { bookId: 'jas' })
    await finish(0)
    await finish(1, { bookId: 'jas' })
    expect(current.fetchedBook).toEqual('jas')
  })

  it('should still be able to fetch after a response is rejected', async () => {
    render('glt')
    await finish(0, { ref: 'other-branch' })
    expect(current.bibleUsfm).toBeNull()

    render('rlob')
    await finish(1)
    expect(current.bibleUsfm).toEqual(link('rlob'))
  })

  it('should reload the current resource when called from an old render', async () => {
    render('glt')
    await finish(0)
    const oldReload = current.reloadResource
    render('rlob')
    await finish(1)

    act(() => oldReload())
    expect(fetchedLinks()[2]).toEqual(link('rlob'))
    await finish(2)
  })

  it('should not run the waiting request after unmount', async () => {
    render('glt')
    render('rlob')
    act(() => {
      ReactDOM.unmountComponentAtNode(container)
    })
    jest.spyOn(console, 'error').mockImplementation(() => {}) // React 17 warns about state updates after unmount
    await finish(0)
    expect(fetchedLinks()).toEqual([link('glt')])
  })
})
