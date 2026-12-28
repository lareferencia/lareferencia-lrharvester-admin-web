import DnsOutlined from '@mui/icons-material/DnsOutlined'
import TuneOutlined from '@mui/icons-material/TuneOutlined'
import { DarkSettingsHeading } from './DarkSettingsHeading'
import { uiText } from '../../i18n'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Button,
  CircularProgress,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ApiClient } from '../../api/client'
import { useAuth } from '../../auth/AuthProvider'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { DarkAuthenticationPanel } from './DarkAuthenticationPanel'
import { DarkMetadataSettings } from './DarkMetadataSettings'
import { DarkL1TransformerSelect } from './DarkL1TransformerSelect'

type Block = 'connection' | 'l1' | 'l2' | 'advanced'

export function DarkConfigurationPanel({ client }: { client: ApiClient }) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const { user } = useAuth()
  const canOperate = user?.roles.includes('ADMIN') === true
  const authentication = useQuery({
    queryKey: ['dark-authentication'],
    queryFn: () => client.darkAuthentication(),
    enabled: canOperate,
    refetchInterval: 10_000,
  })
  const configurationQuery = useQuery({
    queryKey: ['dark-configuration'],
    queryFn: () => client.darkConfiguration(),
  })
  const [active, setActive] = useState<Block | null>(null)
  const [changes, setChanges] = useState<Record<string, Record<string, unknown>>>({})
  // The API replaces the whole configuration. Overlay only the fields edited in this block.
  const configuration: Record<string, any> = { ...configurationQuery.data?.configuration }
  for (const [group, fields] of Object.entries(changes)) {
    configuration[group] = { ...configuration[group], ...fields }
  }
  const editingConnection = active === 'connection'
  const editingAdvanced = active === 'advanced'
  const closeEditor = () => {
    setActive(null)
    setChanges({})
  }
  const updateConfiguration = useMutation({
    mutationFn: (value: Record<string, unknown>) => client.updateDarkConfiguration(value),
    onSuccess: (value) => {
      cache.setQueryData(['dark-configuration'], value)
      closeEditor()
      void cache.invalidateQueries({ queryKey: ['dark-authentication'] })
      void cache.invalidateQueries({ queryKey: ['dark-configuration'] })
    },
  })
  function controls(block: Block, title: string) {
    if (active !== block) {
      return <Button variant="outlined" aria-label={uiText('edit') + ' · ' + title}
        disabled={active !== null} onClick={() => setActive(block)}>{uiText('edit')}</Button>
    }
    return <Stack spacing={1} alignItems="flex-end">
      <Stack direction="row" spacing={1}>
        <Button disabled={updateConfiguration.isPending} onClick={() => {
          updateConfiguration.reset()
          closeEditor()
        }}>{t('common.cancel')}</Button>
        <Button variant="contained" disabled={updateConfiguration.isPending || !Object.keys(changes).length}
          onClick={() => updateConfiguration.mutate(configuration)}>{t('common.save')}</Button>
      </Stack>
      {updateConfiguration.isError && <Alert severity="error">{uiText('configurationSaveError')}</Alert>}
    </Stack>
  }
  const updateField = (group: string, field: string, value: unknown) =>
    setChanges(current => ({ ...current, [group]: { ...current[group], [field]: value } }))
  const field = (group: string, name: string) => configuration[group]?.[name] ?? ''
  const backoffSeconds = Array.isArray(field('client', 'backoffSeconds'))
    ? field('client', 'backoffSeconds')
    : []
  if (configurationQuery.isError) return <Alert severity="error">{t('ui.darkConfigurationLoadError')}</Alert>
  if (!configurationQuery.data) return <CircularProgress aria-label={t('ui.darkMinterConfiguration')} />
  return (
    <Paper variant="outlined" sx={{
      p: { xs: 2, sm: 3 },
      '& .MuiInputBase-root': { fontSize: '0.875rem' },
      '& .MuiInputBase-root.Mui-disabled': { bgcolor: 'grey.50' },
      '& .MuiInputBase-input.Mui-disabled': { WebkitTextFillColor: 'currentColor', color: 'text.primary' },
      '& .MuiInputLabel-root.Mui-disabled, & .MuiFormHelperText-root.Mui-disabled': { color: 'text.secondary' },
      '& .MuiFormHelperText-root': { mx: 0, mt: 0.75 },
      '& .MuiDivider-root': { borderColor: '#e1e8ed' },
      '& .MuiAccordion-root:before': { display: 'none' },
    }}>
      <Stack spacing={2.5}>
        <DarkSettingsHeading icon={<DnsOutlined />} title={uiText('darkMinterConfiguration')}
          help={uiText('globalParameters')} action={controls('connection', uiText('darkMinterConfiguration'))} />
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
          <TextField
            fullWidth
            label={uiText('minterUrl')}
            helperText={t('dark.minterUrlHelp')}
            disabled={!editingConnection}
            value={field('client', 'baseUrl')}
            onChange={(e) => updateField('client', 'baseUrl', e.target.value)}
          />
          <TextField
            select
            label={uiText('darkAuthMode')}
            value={configuration.client?.authentication?.mode ?? 'legacy'}
            disabled={!editingConnection || Boolean(authentication.data?.credentialId)}
            onChange={(e) =>
              updateField('client', 'authentication', {
                ...configuration.client?.authentication,
                mode: e.target.value,
              })
            }
            sx={{ minWidth: { md: 250 } }}
          >
            <MenuItem value="legacy">{uiText('darkAuthUnsigned')}</MenuItem>
            <MenuItem value="dark2">DARK2 / Ed25519</MenuItem>
          </TextField>
        </Stack>
        {field('client', 'baseUrl').toLowerCase().startsWith('http://') && (
          <Alert severity="warning">{uiText('darkAuthHttpWarning')}</Alert>
        )}
        {canOperate && (
          <DarkAuthenticationPanel
            client={client}
            configurationEditing={editingConnection}
            authorityField={
              <TextField
                fullWidth
                label={uiText('authorityId')}
                helperText={uiText('darkAuthorityHelp')}
                disabled={!editingConnection}
                value={field('client', 'authorityId')}
                onChange={(e) => updateField('client', 'authorityId', e.target.value)}
              />
            }
          />
        )}
        {!canOperate && (
          <Typography variant="body2">
            {uiText('authorityId')}: {field('client', 'authorityId') || '—'}
          </Typography>
        )}
        {canOperate && (
          <DarkMetadataSettings key={String(active === 'l1')} client={client} stage={configuration.stage ?? {}}
            editing={active === 'l1'} editingL2={active === 'l2'}
            l1Actions={controls('l1', uiText('darkMapping'))} l2Actions={controls('l2', uiText('darkL2Output'))}
            update={(key, value) => updateField('stage', key, value)} />
        )}
        <Accordion disableGutters elevation={0}
          sx={{ border: 1, borderColor: 'divider', overflow: 'hidden' }}>
          <AccordionSummary disabled={editingAdvanced} expandIcon={<ExpandMoreIcon />}>
            <TuneOutlined color="primary" sx={{ fontSize: 21, mr: 1, alignSelf: 'center' }} />
            <Typography component="span" variant="h6" sx={{ fontSize: '1.125rem' }}>{uiText('darkAdvancedConfiguration')}</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Stack spacing={2}>
              <Stack direction="row" justifyContent="flex-end">
                {controls('advanced', uiText('darkAdvancedConfiguration'))}
              </Stack>
              {canOperate && (
                <DarkL1TransformerSelect client={client} value={configuration.stage?.l1TransformerId ?? null}
                  editing={editingAdvanced} onChange={(id) => updateField('stage', 'l1TransformerId', id)} />
              )}
              <TextField
                label={uiText('authorityHeader')}
                disabled={!editingAdvanced}
                value={field('client', 'authHeaderName')}
                onChange={(e) => updateField('client', 'authHeaderName', e.target.value)}
              />
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
                <TextField
                  type="number"
                  label={uiText('retries')}
                  disabled={!editingAdvanced}
                  value={field('client', 'maxRetries')}
                  onChange={(e) => updateField('client', 'maxRetries', Number(e.target.value))}
                />
                <TextField
                  fullWidth
                  label={uiText('backoff')}
                  helperText={t('ui.darkBackoffHelp')}
                  disabled={!editingAdvanced}
                  value={backoffSeconds.join(', ')}
                  onChange={(e) =>
                    updateField(
                      'client',
                      'backoffSeconds',
                      e.target.value
                        .split(',')
                        .map((value) => Number(value.trim()))
                        .filter((value) => Number.isFinite(value)),
                    )
                  }
                />
                <TextField
                  label={uiText('mediaType')}
                  disabled={!editingAdvanced}
                  value={field('stage', 'metadataMediaType')}
                  onChange={(e) => updateField('stage', 'metadataMediaType', e.target.value)}
                />
              </Stack>
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
                <TextField
                  type="number"
                  label={uiText('stagePageSize')}
                  disabled={!editingAdvanced}
                  value={field('stage', 'pageSize')}
                  onChange={(e) => updateField('stage', 'pageSize', Number(e.target.value))}
                />
                <TextField
                  type="number"
                  label={uiText('maxPages')}
                  disabled={!editingAdvanced}
                  value={field('stage', 'maxPagesPerRun')}
                  onChange={(e) => updateField('stage', 'maxPagesPerRun', Number(e.target.value))}
                />
                <TextField
                  type="number"
                  label={uiText('reserveBatchSize')}
                  disabled={!editingAdvanced}
                  value={field('stage', 'reserveBatchSize')}
                  onChange={(e) => updateField('stage', 'reserveBatchSize', Number(e.target.value))}
                />
                <TextField
                  type="number"
                  label={uiText('reconcilePageSize')}
                  disabled={!editingAdvanced}
                  value={field('reconcile', 'pageSize')}
                  onChange={(e) => updateField('reconcile', 'pageSize', Number(e.target.value))}
                />
              </Stack>
            </Stack>
          </AccordionDetails>
        </Accordion>
      </Stack>
    </Paper>
  )
}
