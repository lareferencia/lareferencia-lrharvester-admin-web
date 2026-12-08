import { ruleListTemplates } from './CompactRuleList'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Alert, Autocomplete, Button, LinearProgress, MenuItem, Stack, TextField, Typography } from '@mui/material'
import Form from '@rjsf/mui'
import validator from '@rjsf/validator-ajv8'
import type { UiSchema, WidgetProps } from '@rjsf/utils'
import type { ApiClient } from '../../api/client'
import type { Rule, RuleType } from '../../api/types'
import { translateFormErrors, translateFormString } from '../../i18n/forms'
import { RulePreview } from './RulePreview'

const prefix = 'configurationEditor.enrichment.'
type Properties = Awaited<ReturnType<ApiClient['enrichmentProperties']>>
type Ref = { target?: string; pointer?: string }
const distinct = (values: string[]) => [...new Set(values)]
const widget = (choices: string[], examples?: Record<string, string>) =>
  ({ 'ui:widget': Suggestion, 'ui:options': { choices, examples } })

function propertyName(pointer: string) {
  // Keep nested paths editable in RFC 6901 notation.
  if (!pointer.startsWith('/') || pointer.indexOf('/', 1) !== -1) return pointer
  return pointer.slice(1).replaceAll('~1', '/').replaceAll('~0', '~')
}

function propertyPointer(name: string) {
  return '/' + name.replaceAll('~', '~0').replaceAll('/', '~1')
}

function Suggestion({ id, label, value, options, onChange, required, disabled, readonly, rawErrors }: WidgetProps) {
  const choices = options.choices as string[]
  const examples = options.examples as Record<string, string> | undefined
  const [typed, setTyped] = useState<string>()
  const display = (stored: string) => options.pointer ? propertyName(stored) : stored
  function edit(text: string) {
    if (!options.pointer || !text) return onChange(text)
    // An explicitly typed path can also address nested properties.
    onChange(text.startsWith('/') && !choices.includes(propertyPointer(text)) ? text : propertyPointer(text))
  }
  return <Autocomplete freeSolo id={id} disabled={disabled || readonly} options={choices}
    value={value ?? ''} inputValue={typed ?? display(value ?? '')} onBlur={() => setTyped(undefined)} getOptionLabel={display}
    onInputChange={(_, text, reason) => { if (reason === 'input' || reason === 'clear') { setTyped(text); edit(text) } }}
    onChange={(_, selected, reason) => {
      setTyped(undefined)
      if (reason === 'createOption') edit(selected ?? '')
      else onChange(selected ?? '')
    }}
    renderOption={(props, option) => {
      const { key, ...rest } = props
      return <li key={key} {...rest}>{display(option)}{examples?.[option] && ' · ' + examples[option]}</li>
    }}
    renderInput={params => <TextField {...params} label={label} required={required} error={Boolean(rawErrors?.length)} />} />
}

function referenceUi(properties: Properties, propertyLabel: string, propertyHelp: string): UiSchema {
  const producers = widget(distinct(properties.map(row => row.producer)))
  const targets = (producer?: string) => widget(distinct(properties.filter(row => row.producer === producer).map(row => row.target)))
  function property(producer?: string, target?: string, pointer = false) {
    const rows = properties.filter(row => row.producer === producer && row.target === target)
    const examples = Object.fromEntries(rows.map(row => [
      pointer ? propertyPointer(row.property) : row.property, row.example,
    ]))
    const ui = widget(Object.keys(examples), examples)
    if (!pointer) return ui
    return { ...ui, 'ui:title': propertyLabel, 'ui:description': propertyHelp,
      'ui:options': { ...ui['ui:options'], pointer: true } }
  }
  return {
    mappings: { items: (item?: { producer?: string; source?: string }) => ({
      producer: producers, source: targets(item?.producer), property: property(item?.producer, item?.source),
    }) },
    groups: { items: (group?: { producer?: string }) => {
      const producer = group?.producer
      const ref = (r?: Ref) => ({ target: targets(producer), pointer: property(producer, r?.target, true) })
      return { producer: producers, anchor: targets(producer),
        all: { items: (c?: { left?: Ref; right?: Ref }) => ({ left: ref(c?.left), right: ref(c?.right) }) },
        outputs: { items: (o?: { source?: Ref }) => ({ source: ref(o?.source) }) },
      }
    } },
  }
}

export function EnrichmentForm({ client, rule, type, change }: {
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
  const ui = { ...type.uiSchema, filename: widget(reference?.files ?? []), ...referenceUi(catalog.data ?? [], t(prefix + 'property'), t(prefix + 'propertyHelp')) }
  return <Stack spacing={2}>
    <TextField select label={t(prefix + 'network')} value={reference?.id ?? ''} helperText={t(prefix + 'help')}
      onChange={event => setId(Number(event.target.value) || undefined)}>
      <MenuItem value="">—</MenuItem>
      {networks.data?.map(row => <MenuItem key={row.id} value={row.id}>{row.acronym}</MenuItem>)}
    </TextField>
    {networks.data?.length === 0 && <Alert severity="info">{t(prefix + 'empty')}</Alert>}
    {(networks.isFetching || catalog.isFetching) && <LinearProgress />}
    {(networks.error || catalog.error) && <Alert severity="error">{t(prefix + 'error')}</Alert>}
    <Form templates={ruleListTemplates} formContext={{ properties: catalog.data }} schema={type.schema} uiSchema={ui} validator={validator} formData={rule.configuration}
      translateString={translateFormString} transformErrors={translateFormErrors} liveValidate showErrorList={false}
      onChange={event => change(event.formData || {})}><span /></Form>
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
