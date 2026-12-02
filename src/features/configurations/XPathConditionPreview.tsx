import { Alert, Button, Stack } from '@mui/material'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { ApiClient } from '../../api/client'
import type { ConditionPreviewRequest, RulePreviewRequest } from '../../api/types'
import { xpathConditionDraft } from './editor-rules'
import { rulePanelError } from './rule-panel-messages'

type Props = { client: ApiClient; snapshot: number; request: RulePreviewRequest }

export function XPathConditionPreview({ client, snapshot, request }: Props) {
  const applyWhen = xpathConditionDraft(request)
  if (applyWhen === undefined) return null
  const { identifier, version, hash, configuration } = request
  const condition: ConditionPreviewRequest = { identifier, version, hash, applyWhen }
  if (configuration.namespaces != null) condition.namespaces = configuration.namespaces as Record<string, string>

  // Changing the record or condition discards even an in-flight result. Edits to the
  // main expression keep the same key because they do not affect applicability.
  return <ConditionTest key={JSON.stringify([snapshot, condition])} client={client} snapshot={snapshot} condition={condition} />
}

function ConditionTest({ client, snapshot, condition }: Omit<Props, 'request'> & { condition: ConditionPreviewRequest }) {
  const { t } = useTranslation()
  const test = useMutation({ mutationFn: () => client.previewCondition(snapshot, condition) })
  const key = 'configurationEditor.xpath.conditionTest.'
  return <Stack spacing={1}>
    <Button variant="outlined" disabled={!condition.applyWhen.trim() || test.isPending} onClick={() => test.mutate()}>
      {t(key + 'action')}
    </Button>
    {test.isSuccess && <Alert severity="info" role="status">{t(key + (test.data.applies ? 'applies' : 'skips'))}</Alert>}
    {test.isError && <Alert severity="error">{rulePanelError(t, test.error, 'run')}</Alert>}
  </Stack>
}
