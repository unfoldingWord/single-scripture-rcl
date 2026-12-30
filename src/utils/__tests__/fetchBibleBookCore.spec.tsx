/// <reference types="jest" />
import 'regenerator-runtime/runtime'
import { core } from 'scripture-resources-rcl'
import { fetchBibleBookCore } from '../ScriptureSettings'

jest.mock('scripture-resources-rcl', () => {
  const actual = jest.requireActual('scripture-resources-rcl')
  return { ...actual, core: { ...actual.core, resourceFromResourceLink: jest.fn() } }
})

const manifest = { dublin_core: { title: 'Literal Text', version: '88' } }
// @ts-ignore
const loadResource: jest.Mock = core.resourceFromResourceLink
// @ts-ignore
const fetchBook = (): any => fetchBibleBookCore({ resourceLink: 'org/en/ult/master', reference: { bookId: 'mat' } })

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {})
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  jest.spyOn(console, 'error').mockImplementation(() => {})
})

describe('fetchBibleBookCore errors', () => {
  it('keeps the manifest when the book is not listed in it', async () => {
    loadResource.mockResolvedValue({ manifest, project: undefined })
    const results = await fetchBook()
    expect(results.error).toBeTruthy()
    expect(results.manifest).toEqual(manifest)
  })

  it('keeps the manifest when the file of a listed book is missing', async () => {
    loadResource.mockResolvedValue({ manifest, project: { file: async () => ({ status: 404 }) } })
    const results = await fetchBook()
    expect(results.error).toBeTruthy()
    expect(results.manifest).toEqual(manifest)
  })

  it('has no manifest when the manifest did not load', async () => {
    loadResource.mockResolvedValue({ manifestHttpResponse: null })
    const results = await fetchBook()
    expect(results.error).toBeTruthy()
    expect(results.manifest).toBeFalsy()
  })

  it('has no manifest when the book request fails for another reason', async () => {
    loadResource.mockResolvedValue({ manifest, project: { file: async () => { throw new Error('Network Error') } } })
    const results = await fetchBook()
    expect(results.error).toBeTruthy()
    expect(results.manifest).toBeFalsy()
  })
})
