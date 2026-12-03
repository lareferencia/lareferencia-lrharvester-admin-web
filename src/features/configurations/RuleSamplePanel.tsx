import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useQuery } from '@tanstack/react-query'
import { Accordion, AccordionDetails, AccordionSummary, Alert, Autocomplete, Button, LinearProgress, MenuItem, Stack, TextField, Typography } from '@mui/material'
import ExpandMore from '@mui/icons-material/ExpandMore'
import type { ApiClient } from '../../api/client'
import { rulePanelError } from './rule-panel-messages'
import type { Rule, RuleCapabilities, SampleVersion } from '../../api/types'
import { RulePreview } from './RulePreview'
import { xpathDraftIssue } from './editor-rules'

type Props = { client: ApiClient; kind: 'validator' | 'transformer'; rule: Rule; capabilities?: RuleCapabilities }
const prefix = 'configurationEditor.sample.'

export function RuleSamplePanel({ client, kind, capabilities, rule }: Props) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [network, setNetwork] = useState<number>()
  const networks = useQuery({ queryKey: ['sample-networks'], queryFn: () => client.sampleNetworks(), enabled: open })
  return <Accordion expanded={open} onChange={(_, expanded) => setOpen(expanded)}>
    <AccordionSummary expandIcon={<ExpandMore />}>{t(prefix + 'title')}</AccordionSummary>
    <AccordionDetails><Stack spacing={2}>
      <Typography variant="body2">{t(prefix + 'intro')}</Typography>
      <Stack spacing={0.5}>
        <Typography component="h4" variant="subtitle1">{t(prefix + 'selectStep')}</Typography>
        <Typography variant="body2" color="text.secondary">{t(prefix + 'selectionHelp')}</Typography>
      </Stack>
      {networks.isError && <Alert severity="error">{rulePanelError(t, networks.error, 'networks')}</Alert>}
      <Autocomplete options={networks.data ?? []} loading={networks.isLoading}
        value={networks.data?.find(option => option.id === network) ?? null}
        getOptionLabel={option => option.acronym + ' · ' + option.name}
        onChange={(_, option) => setNetwork(option?.id)}
        renderInput={params => <TextField {...params} label={t(prefix + 'network')} />} />
      {networks.data?.length === 0 && <Alert severity="info">{t(prefix + 'empty')}</Alert>}
      {network && <HarvestPicker key={network} network={network} client={client} kind={kind} capabilities={capabilities} rule={rule} />}
    </Stack></AccordionDetails>
  </Accordion>
}

function HarvestPicker({ client, kind, capabilities, rule, network }: Props & { network: number }) {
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
    <RecordPicker key={id} snapshot={id} client={client} kind={kind} capabilities={capabilities} rule={rule} />
  </>
}

function RecordPicker({ client, kind, capabilities, rule, snapshot }: Props & { snapshot: number }) {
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
    {record.data && <XmlSelection key={record.data.identifier} client={client} kind={kind} capabilities={capabilities} rule={rule} snapshot={snapshot} record={record.data} />}
  </>
}

function XmlSelection({ client, kind, capabilities, rule, snapshot, record }: Props & {
  snapshot: number; record: Awaited<ReturnType<ApiClient['sampleRecord']>>
}) {
  const { t } = useTranslation()
  const [version, setVersion] = useState<SampleVersion>(kind === 'validator' && record.publishedAvailable ? 'PUBLISHED' : 'ORIGINAL')
  const [loaded, setLoaded] = useState(false)
  const draftIssue = xpathDraftIssue(rule, capabilities)
  const xml = useQuery({ queryKey: ['sample-xml', snapshot, record.identifier, version],
    queryFn: () => client.sampleRecord(snapshot, record.identifier, version), enabled: loaded, retry: false, staleTime: Infinity })
  return <>
    <Stack component="dl" spacing={0.25} sx={{ m: 0 }}>
      <Typography component="dt" variant="caption" color="text.secondary">{t(prefix + 'selectedRecord')}</Typography>
      <Typography component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>{record.identifier}</Typography>
    </Stack>
    <TextField select label={t(prefix + 'version')} value={version}
      onChange={event => { setLoaded(false); setVersion(event.target.value as SampleVersion) }}>
      <MenuItem value="ORIGINAL">{t(prefix + 'original')}</MenuItem>
      <MenuItem value="PUBLISHED" disabled={!record.publishedAvailable}>{t(prefix + 'published')}</MenuItem>
    </TextField>
    {(!record.publishedAvailable || record.identical) && <Typography variant="caption">
      {t(prefix + (record.identical ? 'identical' : 'originalOnly'))}</Typography>}
    <Button variant="outlined" disabled={xml.isFetching} onClick={() => { if (loaded) void xml.refetch(); else setLoaded(true) }}>
      {t(prefix + 'load')}
    </Button>
    {xml.isFetching && <LinearProgress />}
    {loaded && xml.error && <Alert severity="error">{rulePanelError(t, xml.error, 'xml')}</Alert>}
    {loaded && !xml.error && xml.data?.xml && xml.data.hash && <RulePreview capabilities={capabilities} key={xml.data.hash}
      client={client} kind={kind} snapshot={snapshot} xml={xml.data.xml}
      draftError={draftIssue ? t(`configurationEditor.xpath.form.${draftIssue}`) : undefined}
      request={{ identifier: record.identifier, version, hash: xml.data.hash, typeId: rule.typeId,
        configuration: rule.configuration, mandatory: rule.mandatory, quantifier: rule.quantifier }} />}
  </>
}
