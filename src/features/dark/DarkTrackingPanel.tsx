import { uiText, uiLocale } from '../../i18n'
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ApiClient } from '../../api/client'
import { queryKeys } from '../../api/query-keys'
import type { DarkManualCommand, DarkPreviewResponse, DarkRecord } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'

const stateColors: Record<string, 'success' | 'warning' | 'error' | 'info' | 'default'> = {
  PUBLISHED: 'success',
  ERROR: 'error',
  RESERVED: 'warning',
  UPDATE: 'warning',
  DRAFT: 'info',
  TOMBSTONE: 'default',
}

export function DarkTrackingPanel({ client }: { client: ApiClient }) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const { user } = useAuth()
  const canOperate = user?.roles.includes('ADMIN') === true
  const locale = uiLocale()
  const numbers = useMemo(() => new Intl.NumberFormat(locale), [locale])
  const [state, setState] = useState('')
  const [q, setQ] = useState('')
  const [naan, setNaan] = useState('')
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(50)
  const params = useMemo(() => {
    const value = new URLSearchParams({ page: String(page), size: String(size) })
    if (state) value.set('state', state)
    if (naan) value.set('arkNaan', naan)
    if (q.trim()) value.set('q', q.trim())
    return value
  }, [state, naan, q, page, size])
  const summary = useQuery({
    queryKey: queryKeys.darkSummary(naan || undefined),
    queryFn: () => client.darkSummary(naan || undefined),
    refetchInterval: 10_000,
  })
  const records = useQuery({
    queryKey: queryKeys.darkRecords(params.toString()),
    queryFn: () => client.darkRecords(params),
    refetchInterval: 10_000,
  })
  const authentication = useQuery({
    queryKey: ['dark-authentication'],
    queryFn: () => client.darkAuthentication(),
    enabled: canOperate,
    refetchInterval: 10_000,
  })
  const modificationsPaused =
    authentication.data?.registrationStatus === 'pending_registration' ||
    authentication.data?.registrationStatus === 'unavailable' ||
    (authentication.data?.mode === 'dark2' && authentication.data.registrationStatus !== 'enabled')
  const [selected, setSelected] = useState<DarkRecord[]>([])
  const [confirmStage, setConfirmStage] = useState(false)
  const [preview, setPreview] = useState<DarkPreviewResponse | null>(null)
  const [activeCommand, setActiveCommand] = useState<DarkManualCommand | null>(null)
  const selectionNaan = selected[0]?.arkNaan
  const selectedIds = selected.map((record) => record.oaiId)
  const stageEligible =
    !modificationsPaused &&
    selected.length > 0 &&
    selected.every(
      (record) =>
        ['RESERVED', 'PUBLISHED', 'ERROR'].includes(record.state) &&
        record.ark &&
        record.sourceNetworkId &&
        record.sourceSnapshotId,
    )
  const reconcileEligible = selected.length > 0 && selected.every((record) => record.ark)
  const refresh = () => {
    void cache.invalidateQueries({ queryKey: queryKeys.darkRecords(params.toString()) })
    void cache.invalidateQueries({ queryKey: queryKeys.darkSummary(naan || undefined) })
  }
  const previewMutation = useMutation({
    mutationFn: () => client.darkPreview(selectionNaan!, selectedIds),
    onSuccess: setPreview,
  })
  const stageMutation = useMutation({
    mutationFn: () => client.darkStage(selectionNaan!, selectedIds),
    onSuccess: (command) => {
      setActiveCommand(command)
      setConfirmStage(false)
    },
  })
  const reconcileMutation = useMutation({
    mutationFn: () => client.darkReconcile(selectionNaan!, selectedIds),
    onSuccess: setActiveCommand,
  })
  const command = useQuery({
    queryKey: queryKeys.darkCommand(activeCommand?.commandId ?? 'none'),
    queryFn: () => client.darkCommand(activeCommand!.commandId),
    enabled: Boolean(activeCommand) && ['QUEUED', 'RUNNING'].includes(activeCommand!.status),
    refetchInterval: 1500,
  })
  useEffect(() => {
    if (command.data) {
      setActiveCommand(command.data)
      if (!['QUEUED', 'RUNNING'].includes(command.data.status)) refresh()
    }
  }, [command.data])
  useEffect(() => {
    setSelected((current) =>
      current.filter((chosen) =>
        records.data?.items.some(
          (record) => record.arkNaan === chosen.arkNaan && record.oaiId === chosen.oaiId,
        ),
      ),
    )
  }, [records.data])
  const toggle = (record: DarkRecord) =>
    setSelected((current) =>
      current.some((item) => item.oaiId === record.oaiId && item.arkNaan === record.arkNaan)
        ? current.filter((item) => item.oaiId !== record.oaiId || item.arkNaan !== record.arkNaan)
        : current.length < 100 && (!current.length || current[0].arkNaan === record.arkNaan)
          ? [...current, record]
          : current,
    )
  if (summary.isLoading || records.isLoading) return <CircularProgress aria-label={t('common.loading')} />
  if (summary.isError || records.isError || !summary.data || !records.data)
    return <Alert severity="error">{t('dark.loadError')}</Alert>
  const stateCount = (key: string) => summary.data.states.find((item) => item.state === key)?.count ?? 0
  const naanStates = ['RESERVED', 'DRAFT', 'UPDATE', 'PUBLISHED', 'TOMBSTONE', 'ERROR']
  const naanStateCount = (naan: string, stateName: string) =>
    (summary.data.naanStates ?? []).find((item) => item.arkNaan === naan && item.state === stateName)
      ?.count ?? 0
  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <Paper variant="outlined" sx={{ p: 2, minWidth: 145 }}>
          <Typography variant="caption">{t('dark.total')}</Typography>
          <Typography variant="h5" fontWeight={800}>
            {numbers.format(summary.data.total)}
          </Typography>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2, minWidth: 145 }}>
          <Typography variant="caption">{t('dark.published')}</Typography>
          <Typography variant="h5" color="success.main" fontWeight={800}>
            {numbers.format(stateCount('PUBLISHED'))}
          </Typography>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2, minWidth: 145 }}>
          <Typography variant="caption">{t('dark.pending')}</Typography>
          <Typography variant="h5" color="warning.main" fontWeight={800}>
            {numbers.format(stateCount('RESERVED') + stateCount('DRAFT') + stateCount('UPDATE'))}
          </Typography>
        </Paper>
        <Paper variant="outlined" sx={{ p: 2, minWidth: 145 }}>
          <Typography variant="caption">{t('dark.errors')}</Typography>
          <Typography variant="h5" color="error.main" fontWeight={800}>
            {numbers.format(stateCount('ERROR'))}
          </Typography>
        </Paper>
      </Stack>
      <Paper variant="outlined" sx={{ overflow: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>{t('dark.naan')}</TableCell>
              {naanStates.map((item) => (
                <TableCell key={item} align="right">
                  {t(`dark.states.${item}`)}
                </TableCell>
              ))}
              <TableCell align="right">{t('dark.total')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {summary.data.naans.map((item) => (
              <TableRow key={item.arkNaan} hover>
                <TableCell sx={{ fontWeight: 700 }}>{item.arkNaan}</TableCell>
                {naanStates.map((stateName) => (
                  <TableCell key={stateName} align="right">
                    {numbers.format(naanStateCount(item.arkNaan, stateName))}
                  </TableCell>
                ))}
                <TableCell align="right" sx={{ fontWeight: 700 }}>
                  {numbers.format(item.total)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <TextField
          size="small"
          fullWidth
          label={t('dark.search')}
          value={q}
          onChange={(event) => {
            setQ(event.target.value)
            setPage(0)
          }}
        />
        <FormControl size="small" sx={{ minWidth: 190 }}>
          <InputLabel id="dark-naan-filter">{t('dark.naan')}</InputLabel>
          <Select
            labelId="dark-naan-filter"
            label={t('dark.naan')}
            value={naan}
            onChange={(event) => {
              setNaan(event.target.value)
              setPage(0)
            }}
          >
            <MenuItem value="">{t('common.all')}</MenuItem>
            {summary.data.naans.map((item) => (
              <MenuItem key={item.arkNaan} value={item.arkNaan}>
                {item.arkNaan} ({numbers.format(item.total)})
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 190 }}>
          <InputLabel id="dark-state-filter">{t('common.state')}</InputLabel>
          <Select
            labelId="dark-state-filter"
            label={t('common.state')}
            value={state}
            onChange={(event) => {
              setState(event.target.value)
              setPage(0)
            }}
          >
            <MenuItem value="">{t('common.all')}</MenuItem>
            {['RESERVED', 'DRAFT', 'UPDATE', 'PUBLISHED', 'TOMBSTONE', 'ERROR'].map((item) => (
              <MenuItem key={item} value={item}>
                {t(`dark.states.${item}`)}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Stack>
      <Paper variant="outlined" sx={{ p: 1.5 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} gap={1} alignItems={{ md: 'center' }}>
          <Typography variant="body2" sx={{ flex: 1 }}>
            {uiText('darkSelection', {
              count: selected.length,
              naan: selectionNaan ? ` · NAAN ${selectionNaan}` : '',
            })}
          </Typography>
          {canOperate && (
            <>
              <Tooltip title={stageEligible ? '' : uiText('stageEligibility')}>
                <span>
                  <Button
                    variant="contained"
                    disabled={!stageEligible || stageMutation.isPending}
                    onClick={() => setConfirmStage(true)}
                  >
                    {uiText('sendUpdate')}
                  </Button>
                </span>
              </Tooltip>
              <Tooltip title={reconcileEligible ? '' : uiText('arkRequired')}>
                <span>
                  <Button
                    variant="outlined"
                    disabled={!reconcileEligible || reconcileMutation.isPending}
                    onClick={() => reconcileMutation.mutate()}
                  >
                    {uiText('reconcile')}
                  </Button>
                </span>
              </Tooltip>
              <Button
                variant="text"
                disabled={!selected.length || previewMutation.isPending}
                onClick={() => previewMutation.mutate()}
              >
                {uiText('preview')}
              </Button>
            </>
          )}
        </Stack>
        {(previewMutation.isError || stageMutation.isError || reconcileMutation.isError) && (
          <Alert severity="error" sx={{ mt: 1 }}>
            {uiText('operationError')}
          </Alert>
        )}
        {activeCommand && (
          <Alert
            severity={
              activeCommand.status === 'FAILED'
                ? 'error'
                : activeCommand.status === 'PARTIAL'
                  ? 'warning'
                  : 'info'
            }
            sx={{ mt: 1 }}
          >
            {uiText('darkProgress', {
              ...activeCommand,
              action: activeCommand.action === 'STAGE' ? uiText('sendUpdate') : uiText('reconcile'),
              status: t(`ui.${activeCommand.status}`, { defaultValue: activeCommand.status }),
            })}
          </Alert>
        )}
      </Paper>
      <Paper variant="outlined" sx={{ overflow: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              {canOperate && <TableCell padding="checkbox" />}
              <TableCell>{t('dark.naan')}</TableCell>
              <TableCell>{uiText('sourceOrigin')}</TableCell>
              <TableCell>{t('dark.oaiId')}</TableCell>
              <TableCell>{t('dark.ark')}</TableCell>
              <TableCell>{t('common.state')}</TableCell>
              <TableCell>{t('dark.updated')}</TableCell>
              <TableCell>{t('dark.error')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {records.data.items.map((record) => {
              const checked = selected.some(
                (item) => item.arkNaan === record.arkNaan && item.oaiId === record.oaiId,
              )
              const incompatible = Boolean(selectionNaan && selectionNaan !== record.arkNaan)
              return (
                <TableRow key={`${record.arkNaan}:${record.oaiId}`} hover selected={checked}>
                  {canOperate && (
                    <TableCell padding="checkbox">
                      <Checkbox
                        size="small"
                        checked={checked}
                        slotProps={{
                          input: { 'aria-label': t('darkTracking.selectRecord', { id: record.oaiId }) },
                        }}
                        disabled={incompatible || (!checked && selected.length >= 100)}
                        onChange={() => toggle(record)}
                      />
                    </TableCell>
                  )}
                  <TableCell>{record.arkNaan}</TableCell>
                  <TableCell>
                    {record.sourceNetworkAcronym
                      ? `${record.sourceNetworkAcronym} (#${record.sourceNetworkId})`
                      : record.sourceNetworkId
                        ? `#${record.sourceNetworkId}`
                        : '—'}{' '}
                    {record.sourceSnapshotId &&
                      `· ${t('darkEvaluation.snapshot', { id: record.sourceSnapshotId })}`}
                  </TableCell>
                  <TableCell sx={{ minWidth: 260 }}>{record.oaiId}</TableCell>
                  <TableCell>{record.ark ?? '—'}</TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      color={stateColors[record.state] ?? 'default'}
                      label={t(`dark.states.${record.state}`, {
                        defaultValue: t('darkTracking.unknownState', { state: record.state }),
                      })}
                    />
                  </TableCell>
                  <TableCell>{new Date(record.updatedAt).toLocaleString(locale)}</TableCell>
                  <TableCell
                    sx={{ maxWidth: 360, color: record.lastError ? 'error.main' : 'text.secondary' }}
                  >
                    {record.lastError ? <RecordIssue value={record.lastError} /> : '—'}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
        {records.data.items.length === 0 && (
          <Typography sx={{ p: 3 }} color="text.secondary">
            {t('dark.empty')}
          </Typography>
        )}
        <TablePagination
          component="div"
          count={records.data.totalElements}
          page={page}
          rowsPerPage={size}
          onPageChange={(_, nextPage) => setPage(nextPage)}
          onRowsPerPageChange={(event) => {
            setSize(Number(event.target.value))
            setPage(0)
          }}
          rowsPerPageOptions={[25, 50, 100]}
          labelRowsPerPage={uiText('rowsPerPage')}
          labelDisplayedRows={({ from, to, count }) =>
            uiText('paginationRange', {
              from: numbers.format(from),
              to: numbers.format(to),
              count:
                count === -1 ? uiText('paginationMore', { to: numbers.format(to) }) : numbers.format(count),
            })
          }
          getItemAriaLabel={(type) =>
            uiText(
              ({ first: 'firstPage', last: 'lastPage', next: 'nextPage', previous: 'previousPage' } as const)[
                type
              ],
            )
          }
        />
      </Paper>
      <Dialog open={confirmStage} onClose={() => setConfirmStage(false)}>
        <DialogTitle>{uiText('confirmStage')}</DialogTitle>
        <DialogContent>
          {uiText('darkStageHelp', { count: selected.length, naan: selectionNaan })}
          {selected.some((record) => record.lastError?.includes('MODIFICATION_OUTCOME_UNKNOWN')) && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              {uiText('darkUnknownOutcomeWarning')}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmStage(false)}>{uiText('cancel')}</Button>
          <Button
            variant="contained"
            onClick={() => stageMutation.mutate()}
            disabled={stageMutation.isPending}
          >
            {uiText('sendUpdate')}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={Boolean(preview)} onClose={() => setPreview(null)} fullWidth maxWidth="md">
        <DialogTitle>{uiText('darkPreview')}</DialogTitle>
        <DialogContent>
          <Stack spacing={1}>
            {preview?.items.map((item) => (
              <Paper key={item.oaiId} variant="outlined" sx={{ p: 1 }}>
                <Typography fontWeight={700}>{item.oaiId}</Typography>
                {item.eligible ? (
                  <Typography variant="body2" color="text.secondary">
                    {`${item.targetUrl} · L1 ${item.l1Bytes ?? 0} B · L2 ${item.l2Bytes ?? 0} B`}
                  </Typography>
                ) : (
                  <Box sx={{ color: 'error.main' }}>
                    <RecordIssue value={item.error ?? ''} />
                  </Box>
                )}
                {item.eligible && item.minimalMetadata != null && (
                  <details>
                    <summary>{uiText('darkL1Metadata')}</summary>
                    <Box component="pre" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                      {JSON.stringify(item.minimalMetadata, null, 2)}
                    </Box>
                  </details>
                )}
                {item.eligible && item.originalMetadata && (
                  <details>
                    <summary>{item.sourceXml ? uiText('darkConverted') : uiText('darkL2Metadata')} {item.metadataSchema}</summary>
                    <Box component="pre" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: '45vh', overflow: 'auto' }}>
                      {item.originalMetadata}
                    </Box>
                  </details>
                )}
                {item.eligible && item.sourceXml && (
                  <details>
                    <summary>{uiText('darkSourceXml')} · {item.sourceSchema}</summary>
                    <Box component="pre" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: '45vh', overflow: 'auto' }}>
                      {item.sourceXml}
                    </Box>
                  </details>
                )}
              </Paper>
            ))}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPreview(null)}>{uiText('close')}</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  )
}

/** Both structured tracking errors and older text diagnostics can occur in the same catalog. */
function RecordIssue({ value }: { value: string }) {
  const { t } = useTranslation()
  let keys: string[] = []
  let detail = value
  if (value.startsWith('{')) {
    try {
      const error = JSON.parse(value)
      keys = [error.code, error.category].filter((key): key is string => typeof key === 'string' && !!key)
      if (typeof error.message === 'string') detail = [error.code, error.message].filter(Boolean).join(': ')
    } catch {
      // Keep the original diagnostic if the stored data is incomplete.
    }
  } else {
    const code = /^([A-Z][A-Z_]+):/.exec(value)?.[1]
    if (code) keys = [code]
  }
  const label = t([...keys.map((key) => `darkTracking.errors.${key}`), 'darkTracking.recordedError'])
  if (!detail) return <>{label}</>
  return (
    <details>
      <summary>{label}</summary>
      {detail}
    </details>
  )
}
