import type { TFunction } from 'i18next'
import { ApiError } from '../../api/problem-detail'
import type { RulePreviewOccurrence } from '../../api/types'

type Operation = 'networks' | 'harvests' | 'record' | 'xml' | 'run'

export function rulePanelError(t: TFunction, error: Error, operation: Operation) {
  const fallback = 'configurationEditor.ruleErrors.' + operation
  if (!(error instanceof ApiError)) return t(fallback)
  if (error.status === 401) return t('configurationEditor.ruleErrors.signIn')
  if (error.status === 403) return t('ui.forbiddenHelp')
  return t(['configurationEditor.ruleErrors.' + error.problem.code, fallback])
}

export function occurrenceText(t: TFunction, occurrence: RulePreviewOccurrence) {
  // A metadata value may literally be "no_occurrences_found" or "ERROR".
  // Only messages identified by the engine are translation keys.
  if (!occurrence.diagnostic) return occurrence.receivedValue ?? t('configurationEditor.preview.empty')
  if (occurrence.diagnostic === 'NO_OCCURRENCES') return t('ui.missingField')
  if (occurrence.diagnostic === 'NULL_VALUE' || occurrence.diagnostic === 'EMPTY_VALUE') {
    return t('configurationEditor.preview.empty')
  }
  return t('configurationEditor.diagnostics.' + occurrence.diagnostic, {
    defaultValue: occurrence.receivedValue ?? occurrence.diagnostic,
  })
}
