import type { WidgetProps } from '@rjsf/utils'
import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Alert, Button, Stack, TextField, Typography } from '@mui/material'
import { useTranslation } from 'react-i18next'
import type { ApiClient } from '../../api/client'
import type { RulePreviewRequest } from '../../api/types'
import { rulePanelError } from './rule-panel-messages'
import { xoaiToXPath } from './xoai-selector'
import { XmlCode } from '../diagnostics/XmlCode'

const prefix = 'configurationEditor.xpath.selector.'

export function OccurrenceSelectorWidget({ id, value, onChange, required, disabled, readonly, rawErrors }: WidgetProps) {
  const { t } = useTranslation()
  const [generating, setGenerating] = useState(false)
  const [field, setField] = useState('')
  const locked = disabled || readonly
  const invalidField = Boolean(field && !xoaiToXPath(field))

  function updateFromField(input: string) {
    setField(input)
    const expression = xoaiToXPath(input)
    if (expression !== undefined && expression !== value) onChange(expression)
  }

  return <Stack spacing={1}>
    <Button disabled={locked} aria-expanded={generating} onClick={() => setGenerating(!generating)}>
      {t(prefix + 'generate')}
    </Button>
    {generating && <TextField label={t(prefix + 'field')} placeholder="dc.identifier.*" value={field}
      disabled={locked} error={invalidField} helperText={t(prefix + (invalidField ? 'invalid' : 'liveHint'))}
      onChange={event => updateFromField(event.target.value)} />}
    <TextField id={id} required={required} disabled={locked} multiline minRows={2}
      label={t(prefix + 'title')} value={value ?? ''} error={Boolean(rawErrors?.length)}
      onChange={event => {
        setField('')
        onChange(event.target.value)
      }} />
  </Stack>
}

export function SelectionPreview({ client, snapshot, request, elementSelector }: {
  client: ApiClient; snapshot: number; request: RulePreviewRequest; elementSelector?: boolean
}) {
  const { t } = useTranslation()
  const { identifier, version, hash, configuration } = request
  const expression = String(configuration.expression ?? '')
  const draft = { identifier, version, hash, expression, namespaces: configuration.namespaces, elementSelector }
  const test = useMutation({ mutationFn: (input: typeof draft) => client.previewSelection(snapshot, input) })
  const current = JSON.stringify(draft) === JSON.stringify(test.variables)
  return <Stack spacing={1}>
    <Button variant="outlined" disabled={!expression.trim() || test.isPending} onClick={() => test.mutate(draft)}>
      {t(prefix + 'test')}
    </Button>
    {current && test.data && <Stack role="status">
      <Typography>{t(prefix + 'count', { count: test.data.count })}</Typography>
      {test.data.sample.length > 0 && <ul>{test.data.sample.map((value, i) => <li key={i}>
        {elementSelector ? <XmlCode xml={value} search="" /> : value || t('configurationEditor.preview.empty')}
      </li>)}</ul>}
    </Stack>}
    {current && test.error && <Alert severity="error">{rulePanelError(t, test.error, 'run')}</Alert>}
  </Stack>
}
