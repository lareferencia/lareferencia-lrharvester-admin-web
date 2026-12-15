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
import { DarkL1TransformerSelect, l1Formats } from './DarkL1TransformerSelect'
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
  const [draft, setDraft] = useState<Record<string, any> | null>(null)
  const editingConfiguration = draft !== null
  const configuration: Record<string, any> = draft ?? configurationQuery.data?.configuration ?? {}
  const updateConfiguration = useMutation({
    mutationFn: (value: Record<string, unknown>) => client.updateDarkConfiguration(value),
    onSuccess: (value) => {
      cache.setQueryData(['dark-configuration'], value)
      setDraft(null)
      void cache.invalidateQueries({ queryKey: ['dark-authentication'] })
      void cache.invalidateQueries({ queryKey: ['dark-configuration'] })
    },
  })
  const toggleConfiguration = () => {
    updateConfiguration.reset()
    setDraft(editingConfiguration ? null : (configurationQuery.data?.configuration ?? null))
  }
  const updateField = (group: string, field: string, value: unknown) =>
    setDraft((current) => current && { ...current, [group]: { ...current[group], [field]: value } })
  const field = (group: string, name: string) => configuration[group]?.[name] ?? ''
  const backoffSeconds = Array.isArray(field('client', 'backoffSeconds'))
    ? field('client', 'backoffSeconds')
    : []
  if (configurationQuery.isError) return <Alert severity="error">{t('ui.darkConfigurationLoadError')}</Alert>
  if (!configurationQuery.data) return <CircularProgress aria-label={t('ui.darkMinterConfiguration')} />
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={2}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Typography variant="h6">{uiText('darkMinterConfiguration')}</Typography>
          <Button
            variant={editingConfiguration ? 'contained' : 'outlined'}
            disabled={!configurationQuery.data || updateConfiguration.isPending}
            onClick={toggleConfiguration}
          >
            {editingConfiguration ? t('common.cancel') : uiText('edit')}
          </Button>
        </Stack>
        <Typography variant="body2" color="text.secondary">
          {uiText('globalParameters')}
        </Typography>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
          <TextField
            fullWidth
            label={uiText('minterUrl')}
            helperText={t('dark.minterUrlHelp')}
            disabled={!editingConfiguration}
            value={field('client', 'baseUrl')}
            onChange={(e) => updateField('client', 'baseUrl', e.target.value)}
          />
          <TextField
            select
            label={uiText('darkAuthMode')}
            value={configuration.client?.authentication?.mode ?? 'legacy'}
            disabled={!editingConfiguration || Boolean(authentication.data?.credentialId)}
            onChange={(e) =>
              updateField('client', 'authentication', {
                ...configuration.client?.authentication,
                mode: e.target.value,
              })
            }
            sx={{ minWidth: 240 }}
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
            configurationEditing={editingConfiguration}
            authorityField={
              <TextField
                fullWidth
                label={uiText('authorityId')}
                helperText={uiText('darkAuthorityHelp')}
                disabled={!editingConfiguration}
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
          <Stack spacing={2}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
              {Object.entries(l1Formats).map(([schema, format]) => (
                <DarkL1TransformerSelect
                  key={schema}
                  client={client}
                  format={format}
                  defaultSchema={configuration.stage?.l1TransformerId == null ? schema : undefined}
                  help=""
                  editing={editingConfiguration}
                  value={configuration.stage?.l1TransformersBySchema?.[schema] ?? null}
                  onChange={(id) => {
                    const assignments = { ...configuration.stage?.l1TransformersBySchema }
                    if (id == null) delete assignments[schema]
                    else assignments[schema] = id
                    updateField('stage', 'l1TransformersBySchema', assignments)
                  }}
                />
              ))}
            </Stack>
            <DarkL1TransformerSelect
              client={client}
              value={configuration.stage?.l1TransformerId ?? null}
              editing={editingConfiguration}
              onChange={(id) => updateField('stage', 'l1TransformerId', id)}
            />
          </Stack>
        )}
        <Accordion disableGutters elevation={0} sx={{ border: 1, borderColor: 'divider' }}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography variant="body2">{uiText('darkAdvancedConfiguration')}</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Stack spacing={2}>
              <TextField
                label={uiText('authorityHeader')}
                disabled={!editingConfiguration}
                value={field('client', 'authHeaderName')}
                onChange={(e) => updateField('client', 'authHeaderName', e.target.value)}
              />
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
                <TextField
                  type="number"
                  label={uiText('retries')}
                  disabled={!editingConfiguration}
                  value={field('client', 'maxRetries')}
                  onChange={(e) => updateField('client', 'maxRetries', Number(e.target.value))}
                />
                <TextField
                  fullWidth
                  label={uiText('backoff')}
                  helperText={t('ui.darkBackoffHelp')}
                  disabled={!editingConfiguration}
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
                  helperText={uiText('darkOriginalSchema')}
                  disabled={!editingConfiguration}
                  value={field('stage', 'metadataMediaType')}
                  onChange={(e) => updateField('stage', 'metadataMediaType', e.target.value)}
                />
              </Stack>
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
                <TextField
                  type="number"
                  label={uiText('stagePageSize')}
                  disabled={!editingConfiguration}
                  value={field('stage', 'pageSize')}
                  onChange={(e) => updateField('stage', 'pageSize', Number(e.target.value))}
                />
                <TextField
                  type="number"
                  label={uiText('maxPages')}
                  disabled={!editingConfiguration}
                  value={field('stage', 'maxPagesPerRun')}
                  onChange={(e) => updateField('stage', 'maxPagesPerRun', Number(e.target.value))}
                />
                <TextField
                  type="number"
                  label={uiText('reserveBatchSize')}
                  disabled={!editingConfiguration}
                  value={field('stage', 'reserveBatchSize')}
                  onChange={(e) => updateField('stage', 'reserveBatchSize', Number(e.target.value))}
                />
                <TextField
                  type="number"
                  label={uiText('reconcilePageSize')}
                  disabled={!editingConfiguration}
                  value={field('reconcile', 'pageSize')}
                  onChange={(e) => updateField('reconcile', 'pageSize', Number(e.target.value))}
                />
              </Stack>
            </Stack>
          </AccordionDetails>
        </Accordion>
        {editingConfiguration && (
          <Button
            variant="contained"
            sx={{ alignSelf: 'flex-start' }}
            disabled={updateConfiguration.isPending}
            onClick={() => updateConfiguration.mutate(configuration)}
          >
            {t('common.save')}
          </Button>
        )}
        {updateConfiguration.isError && <Alert severity="error">{uiText('configurationSaveError')}</Alert>}
      </Stack>
    </Paper>
  )
}
