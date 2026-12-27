import { MANIFEST_NOT_LOADED_ERROR } from 'translation-helps-rcl'
import {
  getRepoUrl,
  getResourceId,
  getResourceIdForResource,
  getResourceMessage,
  getScriptureResourceSettings,
} from '../ScriptureSettings'
import {
  ORIGINAL_SOURCE,
  TARGET_LITERAL,
  TARGET_SIMPLIFIED,
} from '../common'

const LITERAL = 0
const SIMPLIFIED = 1
const SERVER = 'https://git.door43.org'
const ruRelations = [
  { languageId: 'ru', resourceId: 'rlob' },
  { languageId: 'ru', resourceId: 'rsob' },
]
const enRelations = [
  { languageId: 'en', resourceId: 'lit' },
  { languageId: 'en', resourceId: 'sim' },
]

describe('getResourceId', () => {
  it.each([
    ['full relations', ruRelations, 'ru', 'rlob', 'rsob'],
    ['full English relations', enRelations, 'en', 'lit', 'sim'],
    ['literal relation only', ruRelations.slice(0, 1), 'ru', 'rlob', 'gst'],
    ['empty relations', [], 'ru', 'glt', 'gst'],
    ['null relations', null, 'ru', 'glt', 'gst'],
    ['null relations for English', null, 'en', 'ult', 'ust'],
    ['relations for another language', ruRelations, 'hi', 'glt', 'gst'],
    ['relations for another language for English', ruRelations, 'en', 'ult', 'ust'],
  ])('should handle %s', (_name, relations, languageId, literal, simplified) => {
    expect(getResourceId(LITERAL, relations, languageId)).toEqual(literal)
    expect(getResourceId(SIMPLIFIED, relations, languageId)).toEqual(simplified)
    expect(getResourceIdForResource(TARGET_LITERAL, relations, languageId)).toEqual(literal)
    expect(getResourceIdForResource(TARGET_SIMPLIFIED, relations, languageId)).toEqual(simplified)
  })
})

describe('getScriptureResourceSettings', () => {
  const settings = {
    owner: 'ru_gl',
    languageId: 'ru',
    ref: 'master',
    server: SERVER,
  }

  it.each([
    [TARGET_LITERAL, 'rlob'],
    [TARGET_SIMPLIFIED, 'rsob'],
  ])('should resolve %s from relations', (resourceId, expected) => {
    const result = getScriptureResourceSettings('tit', { ...settings, resourceId }, true, null, 'ru', 'ru_gl', ruRelations)

    expect(result.owner).toEqual('ru_gl')
    expect(result.languageId).toEqual('ru')
    expect(result.resourceId).toEqual(expected)
    expect(result.resourceLink).toEqual(`ru_gl/ru/${expected}/master`)
  })

  it('should use the settings language when there is no language over-ride', () => {
    const enSettings = {
      ...settings,
      owner: 'unfoldingWord',
      languageId: 'en',
      resourceId: TARGET_LITERAL,
    }
    const result = getScriptureResourceSettings('tit', enSettings, true)

    expect(result.resourceLink).toEqual('unfoldingWord/en/ult/master')
  })

  it('should ignore stale relations when language and owner are over-ridden', () => {
    const result = getScriptureResourceSettings('tit', { ...settings, resourceId: TARGET_LITERAL }, true, null, 'en', 'unfoldingWord', ruRelations)

    expect(result.resourceLink).toEqual('unfoldingWord/en/ult/master')
  })

  it.each([
    [true, 'ru_gl/el-x-koine/ugnt/master'],
    [false, 'ru_gl/hbo/uhb/master'],
  ])('should not apply relations to original source (isNewTestament=%s)', (isNewTestament, expected) => {
    const result = getScriptureResourceSettings('tit', { ...settings, resourceId: ORIGINAL_SOURCE }, isNewTestament, null, 'ru', 'ru_gl', ruRelations)

    expect(result.resourceLink).toEqual(expected)
  })

  it('should not change a specific resource', () => {
    const specific = {
      ...settings,
      resourceId: 'abc',
      resourceLink: 'ru_gl/ru/abc/master',
    }
    const result = getScriptureResourceSettings('tit', specific, true, null, 'ru', 'ru_gl', ruRelations)

    expect(result.resourceId).toEqual('abc')
    expect(result.resourceLink).toEqual('ru_gl/ru/abc/master')
  })
})

describe('resource error messages', () => {
  it.each([
    [TARGET_LITERAL, ruRelations, 'ru_rlob'],
    [TARGET_SIMPLIFIED, ruRelations, 'ru_rsob'],
    [TARGET_LITERAL, null, 'ru_glt'],
    [ORIGINAL_SOURCE, ruRelations, 'el-x-koine_ugnt'],
  ])('should name the correct repo for %s', (resourceId, relations, repo) => {
    const link = `ru_gl/ru/${resourceId}/master`
    const url = `${SERVER}/ru_gl/${repo}`

    expect(getRepoUrl(link, SERVER, true, relations)).toEqual(url)

    const message = getResourceMessage({ [MANIFEST_NOT_LOADED_ERROR]: true }, SERVER, link, true, relations)
    expect(message.endsWith(url)).toBeTruthy()
  })
})
