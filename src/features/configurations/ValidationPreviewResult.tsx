import { Alert, Stack, Typography } from '@mui/material'
import { useTranslation } from 'react-i18next'
import type { RulePreviewRequest, RulePreviewResult, XPathEvaluation } from '../../api/types'
import { occurrenceText } from './rule-panel-messages'
import { occurrenceRuleTypes } from './xoai-selector'

const prefix = 'configurationEditor.preview.'
type ValidationResult = Extract<RulePreviewResult, { valid: boolean }>

function XPathDetails({ evaluation, applicable, request }: {
  evaluation: XPathEvaluation
  applicable: boolean
  request: RulePreviewRequest
}) {
  const { t } = useTranslation()
  const key = 'configurationEditor.xpath.'
  const bool = (value: boolean) => t(key + (value ? 'true' : 'false'))
  const countKeys = request.configuration.mode === 'NODE_COUNT'
    ? [key + 'expectation.' + (request.quantifier ?? 'ONE_OR_MORE'), key + 'nodeCount']
    : [key + 'nodeCount']
  return <Stack spacing={0.5}>
    {evaluation.condition != null && <Typography>{t(key + 'conditionResult', { value: bool(evaluation.condition) })}</Typography>}
    {applicable && evaluation.booleanValue != null && <Typography>{t(key + 'booleanResult', { value: bool(evaluation.booleanValue) })}</Typography>}
    {applicable && evaluation.nodeCount != null && <Typography>{t(countKeys, { count: evaluation.nodeCount })}</Typography>}
    {applicable && evaluation.sample.length > 0 && <>
      <Typography variant="caption">{t(key + 'sample', { count: evaluation.sample.length })}</Typography>
      <ul>{evaluation.sample.map((value, index) => <li key={index}>{value || t(prefix + 'empty')}</li>)}</ul>
    </>}
  </Stack>
}

// Field-content validators report one entry per selected value. Other validators
// may report a whole vocabulary or several expression operands in a single entry.
function reportsIndividualValues(typeId: string) {
  return occurrenceRuleTypes.has(typeId) || typeId.endsWith('-field-content-validator-rule')
    || typeId === 'validator--urlexist-field-validator-rule'
}

export function ValidationPreviewResult({ result, request }: {
  result: ValidationResult
  request: RulePreviewRequest
}) {
  const { t } = useTranslation()
  const applicable = result.applicable !== false
  const entries = result.occurrences
  const fieldValues = reportsIndividualValues(request.typeId)
  const values = entries.filter(entry => entry.diagnostic !== 'NO_OCCURRENCES')
  const hasMissingField = values.length < entries.length
  const criterion = fieldValues
    ? t(prefix + 'criterion.' + (request.quantifier ?? 'ONE_OR_MORE'), { defaultValue: '' }) : ''
  return <Stack spacing={1}>
    <Alert severity={!applicable ? 'info' : result.valid ? 'success' : 'warning'}>
      {applicable ? t(prefix + (result.valid ? 'passes' : 'fails')) : t('configurationEditor.xpath.notApplicable')}
    </Alert>
    {result.xpath && <XPathDetails evaluation={result.xpath} applicable={applicable} request={request} />}
    {applicable && !result.xpath && <>
      {hasMissingField && <Typography>{t(prefix + (values.length ? 'missingField' : 'noValues'))}</Typography>}
      {fieldValues && values.length > 0 && <Typography>
        {t(prefix + 'valueSummary', { total: values.length, valid: values.filter(entry => entry.valid).length })}
      </Typography>}
      {criterion && <Typography variant="body2">{criterion}</Typography>}
      {values.length > 0 && <Stack component="ul" spacing={0.75} sx={{ m: 0, pl: 2.5 }}>
        {values.map((entry, index) => <Typography component="li" key={index} variant="body2" sx={{ overflowWrap: 'anywhere' }}>
          {occurrenceText(t, entry)}
          {(!entry.diagnostic || fieldValues) && <> · {t(prefix + (entry.valid ? 'accepted' : 'rejected'))}</>}
        </Typography>)}
      </Stack>}
    </>}
  </Stack>
}
