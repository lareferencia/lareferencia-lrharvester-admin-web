import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Alert, Autocomplete, Button, LinearProgress, MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { ApiClient } from '../../api/client'
import type { Rule, RuleType } from '../../api/types'
import { EnrichmentRows } from './EnrichmentRows'
import { RulePreview } from './RulePreview'

const prefix = 'configurationEditor.enrichment.'
type Properties = Awaited<ReturnType<ApiClient['enrichmentProperties']>>
const distinct = (values: string[]) => [...new Set(values)]
export function EnrichmentForm({ client, rule, change }: {
  client: ApiClient; rule: Rule; type: RuleType; change: (configuration: Record<string, unknown>) => void
}) {
  const { t } = useTranslation()
  const [id, setId] = useState<number>()
  const networks = useQuery({ queryKey: ['enrichment-references'], queryFn: () => client.enrichmentReferences() })
  const reference = networks.data?.find(row => row.id === id)
  const filename = String(rule.configuration.filename ?? '')
  const available = !!reference?.files.includes(filename)
  const catalog = useQuery({ queryKey: ['enrichment-properties', id, filename],
    queryFn: () => client.enrichmentProperties(id!, filename), enabled: available, retry: false })
  return <Stack spacing={2}>
    <TextField select label={t(prefix + 'network')} value={reference?.id ?? ''} helperText={t(prefix + 'help')}
      onChange={event => setId(Number(event.target.value) || undefined)}>
      <MenuItem value="">—</MenuItem>
      {networks.data?.map(row => <MenuItem key={row.id} value={row.id}>{row.acronym}</MenuItem>)}
    </TextField>
    {networks.data?.length === 0 && <Alert severity="info">{t(prefix + 'empty')}</Alert>}
    {(networks.isFetching || catalog.isFetching) && <LinearProgress />}
    {(networks.error || catalog.error) && <Alert severity="error">{t(prefix + 'error')}</Alert>}
      <Autocomplete freeSolo options={reference?.files ?? []} value={filename}
        onInputChange={(_, value, reason) => { if (reason === 'input' || reason === 'clear') change({...rule.configuration, filename:value}) }}
        onChange={(_, value) => change({...rule.configuration, filename:value ?? ''})}
        renderInput={params => <TextField {...params} label={t('configurationEditor.rows.file')} />} />
      <EnrichmentRows configuration={rule.configuration} properties={catalog.data ?? []} change={change}/>
    {available && catalog.data && <ExampleFinder key={JSON.stringify([id, filename])} client={client}
      network={id!} filename={filename} properties={catalog.data} rule={rule} />}
  </Stack>
}

function ExampleFinder({ client, network, filename, properties, rule }: {
  client: ApiClient; network: number; filename: string; properties: Properties; rule: Rule
}) {
  const { t } = useTranslation()
  const fields = distinct(properties.map(row => JSON.stringify([row.producer, row.target])))
  const [choice, setChoice] = useState('')
  const field = fields.includes(choice) ? choice : fields[0] ?? ''
  const example = useQuery({ queryKey: ['enrichment-example', network, filename, field], enabled: false,
    queryFn: () => { const [producer, target] = JSON.parse(field); return client.enrichmentExample(network, filename, producer, target) } })
  const match = example.data
  const record = useQuery({ queryKey: ['sample-xml', match?.snapshot, match?.identifier, 'ORIGINAL'],
    enabled: !!match, queryFn: () => client.sampleRecord(match!.snapshot, match!.identifier, 'ORIGINAL') })
  return <Stack spacing={1}>
    <TextField select label={t(prefix + 'field')} value={field} onChange={event => setChoice(event.target.value)}>
      {fields.map(pair => <MenuItem key={pair} value={pair}>{JSON.parse(pair).join(' · ')}</MenuItem>)}
    </TextField>
    <Button disabled={!field || example.isFetching} onClick={() => void example.refetch()}>{t(prefix + 'find')}</Button>
    {(example.isFetching || record.isFetching) && <LinearProgress />}
    {(example.error || record.error) && <Alert severity="error">{t(prefix + 'error')}</Alert>}
    {example.isSuccess && !match && <Alert severity="info">{t(prefix + 'missing')}</Alert>}
    {match && record.data?.xml && record.data.hash && <>
      <Typography>{t(prefix + 'harvest')} #{match.snapshot} · {match.identifier}</Typography>
      <RulePreview key={JSON.stringify([field, match.snapshot, match.identifier])} kind="transformer" client={client}
        snapshot={match.snapshot} xml={record.data.xml} request={{ identifier: match.identifier, version: 'ORIGINAL',
          hash: record.data.hash, typeId: rule.typeId, configuration: rule.configuration }} />
    </>}
  </Stack>
}
