import { SelectionPreview } from './OccurrenceSelector'
import { occurrenceRuleTypes } from './xoai-selector'
import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Alert, Button, ButtonGroup, Stack, Typography } from '@mui/material'
import { useTranslation } from 'react-i18next'
import type { ApiClient } from '../../api/client'
import { occurrenceText, rulePanelError } from './rule-panel-messages'
import type { RulePreviewRequest, XPathEvaluation } from '../../api/types'
import { XmlCode } from '../diagnostics/XmlCode'
import { XPathConditionPreview } from './XPathConditionPreview'

type Props = {
  client: ApiClient
  kind: 'validator' | 'transformer'
  snapshot: number
  xml: string
  request: RulePreviewRequest
  draftError?: string
}
const prefix = 'configurationEditor.preview.'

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

export function RulePreview({ client, kind, snapshot, xml, request, draftError }: Props) {
  const { t } = useTranslation()
  const [showOutput, setShowOutput] = useState(false)
  const preview = useMutation({
    mutationFn: (draft: RulePreviewRequest) => client.previewRule(snapshot, draft),
    onSuccess: () => setShowOutput(true),
  })
  // Keep the response attached to the draft that was submitted, including edits made in flight.
  const stale = preview.variables && JSON.stringify(preview.variables) !== JSON.stringify(request)
  const result = stale || draftError ? undefined : preview.data
  const transformed = result && 'xml' in result ? result : undefined
  const error = preview.error
  return <Stack spacing={1.5} sx={{ borderTop: 1, borderColor: 'divider', pt: 2 }}>
    <Typography component="h4" variant="subtitle1">{t(prefix + 'runStep')}</Typography>
    {kind === 'transformer' && <Typography variant="body2" color="text.secondary">{t(prefix + 'transformHelp')}</Typography>}
    {occurrenceRuleTypes.has(request.typeId) && <SelectionPreview client={client} snapshot={snapshot} request={request} />}
    {kind === 'validator' && <XPathConditionPreview client={client} snapshot={snapshot} request={request} />}
    <Button variant="contained" disabled={preview.isPending || !request.typeId || Boolean(draftError)} onClick={() => preview.mutate(request)}>
      {t(prefix + (kind === 'validator' ? 'validate' : 'transform'))}
    </Button>
    {draftError && <Alert severity="warning">{draftError}</Alert>}
    {!draftError && stale && <Alert severity="info">{t(prefix + 'stale')}</Alert>}
    {!draftError && !stale && error && <Alert severity="error">{rulePanelError(t, error, 'run')}</Alert>}
    {result && 'valid' in result && <>
      <Alert severity={result.applicable === false ? 'info' : result.valid ? 'success' : 'warning'}>
        {result.applicable === false ? t('configurationEditor.xpath.notApplicable') : t(prefix + (result.valid ? 'passes' : 'fails'))}
      </Alert>
      {result.xpath && <XPathDetails evaluation={result.xpath} applicable={result.applicable !== false} request={request} />}
      {!result.xpath && result.occurrences.length > 0 && <ul>{result.occurrences.map((entry, index) =>
        <li key={index}>{t(prefix + (entry.valid ? 'passes' : 'fails'))} · {occurrenceText(t, entry)}</li>)}</ul>}
    </>}
    {transformed && <>
      <Alert severity="info">{t(prefix + (transformed.xmlChanged ? 'changed' : 'unchanged'))}</Alert>
      {transformed.identifier !== request.identifier && <Typography>{t(prefix + 'identifier')} · {transformed.identifier}</Typography>}
      <ButtonGroup size="small">
        <Button aria-pressed={!showOutput} onClick={() => setShowOutput(false)}>{t(prefix + 'input')}</Button>
        <Button aria-pressed={showOutput} onClick={() => setShowOutput(true)}>{t(prefix + 'output')}</Button>
      </ButtonGroup>
    </>}
    <XmlCode xml={transformed && showOutput ? transformed.xml : xml} search="" />
  </Stack>
}
