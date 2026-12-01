import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Alert, Button, ButtonGroup, Stack, Typography } from '@mui/material'
import { useTranslation } from 'react-i18next'
import type { ApiClient } from '../../api/client'
import { occurrenceText, rulePanelError } from './rule-panel-messages'
import type { RulePreviewRequest } from '../../api/types'
import { XmlCode } from '../diagnostics/XmlCode'

type Props = {
  client: ApiClient
  kind: 'validator' | 'transformer'
  snapshot: number
  xml: string
  request: RulePreviewRequest
}
const prefix = 'configurationEditor.preview.'

export function RulePreview({ client, kind, snapshot, xml, request }: Props) {
  const { t } = useTranslation()
  const [showOutput, setShowOutput] = useState(false)
  const preview = useMutation({
    mutationFn: (draft: RulePreviewRequest) => client.previewRule(snapshot, draft),
    onSuccess: () => setShowOutput(true),
  })
  // Keep the response attached to the draft that was submitted, including edits made in flight.
  const stale = preview.variables && JSON.stringify(preview.variables) !== JSON.stringify(request)
  const result = stale ? undefined : preview.data
  const transformed = result && 'xml' in result ? result : undefined
  const error = preview.error
  return <Stack spacing={1.5} sx={{ borderTop: 1, borderColor: 'divider', pt: 2 }}>
    <Typography component="h4" variant="subtitle1">{t(prefix + 'runStep')}</Typography>
    {kind === 'transformer' && <Typography variant="body2" color="text.secondary">{t(prefix + 'transformHelp')}</Typography>}
    <Button variant="contained" disabled={preview.isPending || !request.typeId} onClick={() => preview.mutate(request)}>
      {t(prefix + (kind === 'validator' ? 'validate' : 'transform'))}
    </Button>
    {stale && <Alert severity="info">{t(prefix + 'stale')}</Alert>}
    {!stale && error && <Alert severity="error">{rulePanelError(t, error, 'run')}</Alert>}
    {result && 'valid' in result && <>
      <Alert severity={result.valid ? 'success' : 'warning'}>{t(prefix + (result.valid ? 'passes' : 'fails'))}</Alert>
      {result.occurrences.length > 0 && <ul>{result.occurrences.map((entry, index) =>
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
