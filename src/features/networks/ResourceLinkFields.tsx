import { useState } from 'react'
import { Alert, Button, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { ApiClient } from '../../api/client'
import { ApiError } from '../../api/problem-detail'

type Props = {
  client: ApiClient
  networkId: number
  format: string
  overrides: Record<string, string>
  onChange: (overrides: Record<string, string>) => void
}

export function ResourceLinkFields({ client, networkId, format, overrides, onChange }: Props) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const defaults = useQuery({ queryKey: ['resourceLinkDefaults'], queryFn: () => client.resourceLinkDefaults() })
  const item = defaults.data?.find(entry => entry.format === format)
  if (defaults.isError) return <Alert severity="error">{t('resourceLinks.error')}</Alert>
  if (!item) return null

  const custom = typeof overrides[format] === 'string'
  const xpath = overrides[format] ?? item.xpath
  function setOverride(value: string | null) {
    const next = { ...overrides }
    if (value === null) delete next[format]
    else next[format] = value
    onChange(next)
  }
  return <details onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{t('resourceLinks.title')} · {format}</summary>
    {open && <Stack spacing={1.5} sx={{ mt: 2 }}>
      <Typography variant="caption">{t('resourceLinks.' + (custom ? 'custom' : item.origin))}</Typography>
      <TextField label="XPath" multiline value={xpath} slotProps={{ input: { readOnly: !custom } }}
          onChange={event => setOverride(event.target.value)} />
      <Button onClick={() => setOverride(custom ? null : item.xpath)}>{t(custom ? 'resourceLinks.restore' : 'resourceLinks.customize')}</Button>
      <Preview key={format} client={client} networkId={networkId} format={format} xpath={xpath} />
    </Stack>}
  </details>
}

function Preview({ client, networkId, format, xpath }: { client: ApiClient; networkId: number; format: string; xpath: string }) {
  const { t } = useTranslation()
  const harvests = useQuery({ queryKey: ['resourceLinkHarvests', networkId], queryFn: () => client.sampleHarvests(networkId) })
  const [selected, setSelected] = useState<number>()
  const snapshotId = selected ?? harvests.data?.[0]?.id
  const [identifier, setIdentifier] = useState('')
  const preview = useMutation({ mutationFn: (input: Parameters<ApiClient['previewResourceLinks']>[0]) => client.previewResourceLinks(input) })
  const current = preview.variables?.xpath === xpath && preview.variables?.identifier === identifier && preview.variables?.snapshotId === snapshotId
  const error = preview.error instanceof ApiError ? preview.error.problem.code : ''
  return <>
    <TextField select label={t('resourceLinks.harvest')} value={snapshotId ?? ''} onChange={event => setSelected(Number(event.target.value))}>
      {harvests.data?.map(row => <MenuItem value={row.id} key={row.id}>#{row.id} {row.date}</MenuItem>)}
    </TextField>
    <TextField label={t('resourceLinks.identifier')} value={identifier} helperText={t('resourceLinks.first')} onChange={event => setIdentifier(event.target.value)} />
    <Button disabled={!snapshotId || !xpath.trim() || preview.isPending} onClick={() => snapshotId && preview.mutate({ networkId, snapshotId, identifier, format, xpath })}>
      {t('resourceLinks.test')}
    </Button>
    {harvests.isError && <Alert severity="error">{t('resourceLinks.error')}</Alert>}
    {current && preview.isError && <Alert severity="error">{t(error ? [
      'resourceLinks.' + error, 'configurationEditor.ruleErrors.' + error, 'resourceLinks.error',
    ] : 'resourceLinks.error')}</Alert>}
    {current && preview.data && (preview.data.length ? <Stack>
      <Typography variant="caption">{t('resourceLinks.primary')}</Typography>
      <ol>{preview.data.map(url => <li key={url}>{url}</li>)}</ol>
    </Stack> : <Alert severity="info">{t('resourceLinks.empty')}</Alert>)}
  </>
}
