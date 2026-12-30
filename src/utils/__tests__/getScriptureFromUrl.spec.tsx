/// <reference types="jest" />
import 'regenerator-runtime/runtime'
import { get } from 'gitea-react-toolkit'
import { core } from 'scripture-resources-rcl'
import { getScriptureFromUrl } from '../getScriptureFromUrl'
import { getScriptureRepoUrl, getScriptureResourceSettings } from '../ScriptureSettings'

jest.mock('gitea-react-toolkit', () => ({ ...jest.requireActual('gitea-react-toolkit'), get: jest.fn() }))
jest.mock('scripture-resources-rcl', () => {
  const actual = jest.requireActual('scripture-resources-rcl')
  return { ...actual, core: { ...actual.core, resourceFromResourceLink: jest.fn() } }
})

const manifest = { dublin_core: { title: 'Literal Text', version: '88', subject: 'Aligned Bible' } }
const reference = { bookId: 'tit' }
// @ts-ignore
const loadResource: jest.Mock = core.resourceFromResourceLink

const load = url => getScriptureFromUrl(url, { reference })

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  // @ts-ignore
  get.mockReset().mockResolvedValue({ default_branch: 'master' })
  // the real parsing of the link, with the manifest in place of the request
  loadResource.mockReset().mockImplementation(async params => (
    { ...core.parseResourceLink(params), manifest }
  ))
})

afterEach(() => jest.restoreAllMocks())

describe('getScriptureFromUrl', () => {
  it.each([
    'https://git.door43.org/unfoldingWord/en_ult',
    '  https://git.door43.org/unfoldingWord/en_ult/ ',
    'https://git.door43.org/unfoldingWord/en_ult.git',
    'git@git.door43.org:unfoldingWord/en_ult.git',
    'https://door43.org/u/unfoldingWord/en_ult/',
  ])('loads %s', async url => {
    const { scripture, error } = await load(url)
    expect(error).toBeNull()
    expect(scripture).toMatchObject({
      server: 'https://git.door43.org',
      owner: 'unfoldingWord',
      languageId: 'en',
      resourceId: 'ult',
      ref: 'master',
      resourceLink: 'unfoldingWord/en/ult/master',
      title: 'Literal Text',
      isDefaultBranch: true,
    })
  })

  it('uses the branch or tag in the url', async () => {
    const tag = await load('https://qa.door43.org/unfoldingWord/en_ult/src/tag/v86')
    expect(tag.scripture).toMatchObject({ server: 'https://qa.door43.org', ref: 'v86', isDefaultBranch: false, resourceLink: 'unfoldingWord/en/ult/v86' })
    const branch = await load('https://git.door43.org/unfoldingWord/en_ult/src/branch/test/57-TIT.usfm')
    expect(branch.scripture).toMatchObject({ ref: 'test', isDefaultBranch: false, resourceLink: 'unfoldingWord/en/ult/test' })
    const master = await load('https://git.door43.org/unfoldingWord/en_ult/src/branch/master')
    expect(master.scripture).toMatchObject({ ref: 'master', isDefaultBranch: true })
  })

  it('uses the default branch of the repo when the url has none', async () => {
    // @ts-ignore
    get.mockResolvedValue({ default_branch: 'main' })
    const { scripture } = await load('git@git.door43.org:org/fr_glt.git')
    // @ts-ignore
    expect(get.mock.calls[0][0].url).toEqual('https://git.door43.org/api/v1/repos/org/fr_glt')
    expect(scripture).toMatchObject({ owner: 'org', languageId: 'fr', resourceId: 'glt', ref: 'main', isDefaultBranch: true })
  })

  it('falls back to master when the default branch is not available', async () => {
    // @ts-ignore
    get.mockRejectedValue(new Error('offline'))
    const { scripture } = await load('https://git.door43.org/org/fr_glt')
    expect(scripture).toMatchObject({ ref: 'master', isDefaultBranch: false })
  })

  it('returns an error instead of a scripture', async () => {
    expect(await load('en_ult')).toEqual({ scripture: null, error: 'Invalid URL!' })
    expect(await load('')).toEqual({ scripture: null, error: 'Invalid URL!' })
    loadResource.mockResolvedValue({ manifestHttpResponse: { status: 404 } })
    expect((await load('https://git.door43.org/org/fr_glt')).error).toEqual('Project not Found!')
    expect((await load('https://git.door43.org/org')).error).toEqual('Invalid Project URL!')
    loadResource.mockResolvedValue({ manifest: { dublin_core: { title: 'Notes', version: '1', subject: 'TSV Translation Notes' } } })
    expect((await load('https://git.door43.org/org/fr_tn')).error).toEqual('This link does not point to a scripture resource.')
    loadResource.mockResolvedValue({ manifest: { dublin_core: { subject: 'Bible' } } })
    expect((await load('https://git.door43.org/org/fr_glt')).error).toEqual('The manifest for this project is invalid!')
  })
})

describe('getScriptureRepoUrl', () => {
  const repoUrl = (settings, isNT = true, originalUrl = null) =>
    getScriptureRepoUrl(getScriptureResourceSettings('tit', settings, isNT, originalUrl, 'fr', 'org'), 'https://git.door43.org')

  it('gets the repo of default, original language and added scriptures', () => {
    expect(repoUrl({ resourceId: 'TARGET_LITERAL', owner: 'org', languageId: 'fr' })).toEqual('https://git.door43.org/org/fr_glt')
    expect(repoUrl({ resourceId: 'TARGET_SIMPLIFIED', owner: 'old', languageId: 'en' })).toEqual('https://git.door43.org/org/fr_gst')
    const original = { resourceId: 'ORIGINAL_SOURCE', owner: 'org', languageId: 'fr', originalLanguageOwner: 'unfoldingWord' }
    const apiUrl = 'https://qa.door43.org/api/v1/repos/unfoldingWord/el-x-koine_ugnt/contents?ref=v0.34'
    expect(repoUrl(original, true, apiUrl)).toEqual('https://qa.door43.org/unfoldingWord/el-x-koine_ugnt')
    expect(repoUrl(original, false)).toEqual('https://git.door43.org/unfoldingWord/hbo_uhb')
    expect(repoUrl({ resourceId: 'ult', owner: 'other', languageId: 'en', server: 'https://qa.door43.org' })).toEqual('https://qa.door43.org/other/en_ult')
  })

  it('is empty until the scripture is known', () => {
    expect(getScriptureRepoUrl(null)).toEqual('')
    expect(getScriptureRepoUrl({ owner: 'org' }, 'https://git.door43.org')).toEqual('')
  })
})
