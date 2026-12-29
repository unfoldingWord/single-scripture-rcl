import { AlignmentHelpers, migrateOriginalLanguageHelpers } from 'word-aligner-rcl'
import { VerseObjectsType } from '../types'

/** message for the UI to translate: localize(translate, key, params) */
export interface AlignmentProblem {
  key: string;
  params: { [name: string]: string | number };
}

const NO_PROBLEMS: AlignmentProblem[] = []

/** the same normalization word-aligner-rcl uses to match aligned words with original words */
function normalizeWord(word: string): string {
  return (word || '').normalize('NFKC').toLowerCase().replace(/\u2019$/, '\u02BC')
}

/**
 * Find target words aligned to original words that don't match the original-language verse: the word isn't in
 * the verse, or its occurrence or number of occurrences is wrong. Unaligned words are not problems.
 * Call it before migrateTargetAlignmentsToOriginal(), which silently drops these alignments.
 * @param {string} targetVerseUSFM - verse with alignments
 * @param {VerseObjectsType} originalVerseObjects
 * @returns {AlignmentProblem[]} empty if there are none, or if it can't be checked
 */
export function getAlignmentProblems(targetVerseUSFM: string, originalVerseObjects: VerseObjectsType): AlignmentProblem[] {
  if (!targetVerseUSFM || !originalVerseObjects?.length) {
    return NO_PROBLEMS
  }

  let alignments

  try {
    alignments = AlignmentHelpers.extractAlignmentsFromTargetVerse(targetVerseUSFM, originalVerseObjects)?.alignments
  } catch (e) {
    console.warn(`getAlignmentProblems() - could not get alignments`, e)
  }

  const problems: AlignmentProblem[] = []
  let originalWords: string[] = null

  for (const { sourceNgram, targetNgram } of (alignments || [])) {
    if (!targetNgram?.length) {
      continue
    }

    for (const source of (sourceNgram || [])) {
      if (!source.unmatched) {
        continue
      }

      if (!originalWords) {
        originalWords = migrateOriginalLanguageHelpers.getOriginalLanguageListForVerseData(originalVerseObjects)
          .map(({ word }) => normalizeWord(word))
      }

      const count = originalWords.filter(word => word === normalizeWord(source.text)).length
      const target = targetNgram.map(({ text }) => text).join(' ')

      if (!count) {
        problems.push({ key: 'check.alignment_not_in_verse', params: { target, word: source.text } })
      } else {
        problems.push({
          key: `check.alignment_occurrence_${count === 1 ? 'one' : 'many'}`,
          params: {
            target,
            word: source.text,
            occurrence: source.occurrence,
            occurrences: source.occurrences,
            count,
          },
        })
      }
    }
  }

  return problems.length ? problems : NO_PROBLEMS
}
