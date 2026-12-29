/// <reference types="jest" />
import {
  migrateOriginalLanguageHelpers,
  UsfmFileConversionHelpers,
  usfmHelpers,
} from 'word-aligner-rcl'
import { getAlignmentProblems } from '../alignmentProblems'
import { DEFAULT_TEXT, localize } from '../localize'

const word = (text, x = 1, n = 1) => `\\w ${text}|x-occurrence="${x}" x-occurrences="${n}"\\w*`
const aligned = (orig, target, x = 1, n = 1) =>
  `\\zaln-s |x-strong="G1" x-lemma="${orig}" x-morph="Gr,N" x-occurrence="${x}" x-occurrences="${n}" x-content="${orig}"\\*${target}\\zaln-e\\*`
const original = (...words) =>
  usfmHelpers.usfmVerseToJson(words.map(w => `\\w ${w}|lemma="${w}" strong="G1" x-morph="Gr,N"\\w*`).join(' '))

const verse = original('Παῦλος', 'δοῦλος', 'Θεοῦ')
const good = `${aligned('Παῦλος', word('Paul'))} ${aligned('δοῦλος', word('servant'))} ${aligned('Θεοῦ', word('God'))}`

describe('getAlignmentProblems', () => {
  it('finds none when every alignment matches', () => {
    expect(getAlignmentProblems(good, verse)).toEqual([])
  })

  it('finds a word that is not in the verse, in place of a real one or extra', () => {
    const problem = { key: 'check.alignment_not_in_verse', params: { target: 'Lord', word: 'Κυρίου' } }
    const wrong = `${aligned('Παῦλος', word('Paul'))} ${aligned('δοῦλος', word('servant'))} ${aligned('Κυρίου', word('Lord'))}`
    expect(getAlignmentProblems(wrong, verse)).toEqual([problem])
    expect(getAlignmentProblems(`${good} ${aligned('Κυρίου', word('Lord'))}`, verse)).toEqual([problem])
  })

  it('words a wrong occurrence differently', () => {
    const wrongTotal = good.replace('x-occurrences="1" x-content="Παῦλος"', 'x-occurrences="2" x-content="Παῦλος"')
    expect(getAlignmentProblems(wrongTotal, verse)).toEqual([{
      key: 'check.alignment_occurrence_one',
      params: { target: 'Paul', word: 'Παῦλος', occurrence: 1, occurrences: 2, count: 1 },
    }])

    const twice = original('καὶ', 'Θεοῦ', 'καὶ')
    expect(getAlignmentProblems(aligned('καὶ', word('and'), 3, 3), twice)).toEqual([{
      key: 'check.alignment_occurrence_many',
      params: { target: 'and', word: 'καὶ', occurrence: 3, occurrences: 3, count: 2 },
    }])
  })

  it('says when a word is the read form (Qere) in a footnote', () => {
    const withFootnote = (label) => usfmHelpers.usfmVerseToJson(
      `\\w מידע|lemma="יָדַע" strong="H3045"\\w*\n\\f + \\ft ${label} \\+w מוֹדַ֣ע|lemma="יָדַע" strong="H4129"\\+w*\\f*\n`)
    const usfm = aligned('מוֹדַ֣ע', word('relative'))
    const keys = label => getAlignmentProblems(usfm, withFootnote(label)).map(({ key }) => key)
    expect(keys('Q')).toEqual(['check.alignment_read_form'])
    expect(keys('Or perhaps')).toEqual(['check.alignment_not_in_verse'])
  })

  it('finds exactly the alignments that opening the aligner drops', () => {
    const { migrateTargetAlignmentsToOriginal } = migrateOriginalLanguageHelpers
    const migrate = usfm => UsfmFileConversionHelpers.convertVerseDataToUSFM(
      migrateTargetAlignmentsToOriginal(usfmHelpers.usfmVerseToJson(usfm), verse))
    const alignedWords = usfm => (usfm.match(/x-content="[^"]+"/g) || []).length
    const wrongTotal = aligned('Παῦλος', word('Paul'), 1, 2)
    const usfm = `${wrongTotal} ${aligned('δοῦλος', word('servant'))} ${aligned('Κυρίου', word('Lord'))}`
    const migrated = migrate(usfm)
    expect(getAlignmentProblems(usfm, verse).length).toEqual(2)
    expect(alignedWords(usfm) - alignedWords(migrated)).toEqual(2)
    expect(migrated).toContain('\\w Lord|') // the text stays
    expect(getAlignmentProblems(migrated, verse)).toEqual([])
    expect(alignedWords(migrate(good))).toEqual(3)
  })

  it('ignores case differences and unaligned words', () => {
    expect(getAlignmentProblems(good.replace('x-content="Θεοῦ"', 'x-content="θεοῦ"'), verse)).toEqual([])
    expect(getAlignmentProblems(`${aligned('Παῦλος', word('Paul'))} ${word('servant')}`, verse)).toEqual([])
  })

  it('checks a verse span against all its verses', () => {
    const span = [...original('Παῦλος'), ...original('δοῦλος', 'Θεοῦ')]
    expect(getAlignmentProblems(good, span)).toEqual([])
  })

  it('finds none when it cannot check', () => {
    expect(getAlignmentProblems(null, verse)).toEqual([])
    expect(getAlignmentProblems(good, [])).toEqual([])
    expect(getAlignmentProblems(good, null)).toEqual([])
  })
})

describe('localize', () => {
  it('uses translate, and English when there is none', () => {
    const params = { reference: '1:2' }
    expect(localize((key, p) => `${key}/${p.reference}`, 'validation.problems_title', params)).toEqual('validation.problems_title/1:2')
    expect(localize(key => key, 'validation.problems_title', params)).toEqual('Problems found in 1:2')
    expect(localize(undefined, 'card.save')).toEqual('Save')
  })

  it('has English text for every problem', () => {
    ['not_in_verse', 'read_form', 'occurrence_one', 'occurrence_many'].forEach(name =>
      expect(DEFAULT_TEXT[`check.alignment_${name}`]).toBeTruthy())
  })
})
