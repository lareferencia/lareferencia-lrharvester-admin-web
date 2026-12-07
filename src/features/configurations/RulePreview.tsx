import { SelectionPreview } from './OccurrenceSelector'
import type { ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import ExpandMore from '@mui/icons-material/ExpandMore'
import { Accordion, AccordionDetails, AccordionSummary, Alert, Button, Stack, Typography } from '@mui/material'
import { useTranslation } from 'react-i18next'
import type { ApiClient } from '../../api/client'
import { rulePanelError } from './rule-panel-messages'
import type { RuleCapabilities, RulePreviewRequest } from '../../api/types'
import { XmlDiff } from './XmlDiff'
import { XmlCode } from '../diagnostics/XmlCode'
import { TransformationPreviewResult } from './TransformationPreviewResult'
import { ValidationPreviewResult } from './ValidationPreviewResult'
import { XPathConditionPreview } from './XPathConditionPreview'

type Props = {
  client: ApiClient
  kind: 'validator' | 'transformer'
  snapshot: number
  xml: string
  request: RulePreviewRequest
  capabilities?: RuleCapabilities
  draftError?: string
}
const prefix = 'configurationEditor.preview.'

export function RulePreview({ client, kind, snapshot, xml, request, capabilities, draftError }: Props) {
  const { t } = useTranslation()
  const preview = useMutation({
    mutationFn: (draft: RulePreviewRequest) => client.previewRule(snapshot, draft),
  })
  // Keep the response attached to the draft that was submitted, including edits made in flight.
  const stale = preview.variables && JSON.stringify(preview.variables) !== JSON.stringify(request)
  const result = stale || draftError ? undefined : preview.data
  const transformed = result && 'xml' in result ? result : undefined
  const error = preview.error
  return <Stack spacing={1.5} sx={{ borderTop: 1, borderColor: 'divider', pt: 2 }}>
    <Typography component="h4" variant="subtitle1">{t(prefix + 'runStep')}</Typography>
    {kind === 'transformer' && <Typography variant="body2" color="text.secondary">{t(prefix + 'transformHelp')}</Typography>}
    {(capabilities?.occurrenceSelector || capabilities?.elementSelector) &&
      <SelectionPreview client={client} snapshot={snapshot} request={request} elementSelector={capabilities.elementSelector} />}
    {capabilities?.xpathAssertion && <XPathConditionPreview client={client} snapshot={snapshot} request={request} />}
    <Button variant="contained" disabled={preview.isPending || !request.typeId || Boolean(draftError)} onClick={() => preview.mutate(request)}>
      {t(prefix + (kind === 'validator' ? 'validate' : 'transform'))}
    </Button>
    {draftError && <Alert severity="warning">{draftError}</Alert>}
    {!draftError && stale && <Alert severity="info">{t(prefix + 'stale')}</Alert>}
    {!draftError && !stale && error && <Alert severity="error">{rulePanelError(t, error, 'run')}</Alert>}
    {result && 'valid' in result && <ValidationPreviewResult fieldValues={Boolean(capabilities?.individualValues)} result={result} request={request} />}
    {transformed && <TransformationPreviewResult xml={xml} result={transformed} identifier={request.identifier} />}
    {transformed?.xmlChanged && <PreviewDisclosure label={t(prefix + 'viewDiff')}>
      <XmlDiff original={xml} transformed={transformed.xml} />
    </PreviewDisclosure>}
    <PreviewDisclosure label={t(prefix + (kind === 'validator' ? 'viewXml' : 'input'))}>
      <XmlCode xml={xml} search="" />
    </PreviewDisclosure>
    {transformed && <PreviewDisclosure label={t(prefix + 'output')}>
      <XmlCode xml={transformed.xml} search="" />
    </PreviewDisclosure>}
  </Stack>
}

function PreviewDisclosure({ label, children }: { label: string; children: ReactNode }) {
  return <Accordion disableGutters slotProps={{ transition: { unmountOnExit: true } }}>
    <AccordionSummary expandIcon={<ExpandMore />}>{label}</AccordionSummary>
    <AccordionDetails>{children}</AccordionDetails>
  </Accordion>
}
