import { useId } from 'react'
import { MenuItem, TextField } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { ApiClient } from '../../api/client'
import { queryKeys } from '../../api/query-keys'
import { listProfiles } from '../../api/list-profiles'
import { uiText } from '../../i18n'

export const l1Formats = { xoai: 'XOAI', xoai_openaire: 'XOAI-OpenAIRE' }

export function defaultL1Label(schema?: string) {
  const format = Object.entries(l1Formats).find(([key]) => key === schema)?.[1]
  return format ? `${uiText('darkL1Packaged')} · dARK L1 ${format}` : uiText('darkL1BuiltIn')
}

type Props = {
  client: ApiClient
  value: number | null
  emptyLabel?: string
  help?: string
  format?: string
  defaultSchema?: string
  editing: boolean
  onChange: (id: number | null) => void
}

export function useDarkTransformers(client: ApiClient, enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.transformers, 'options'],
    enabled,
    queryFn: () => listProfiles(client, 'transformer'),
  })
}

export function DarkL1TransformerSelect({ client, value, editing, help, format, defaultSchema, emptyLabel, onChange }: Props) {
  const id = useId()
  const { t } = useTranslation()
  const options = useDarkTransformers(client, editing || value != null)
  const unlisted = value != null && !options.data?.some(item => item.id === value)
  return <TextField
    id={id}
    select
    fullWidth
    label={format ? `${uiText('darkL1Transformer')} · ${format}` : uiText('darkL1Transformer')}
    value={value ?? 'builtin'}
    disabled={!editing || !options.data}
    error={options.isError || (options.isSuccess && unlisted)}
    helperText={options.isError ? t('ui.darkTransformersLoadError') : help ?? uiText('darkL1TransformerHelp')}
    onChange={event => onChange(event.target.value === 'builtin' ? null : Number(event.target.value))}
  >
    <MenuItem value="builtin">{emptyLabel ?? (format && !defaultSchema ? uiText('darkL1Default') : defaultL1Label(defaultSchema))}</MenuItem>
    {unlisted && <MenuItem disabled value={value}>
      #{value}{options.isSuccess && ` · ${t('common.unavailable')}`}
    </MenuItem>}
    {options.data?.map(item => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
  </TextField>
}
