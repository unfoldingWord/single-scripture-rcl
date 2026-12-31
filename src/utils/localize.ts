type Params = { [name: string]: string | number }
type Translate = (key: string, params?: Params) => string

/** English text for the localization keys used here, for apps that don't pass a `translate` function or don't have the key */
export const DEFAULT_TEXT: { [key: string]: string } = {
  'alignment.valid': 'Alignment is Valid',
  'alignment.invalid': 'Alignment is Invalid',
  'card.chapter_view': 'Show whole chapter',
  'card.go_to_verse': 'Go to {{reference}}',
  'card.markdown': 'Markdown',
  'card.minimize': 'Minimize',
  'card.preview': 'Preview',
  'card.read_only_default': 'Read-only: default branch ({{branch}})',
  'card.read_only_ref': 'Read-only: {{branch}}',
  'card.remove': 'Remove Resource Card',
  'card.save': 'Save',
  'card.saved': 'Saved',
  'card.verse_view': 'Show only the current verse',
  'check.alignment_not_in_verse': '"{{target}}" is aligned to "{{word}}", which is not in the original-language verse',
  'check.alignment_read_form': '"{{target}}" is aligned to "{{word}}", the read form (Qere) in a footnote, not the verse text',
  'check.alignment_occurrence_one': '"{{target}}" is aligned to "{{word}}" (occurrence {{occurrence}} of {{occurrences}}), but the original-language verse has it only once',
  'check.alignment_occurrence_many': '"{{target}}" is aligned to "{{word}}" (occurrence {{occurrence}} of {{occurrences}}), but the original-language verse has it {{count}} times',
  'validation.aligner_title': 'Alignments to redo in {{reference}}',
  'validation.aligner_description': "These alignments don't match the original-language verse, so the aligner will remove them and you will need to align the words again. The verse doesn't change unless you save.",
  'validation.aligner_open': 'Open aligner',
  'validation.cancel': 'Cancel',
  'validation.removed_title': 'Alignments removed in {{reference}}',
  'validation.removed_description': "These alignments didn't match the original-language verse, so they were removed when the text was edited. The words need to be aligned again.",
  'validation.removed_alignment': '"{{target}}" was aligned to "{{word}}"',
  'validation.close': 'Close',
  'validation.problems_one': '1 problem found in this verse',
  'validation.problems_many': '{{count}} problems found in this verse',
  'validation.problems_title': 'Problems found in {{reference}}',
}

/**
 * translate a key, falling back to English
 * @param {function} translate - optional; returns the key itself if it has no translation
 * @param {string} key
 * @param {object} params - values for the {{placeholders}}
 */
export function localize(translate: Translate | null | undefined, key: string, params: Params = {}): string {
  const text = translate?.(key, params)

  if (text && text !== key) {
    return text
  }
  return Object.keys(params).reduce(
    (result, name) => result.split(`{{${name}}}`).join(String(params[name])),
    DEFAULT_TEXT[key] || key
  )
}
