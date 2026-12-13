import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Box, Alert, Autocomplete, Button, LinearProgress, MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { ApiClient } from '../../api/client'
import { rulePanelError } from './rule-panel-messages'
import type { Rule, RuleCapabilities, SampleVersion } from '../../api/types'
import { RulePreview } from './RulePreview'
import { xpathDraftIssue } from './editor-rules'

type Props = { client: ApiClient; kind: 'validator' | 'transformer'; rule: Rule; profileName?: string; capabilities?: RuleCapabilities }
const prefix = 'configurationEditor.sample.'

type LoadedSample = { snapshot: number; identifier: string; version: SampleVersion; hash: string; xml: string }
type PickerProps = Pick<Props, 'client' | 'kind'> & { onLoad: (sample: LoadedSample) => void }

export function RuleSamplePanel({ client, kind, capabilities, rule, profileName }: Props) {
  const { t } = useTranslation()
  const [sample, setSample] = useState<LoadedSample>()
  const [network, setNetwork] = useState<number>()
  const networks = useQuery({ queryKey: ['sample-networks'], queryFn: () => client.sampleNetworks() })
  const repository = networks.data?.find(option => option.id === network)
  const issue = xpathDraftIssue(rule, capabilities)

  return <Stack spacing={2}>
    <Box hidden={Boolean(sample)}><Stack spacing={2}>
      <Typography variant="body2">{t(prefix + 'intro')}</Typography>
      <Stack spacing={0.5}>
        <Typography component="h4" variant="subtitle1">{t(prefix + 'selectStep')}</Typography>
        <Typography variant="body2" color="text.secondary">{t(prefix + 'selectionHelp')}</Typography>
      </Stack>
      {networks.isError && <Alert severity="error">{rulePanelError(t, networks.error, 'networks')}</Alert>}
      <Autocomplete options={networks.data ?? []} loading={networks.isLoading}
        value={repository ?? null}
        getOptionLabel={option => option.acronym + ' · ' + option.name}
        onChange={(_, option) => setNetwork(option?.id)}
        renderInput={params => <TextField {...params} label={t(prefix + 'network')} />} />
      {networks.data?.length === 0 && <Alert severity="info">{t(prefix + 'empty')}</Alert>}
      {network && <HarvestPicker key={network} network={network} client={client} kind={kind} onLoad={setSample} />}
    </Stack></Box>
    {sample && <>
      <Stack direction="row" flexWrap="wrap" alignItems="center" justifyContent="space-between">
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle2">{repository?.acronym} · {t(prefix + 'harvest')} #{sample.snapshot} · {t(prefix + (sample.version === 'ORIGINAL' ? 'original' : 'published'))}</Typography>
          <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{sample.identifier}</Typography>
        </Box>
        <Button onClick={() => setSample(undefined)}>{t('configurationEditor.workspace.changeRecord')}</Button>
      </Stack>
      <RulePreview client={client} kind={kind} capabilities={capabilities} snapshot={sample.snapshot} xml={sample.xml}
        draftError={issue ? t('configurationEditor.xpath.form.' + issue) : undefined}
        request={{ identifier: sample.identifier, version: sample.version, hash: sample.hash, typeId: rule.typeId,
          profileName, ruleName: rule.name, configuration: rule.configuration, mandatory: rule.mandatory, quantifier: rule.quantifier }} />
    </>}
  </Stack>
}

function HarvestPicker({ client, kind, network, onLoad }: PickerProps & { network: number }) {
  const { t, i18n } = useTranslation()
  const [selection, select] = useState<number>()
  const harvests = useQuery({ queryKey: ['sample-harvests', network], queryFn: () => client.sampleHarvests(network) })
  if (harvests.isLoading) return <LinearProgress />
  if (harvests.error) return <Alert severity="error">{rulePanelError(t, harvests.error, 'harvests')}</Alert>
  const snapshots = harvests.data ?? []
  if (!snapshots.length) return <Alert severity="info">{t(prefix + 'empty')}</Alert>
  const id = snapshots.find(snapshot => snapshot.id === selection)?.id ?? snapshots[0].id
  return <>
    <TextField select label={t(prefix + 'harvest')} value={id} onChange={event => select(Number(event.target.value))}>
      {snapshots.map(snapshot => <MenuItem key={snapshot.id} value={snapshot.id}>
        #{snapshot.id} {snapshot.date && new Date(snapshot.date).toLocaleString(i18n.language)}
      </MenuItem>)}
    </TextField>
    <RecordPicker key={id} snapshot={id} client={client} kind={kind} onLoad={onLoad} />
  </>
}

function RecordPicker({ client, kind, onLoad, snapshot }: PickerProps & { snapshot: number }) {
  const { t } = useTranslation()
  const [input, setInput] = useState('')
  const [identifier, select] = useState('')
  const record = useQuery({ queryKey: ['sample-record', snapshot, identifier],
    queryFn: () => client.sampleRecord(snapshot, identifier), retry: false })
  return <>
    <form onSubmit={event => { event.preventDefault(); select(input.trim()) }}>
      <Stack spacing={1}>
        <TextField label={t(prefix + 'identifier')} value={input} onChange={event => setInput(event.target.value)} />
        <Stack direction="row" spacing={1}>
          <Button type="submit" disabled={!input.trim()}>{t(prefix + 'search')}</Button>
          <Button onClick={() => { setInput(''); select('') }}>{t(prefix + 'first')}</Button>
        </Stack>
      </Stack>
    </form>
    {record.isLoading && <LinearProgress />}
    {record.isError && <Alert severity="warning">{rulePanelError(t, record.error, 'record')}</Alert>}
    {record.data && <XmlSelection key={record.data.identifier} client={client} kind={kind} onLoad={onLoad} snapshot={snapshot} record={record.data} />}
  </>
}

function XmlSelection({ client, kind, onLoad, snapshot, record }: PickerProps & {
  snapshot: number; record: Awaited<ReturnType<ApiClient['sampleRecord']>>
}) {
  const { t } = useTranslation()
  const [version, setVersion] = useState<SampleVersion>(kind === 'validator' && record.publishedAvailable ? 'PUBLISHED' : 'ORIGINAL')
  const load = useMutation({ mutationFn: (selected: SampleVersion) => client.sampleRecord(snapshot, record.identifier, selected) })
  function loadXml() {
    load.mutate(version, { onSuccess: (response, selected) => {
      if (response.xml && response.hash) {
        onLoad({ snapshot, identifier: record.identifier, version: selected, xml: response.xml, hash: response.hash })
      }
    } })
  }
  return <>
    <Stack component="dl" spacing={0.25} sx={{ m: 0 }}>
      <Typography component="dt" variant="caption" color="text.secondary">{t(prefix + 'selectedRecord')}</Typography>
      <Typography component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>{record.identifier}</Typography>
    </Stack>
    <TextField select disabled={load.isPending} label={t(prefix + 'version')} value={version}
      onChange={event => { load.reset(); setVersion(event.target.value as SampleVersion) }}>
      <MenuItem value="ORIGINAL">{t(prefix + 'original')}</MenuItem>
      <MenuItem value="PUBLISHED" disabled={!record.publishedAvailable}>{t(prefix + 'published')}</MenuItem>
    </TextField>
    {(!record.publishedAvailable || record.identical) && <Typography variant="caption">
      {t(prefix + (record.identical ? 'identical' : 'originalOnly'))}</Typography>}
    <Button variant="outlined" disabled={load.isPending} onClick={loadXml}>{t(prefix + 'load')}</Button>
    {load.isPending && <LinearProgress />}
    {load.isError && <Alert severity="error">{rulePanelError(t, load.error, 'xml')}</Alert>}
    {load.isSuccess && (!load.data.xml || !load.data.hash) && <Alert severity="error">{t('configurationEditor.ruleErrors.xml')}</Alert>}
  </>
}
