import { actionLabel } from './action-label'
import { IndexingProfiles, WorkerConfigurationDialog, type WorkerEditor } from './IndexingProfiles'
import { uiText } from '../../i18n'
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline'
import RefreshIcon from '@mui/icons-material/Refresh'
import SettingsIcon from '@mui/icons-material/Settings'
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward'
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward'
import { Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, MenuItem, Paper, Stack, Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import type { ApiClient } from '../../api/client'
import { ApiError } from '../../api/problem-detail'
import '../configurations/configuration-editor-i18n'
import type { ApplicationAction, ApplicationActionState, ApplicationActionUsage, IndexingProfileDraft } from '../../api/types'
import { queryKeys } from '../../api/query-keys'
import { useAuth } from '../../auth/AuthProvider'
import { useTranslation } from 'react-i18next'

const stateColor: Record<ApplicationActionState, 'success' | 'default' | 'warning' | 'error'> = { ENABLED: 'success', DISABLED: 'default', UNAVAILABLE: 'warning', INVALID_CONFIGURATION: 'error' }

export function ApplicationActionsPage({ client }: { client: ApiClient }) {
  const cache = useQueryClient(); const { user } = useAuth(); const canEdit = Boolean(user?.roles.includes('ADMIN'))
  const { t, i18n } = useTranslation()
  const query = useQuery({ queryKey: queryKeys.applicationActions, queryFn: () => client.applicationActions() })
  const workers = useQuery({ queryKey: queryKeys.workerConfigurations, queryFn: () => client.workerConfigurations() })
  const [search, setSearch] = useState(''); const [state, setState] = useState('ALL'); const [confirm, setConfirm] = useState<{ action: ApplicationAction; usage: ApplicationActionUsage } | null>(null); const [editing, setEditing] = useState<WorkerEditor | null>(null)
  const [created, setCreated] = useState('')
  const profiles = (workers.data ?? []).filter(worker => worker.engineType === 'legacy' && worker.definition.profile?.type === 'SOLR_INDEX')
  const otherWorkers = (workers.data ?? []).filter(worker => !profiles.includes(worker))
  const update = useMutation({ mutationFn: ({ action, enabled, configuration }: { action: ApplicationAction; enabled: boolean; configuration: Record<string, unknown> }) => client.updateApplicationAction(action.actionKey, enabled, configuration), onSuccess: () => { cache.invalidateQueries({ queryKey: queryKeys.applicationActions }); cache.invalidateQueries({ queryKey: queryKeys.capabilities }); setConfirm(null) } })
  const move = useMutation({ mutationFn: ({ action, direction }: { action: ApplicationAction; direction: 'UP' | 'DOWN' }) => client.moveApplicationAction(action.actionKey, direction), onSuccess: () => { cache.invalidateQueries({ queryKey: queryKeys.applicationActions }); cache.invalidateQueries({ queryKey: queryKeys.capabilities }) } })
  const updateWorker = useMutation({
    mutationFn: ({ editor, draft }: { editor: WorkerEditor; draft: IndexingProfileDraft }) => {
      const { worker, mode } = editor
      if (mode === 'edit' && worker.definition.profile?.origin !== 'ADMIN') {
        return client.updateWorkerConfiguration(worker.workerKey, draft.configuration)
      }
      return client.saveIndexingProfile(draft, mode === 'edit' ? worker.workerKey : undefined)
    },
    onSuccess: (_, { editor, draft }) => {
      if (editor.mode !== 'edit') setCreated(draft.name)
      cache.invalidateQueries({ queryKey: queryKeys.workerConfigurations })
      cache.invalidateQueries({ queryKey: queryKeys.applicationActions })
      cache.invalidateQueries({ queryKey: queryKeys.capabilities })
      cache.invalidateQueries({ queryKey: ['networks'] })
      setEditing(null)
    },
  })
  const openEditor = (editor: WorkerEditor) => {
    updateWorker.reset()
    setCreated('')
    setEditing(editor)
  }
  const refresh = useMutation({ mutationFn: () => client.refreshApplicationActions(), onSuccess: () => { cache.invalidateQueries({ queryKey: queryKeys.applicationActions }); cache.invalidateQueries({ queryKey: queryKeys.capabilities }); cache.invalidateQueries({ queryKey: queryKeys.workerConfigurations }) } })
  const stateLabel = (value: ApplicationActionState) => t(`actions.states.${value}`)
  const filtered = useMemo(() => (query.data || []).filter(action => (state === 'ALL' || action.state === state) && `${action.actionKey} ${action.definition.name || ''}`.toLowerCase().includes(search.toLowerCase())), [query.data, search, state])
  const toggle = async (action: ApplicationAction, enabled: boolean) => {
    if (!enabled) { setConfirm({ action, usage: await client.applicationActionUsage(action.actionKey) }); return }
    update.mutate({ action, enabled, configuration: action.configuration })
  }
  if (query.isLoading) return <CircularProgress />
  if (query.isError) return <Alert severity="error">{t('actions.loadError')}</Alert>
  return <Stack spacing={3}><Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" gap={2}><Box><Typography variant="h4">{t('actions.title')}</Typography><Typography color="text.secondary">{t('actions.activeEngine', { engine: query.data?.[0]?.engineType || t('actions.noActions') })}</Typography></Box>{canEdit && <Button startIcon={<RefreshIcon />} variant="outlined" disabled={refresh.isPending} onClick={() => refresh.mutate()}>{t('actions.refresh')}</Button>}</Stack>
    {(update.isError || move.isError || refresh.isError) && <Alert severity="error">{((update.error || move.error || refresh.error) as ApiError).message}</Alert>}
    {refresh.data && <Alert severity="success">{t('actions.refreshSuccess', refresh.data)}</Alert>}
    {profiles.length > 0 && <IndexingProfiles profiles={profiles} canEdit={canEdit} openEditor={openEditor} />}
    {created && <Alert severity="success" onClose={() => setCreated('')}>{t('indexProfiles.created', { name: created })}</Alert>}
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}><TextField label={t('common.search')} value={search} onChange={event => setSearch(event.target.value)} fullWidth /><TextField select label={t('common.state')} value={state} onChange={event => setState(event.target.value)} sx={{ minWidth: 220 }}><MenuItem value="ALL">{t('common.all')}</MenuItem>{(['ENABLED', 'DISABLED', 'UNAVAILABLE', 'INVALID_CONFIGURATION'] as ApplicationActionState[]).map(key => <MenuItem key={key} value={key}>{stateLabel(key)}</MenuItem>)}</TextField></Stack>
    <Paper variant="outlined"><Table><TableHead><TableRow><TableCell width={110}>{uiText('order')}</TableCell><TableCell>{t('common.action')}</TableCell><TableCell>{t('actions.key')}</TableCell><TableCell>{t('actions.workers')}</TableCell><TableCell>{t('common.state')}</TableCell><TableCell>{t('actions.lastSeen')}</TableCell><TableCell align="right">{t('actions.enabled')}</TableCell></TableRow></TableHead><TableBody>{filtered.map(action => { const position = (query.data || []).findIndex(item => item.actionKey === action.actionKey); const displayOrder = action.order ?? position; return <TableRow key={action.actionKey}><TableCell><Stack direction="row" alignItems="center" spacing={.25}><Typography variant="body2" fontWeight={700}>{displayOrder >= 0 ? displayOrder + 1 : '—'}</Typography><Tooltip title={uiText('moveUp')}><span><IconButton size="small" disabled={!canEdit || move.isPending || position <= 0} onClick={() => move.mutate({ action, direction: 'UP' })}><ArrowUpwardIcon fontSize="inherit" /></IconButton></span></Tooltip><Tooltip title={uiText('moveDown')}><span><IconButton size="small" disabled={!canEdit || move.isPending || position < 0 || position === (query.data || []).length - 1} onClick={() => move.mutate({ action, direction: 'DOWN' })}><ArrowDownwardIcon fontSize="inherit" /></IconButton></span></Tooltip></Stack></TableCell><TableCell><Typography fontWeight={600}>{actionLabel(t, action.actionKey, action.definition)}</Typography></TableCell><TableCell><code>{action.actionKey}</code></TableCell><TableCell>{(action.definition.workerKeys ?? action.definition.workers ?? []).map(worker => <Typography key={worker} variant="body2">{t(`actions.workerNames.${worker}`, { defaultValue: worker })}</Typography>)}</TableCell><TableCell><Chip size="small" label={stateLabel(action.state)} color={stateColor[action.state]} /></TableCell><TableCell>{formatDate(action.lastSeenAt, i18n.language)}</TableCell><TableCell align="right"><FormControlLabel label="" control={<Switch checked={action.enabled} disabled={!canEdit || !action.available || update.isPending} onChange={event => void toggle(action, event.target.checked)} />} /></TableCell></TableRow> })}</TableBody></Table></Paper>
    <Box>
      <Typography variant="h5" gutterBottom>{t('actions.workerConfigs')}</Typography>
      <Typography color="text.secondary" sx={{ mb: 1 }}>{t('actions.workerDescription')}</Typography>
      <Paper variant="outlined">
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>{t('common.worker')}</TableCell>
              <TableCell>{t('actions.bean')}</TableCell>
              <TableCell>{t('actions.lastSeen')}</TableCell>
              <TableCell align="right">{t('common.configuration')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {otherWorkers.map(worker => (
              <TableRow key={worker.workerKey}>
                <TableCell>
                  <Typography fontWeight={600}>{t(`actions.workerNames.${worker.workerKey}`, { defaultValue: worker.workerKey })}</Typography>
                  {!worker.available && <Chip size="small" label={t('common.unavailable')} color="warning" />}
                </TableCell>
                <TableCell><code>{worker.definition.beanName || '—'}</code></TableCell>
                <TableCell>{formatDate(worker.lastSeenAt, i18n.language)}</TableCell>
                <TableCell align="right">
                  {canEdit && worker.available === false && !worker.definition.profile
                    ? <RemoveWorkerConfiguration client={client} workerKey={worker.workerKey} />
                    : <Button size="small" startIcon={<SettingsIcon />} disabled={!worker.available}
                        onClick={() => openEditor({ worker, mode: 'edit' })}>{t('common.parameters')}</Button>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>
      {workers.isError && <Alert severity="error" sx={{ mt: 1 }}>{t('actions.workerLoadError')}</Alert>}
    </Box>
    <Dialog open={Boolean(confirm)} onClose={() => setConfirm(null)} maxWidth="sm" fullWidth><DialogTitle>{uiText('disable')} {confirm?.action.actionKey}</DialogTitle><DialogContent><Alert severity="warning" sx={{ mb: 2 }}>{uiText('disableWarning')}</Alert><Typography>{t('actions.affected', { networks: confirm?.usage.networkCount || 0, schedules: confirm?.usage.scheduleCount || 0 })}</Typography>{confirm?.usage.networks.map(network => <Typography key={network.id} variant="body2">• {network.acronym}: {network.relations.join(', ')}</Typography>)}</DialogContent><DialogActions><Button onClick={() => setConfirm(null)}>{uiText('cancel')}</Button><Button color="error" variant="contained" onClick={() => confirm && update.mutate({ action: confirm.action, enabled: false, configuration: confirm.action.configuration })}>{uiText('disable')}</Button></DialogActions></Dialog>
    {editing && <WorkerConfigurationDialog editor={editing} error={updateWorker.error} canEdit={canEdit} saving={updateWorker.isPending} onClose={() => setEditing(null)} onSave={draft => updateWorker.mutate({ editor: editing, draft })} />}
  </Stack>
}

function formatDate(value: string | null, locale: string) { return value ? new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value)) : '—' }

function RemoveWorkerConfiguration({ client, workerKey }: { client: ApiClient; workerKey: string }) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const [open, setOpen] = useState(false)
  const removal = useMutation({
    mutationFn: () => client.deleteWorkerConfiguration(workerKey),
    onSuccess: () => {
      setOpen(false)
      cache.invalidateQueries({ queryKey: queryKeys.workerConfigurations })
    },
  })
  const close = () => {
    if (removal.isPending) return
    setOpen(false)
    if (removal.isError) cache.invalidateQueries({ queryKey: queryKeys.workerConfigurations })
    removal.reset()
  }
  const label = t('workerRemoval.label', { worker: workerKey })
  return <>
    <Tooltip title={label}>
      <IconButton size="small" color="error" aria-label={label} onClick={() => setOpen(true)}>
        <DeleteOutlineIcon />
      </IconButton>
    </Tooltip>
    <Dialog open={open} onClose={close} maxWidth="sm">
      <DialogTitle>{t('workerRemoval.title')}</DialogTitle>
      <DialogContent>
        <Typography>{t('workerRemoval.description', { worker: workerKey })}</Typography>
        {removal.isError && <Alert severity="error" sx={{ mt: 2 }}>{t('workerRemoval.error')}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button autoFocus disabled={removal.isPending} onClick={close}>{t('common.cancel')}</Button>
        <Button color="error" variant="contained" disabled={removal.isPending || removal.isError}
          onClick={() => removal.mutate()}>{t('workerRemoval.confirm')}</Button>
      </DialogActions>
    </Dialog>
  </>
}
