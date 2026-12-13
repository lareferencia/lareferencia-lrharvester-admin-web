import type { TFunction } from 'i18next'
import { ApiError } from '../../api/problem-detail'
import type { RulePreviewOccurrence } from '../../api/types'

type Operation = 'networks' | 'harvests' | 'record' | 'xml' | 'run'

export function ruleConfigurationError(t: TFunction, error: Error) {
  if (!(error instanceof ApiError) || !error.problem.code) return undefined
  if (!error.problem.code.startsWith('XPATH_')) {
    if (!error.problem.field) return undefined
    return t('configurationEditor.ruleErrors.' + error.problem.code, {
      ...error.problem.parameters, defaultValue: error.message,
    })
  }
  if (error.problem.code === 'XPATH_CONDITION_REQUIRED') return t('configurationEditor.xpath.form.conditionRequired')
  const field = t(`configurationEditor.xpath.fields.${error.problem.field}`, { defaultValue: 'XPath' })
  return t([`configurationEditor.xpath.errors.${error.problem.code}`, 'configurationEditor.ruleErrors.run'], { field })
}

export function rulePanelError(t: TFunction, error: Error, operation: Operation) {
  const fallback = 'configurationEditor.ruleErrors.' + operation
  if (!(error instanceof ApiError)) return t(fallback)
  if (error.status === 401) return t('configurationEditor.ruleErrors.signIn')
  if (error.status === 403) return t('ui.forbiddenHelp')
  return ruleConfigurationError(t, error) ?? t(['configurationEditor.ruleErrors.' + error.problem.code, fallback])
}

export function occurrenceText(t: TFunction, occurrence: RulePreviewOccurrence) {
  // A metadata value may literally be "no_occurrences_found" or "ERROR".
  // Only messages identified by the engine are translation keys.
  if (!occurrence.diagnostic) return occurrence.receivedValue || t('configurationEditor.preview.empty')
  if (occurrence.diagnostic === 'NO_OCCURRENCES') return t('ui.missingField')
  if (occurrence.diagnostic === 'NULL_VALUE' || occurrence.diagnostic === 'EMPTY_VALUE') {
    return t('configurationEditor.preview.empty')
  }
  return t('configurationEditor.diagnostics.' + occurrence.diagnostic, {
    defaultValue: occurrence.receivedValue ?? occurrence.diagnostic,
  })
}
