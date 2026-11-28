import { useId } from 'react'
import { MenuItem, TextField } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { ApiClient } from '../../api/client'
import { queryKeys } from '../../api/query-keys'
import { uiText } from '../../i18n'

type Props = {
  client: ApiClient
  value: number | null
  help?: string
  editing: boolean
  onChange: (id: number | null) => void
}

export function useDarkTransformers(client: ApiClient, enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.transformers, 'options'],
    enabled,
    queryFn: async () => {
      const first = await client.transformers(0)
      const items = [...first.items]
      for (let page = 1; page < first.totalPages; page++) {
        items.push(...(await client.transformers(page)).items)
      }
      return items.map(({ id, name }) => ({ id, name }))
    },
  })
}

export function DarkL1TransformerSelect({ client, value, editing, help, onChange }: Props) {
  const id = useId()
  const { t } = useTranslation()
  const options = useDarkTransformers(client, editing || value != null)
  const unlisted = value != null && !options.data?.some(item => item.id === value)
  return <TextField
    id={id}
    select
    fullWidth
    label={uiText('darkL1Transformer')}
    value={value ?? 'builtin'}
    disabled={!editing || !options.data}
    error={options.isError || (options.isSuccess && unlisted)}
    helperText={options.isError ? t('ui.darkTransformersLoadError') : help ?? uiText('darkL1TransformerHelp')}
    onChange={event => onChange(event.target.value === 'builtin' ? null : Number(event.target.value))}
  >
    <MenuItem value="builtin">{uiText('darkL1BuiltIn')}</MenuItem>
    {unlisted && <MenuItem disabled value={value}>
      #{value}{options.isSuccess && ` · ${t('common.unavailable')}`}
    </MenuItem>}
    {options.data?.map(item => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
  </TextField>
}
