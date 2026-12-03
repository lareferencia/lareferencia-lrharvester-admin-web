import { Alert, Stack, Typography } from '@mui/material'
import { useTranslation } from 'react-i18next'
import type { RulePreviewRequest, RulePreviewResult, XPathEvaluation } from '../../api/types'
import { EvaluationDetails, OccurrenceList } from './EvaluationDetails'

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

export function ValidationPreviewResult({ result, request, fieldValues }: {
  fieldValues: boolean
  result: ValidationResult
  request: RulePreviewRequest
}) {
  const { t } = useTranslation()
  const applicable = result.applicable !== false
  const entries = result.occurrences
  const values = entries.filter(entry => entry.diagnostic !== 'NO_OCCURRENCES')
  const hasMissingField = values.length < entries.length
  const criterion = fieldValues
    ? t(prefix + 'criterion.' + (request.quantifier ?? 'ONE_OR_MORE'), { defaultValue: '' }) : ''
  return <Stack spacing={1}>
    <Alert severity={!applicable ? 'info' : result.valid ? 'success' : 'warning'}>
      {applicable ? t(prefix + (result.valid ? 'passes' : 'fails')) : t('configurationEditor.xpath.notApplicable')}
    </Alert>
    {applicable && result.explanation && <EvaluationDetails step={result.explanation} occurrences={entries} />}
    {result.xpath && <XPathDetails evaluation={result.xpath} applicable={applicable} request={request} />}
    {applicable && !result.xpath && !result.explanation && <>
      {hasMissingField && <Typography>{t(prefix + (values.length ? 'missingField' : 'noValues'))}</Typography>}
      {fieldValues && values.length > 0 && <Typography>
        {t(prefix + 'valueSummary', { total: values.length, valid: values.filter(entry => entry.valid).length })}
      </Typography>}
      {criterion && <Typography variant="body2">{criterion}</Typography>}
      <OccurrenceList entries={values} includeDiagnostics={fieldValues} />
    </>}
  </Stack>
}
