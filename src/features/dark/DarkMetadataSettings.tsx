import ArticleOutlined from '@mui/icons-material/ArticleOutlined'
import CodeOutlined from '@mui/icons-material/CodeOutlined'
import LinkOutlined from '@mui/icons-material/LinkOutlined'
import { DarkL2Formats } from './DarkL2Formats'
import { DarkSettingsHeading } from './DarkSettingsHeading'
import { type ReactNode, useState } from 'react'
import { Alert, Autocomplete, Button, Divider, Stack, TextField, Typography } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import type { ApiClient } from '../../api/client'
import type { DarkConfiguration } from '../../api/types'
import { uiText } from '../../i18n'
import { DarkL1TransformerSelect, l1Formats, useDarkTransformers } from './DarkL1TransformerSelect'
import { networksForEvaluation } from './darkNetworks'
import { DarkTemplateRow, DarkTemplates } from './DarkTemplates'

type Stage = NonNullable<DarkConfiguration['configuration']['stage']>
type Props = {
  client: ApiClient
  stage: Stage
  editing: boolean
  editingL2: boolean
  l1Actions: ReactNode
  l2Actions: ReactNode
  update: (key: keyof Stage, value: unknown) => void
}

function assign<T>(map: Record<string, T> | undefined, key: string, value: T | null) {
  const next = { ...map }
  if (value == null) delete next[key]
  else next[key] = value
  return next
}

export function DarkMetadataSettings({ client, stage, editing, editingL2, l1Actions, l2Actions, update }: Props) {
  const options = useQuery({ queryKey: ['dark-metadata-options'], queryFn: () => client.darkMetadataOptions() })
  const networks = useQuery({ queryKey: ['dark-evaluation-networks'], queryFn: () => networksForEvaluation(client) })
  const profiles = useDarkTransformers(client, stage.l1TransformerId != null)
  const [adding, setAdding] = useState<number | null>(null)
  const exceptions = stage.l1TransformersByNetwork ?? {}
  const outputs = stage.l2FormatsBySchema ?? {}
  const general = profiles.data?.find(item => item.id === stage.l1TransformerId)?.name
  const selected = Object.keys(exceptions).map(Number)
  if (editing && adding != null && !selected.includes(adding)) selected.push(adding)

  return (
    <Stack spacing={2.5}>
      <Divider />
      <DarkSettingsHeading icon={<ArticleOutlined />} action={l1Actions} title={uiText('darkMapping')} help={uiText('darkMappingHelp')} />
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
        {Object.entries(l1Formats).map(([schema, format]) => (
          <DarkL1TransformerSelect key={schema} client={client} format={format} editing={editing}
            defaultSchema={schema} help=""
            emptyLabel={stage.l1TransformerId == null ? undefined : uiText('darkL1Default') + ' · ' + (general ?? '#' + stage.l1TransformerId)}
            value={stage.l1TransformersBySchema?.[schema] ?? null}
            onChange={id => update('l1TransformersBySchema', assign(stage.l1TransformersBySchema, schema, id))} />
        ))}
      </Stack>
      {options.isError && <Alert severity="error">{uiText('darkOptionsError')}</Alert>}
      {options.data && <DarkTemplates templates={options.data.templates} />}
      <Typography variant="body2" fontWeight={700}>{uiText('darkExceptions')} ({Object.keys(exceptions).length})</Typography>
      {networks.isError && <Alert severity="error">{uiText('darkOptionsError')}</Alert>}
      {selected.map(id => (
        <Stack key={id} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems="center">
          <DarkL1TransformerSelect client={client} format={networks.data?.find(n => n.id === id)?.acronym ?? '#' + id}
            editing={editing} help="" emptyLabel={uiText('darkInherit')} value={exceptions[id] ?? null}
            onChange={profile => {
              update('l1TransformersByNetwork', assign(exceptions, String(id), profile))
              setAdding(null)
            }} />
          {editing && adding === id && <Button onClick={() => {
            update('l1TransformersByNetwork', assign(exceptions, String(id), null))
            setAdding(null)
          }}>{uiText('darkInherit')}</Button>}
        </Stack>
      ))}
      {editing && adding == null && <Autocomplete
        options={(networks.data ?? []).filter(n => !exceptions[n.id])}
        value={null} getOptionLabel={n => n.acronym + ' · ' + n.name}
        onChange={(_, n) => setAdding(n?.id ?? null)}
        renderInput={params => <TextField {...params} label={uiText('darkAddNetwork')} />} />}
      <Divider />
      <DarkSettingsHeading icon={<CodeOutlined />} title={uiText('darkL2Output')}
        action={l2Actions} help={uiText('darkOriginalSchema')} />
      {options.isError ? <Alert severity="error">{uiText('darkOptionsError')}</Alert> :
        options.data && <DarkL2Formats crosswalks={options.data.crosswalks} outputs={outputs} editing={editingL2}
          onChange={(source, target) => update('l2FormatsBySchema', assign(outputs, source, target))} />}
      {options.data?.templates.enrichment && <>
        <Divider />
        <DarkSettingsHeading icon={<LinkOutlined />} title={uiText('darkEnrichmentTitle')} help={uiText('darkEnrichmentHelp')} />
        <DarkTemplateRow templateKey="enrichment" item={options.data.templates.enrichment} />
      </>}
    </Stack>
  )
}
