import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Alert, Autocomplete, LinearProgress, MenuItem, Stack, TextField } from '@mui/material'
import type { ApiClient } from '../../api/client'
import type { UiSchema, WidgetProps } from '@rjsf/utils'
import type { EnrichmentField } from './EnrichmentRows'
import type { SuggestionProviderProps } from './SchemaRuleForm'

const prefix = 'configurationEditor.enrichment.'
type Properties = Awaited<ReturnType<ApiClient['enrichmentProperties']>>
function SuggestedText({ id, label, value, options, onChange, onFocus, onBlur, required, disabled, readonly, rawErrors, schema }: WidgetProps) {
  return <Autocomplete freeSolo size="small" id={id} options={options.suggestions as string[]}
    value={value ?? ''} disabled={disabled} readOnly={readonly}
    onInputChange={(_, text, reason) => { if (reason === 'input' || reason === 'clear') onChange(text) }}
    onChange={(_, text) => onChange(text ?? '')}
    onFocus={() => onFocus(id, value)} onBlur={() => onBlur(id, value)}
    renderInput={params => <TextField {...params} label={label} placeholder={typeof schema.default === 'string' ? schema.default : undefined} required={required} error={Boolean(rawErrors?.length)} />} />
}

const suggestion = (values: string[]) => ({
  'ui:widget': SuggestedText,
  'ui:options': { suggestions: [...new Set(values)] },
})

function suggestionsUi(uiSchema: UiSchema, files: string[]): UiSchema {
  const items = uiSchema.fields?.items
  return {
    ...uiSchema,
    filename: { ...uiSchema.filename, ...suggestion(files) },
    fields: {
      ...uiSchema.fields,
      items: (field: EnrichmentField | undefined, index: number, context?: { catalog?: Properties }) => {
        const base = (typeof items === 'function' ? items(field, index, context) : items) ?? {}
        const catalog = context?.catalog ?? []
        const targets = catalog.filter(row => row.producer === field?.producer)
        const properties = targets.filter(row => row.target === field?.source).map(row => row.property)
        return {
          ...base,
          producer: { ...base.producer, ...suggestion(catalog.map(row => row.producer)) },
          source: { ...base.source, ...suggestion(targets.map(row => row.target)) },
          property: { ...base.property, ...suggestion(['value', ...properties]) },
          condition: { ...base.condition, property: { ...base.condition?.property, ...suggestion(properties) } },
        }
      },
    },
  }
}

export function EnrichmentReference({ client, rule, uiSchema, children }: SuggestionProviderProps) {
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
    {children(suggestionsUi(uiSchema, reference?.files ?? []), { catalog: catalog.data ?? [] })}
  </Stack>
}
