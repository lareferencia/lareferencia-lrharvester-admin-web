import {
  Alert,
  Autocomplete,
  Button,
  CircularProgress,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import type { ApiClient } from '../../api/client'
import { ApiError } from '../../api/problem-detail'
import type { DarkEvaluation } from '../../api/types'
import { DarkL1TransformerSelect, defaultL1Label, useDarkTransformers } from './DarkL1TransformerSelect'
import { DarkEvaluationReport } from './DarkEvaluationReport'
import { networksForEvaluation } from './darkNetworks'
import { uiText } from '../../i18n'

export function DarkCollectionEvaluation({ client }: { client: ApiClient }) {
  const { t, i18n } = useTranslation()
  const cache = useQueryClient()
  const [params, setParams] = useSearchParams()
  const runId = params.get('evaluation')
  const [selectedNetwork, setNetworkId] = useState<number | null>()
  // An explicit null selects the packaged template for the source format, including when a saved profile exists.
  const [override, setOverride] = useState<number | null | undefined>(undefined)
  const configuration = useQuery({
    queryKey: ['dark-configuration'],
    queryFn: () => client.darkConfiguration(),
  })
  const networks = useQuery({
    queryKey: ['dark-evaluation-networks'],
    queryFn: () => networksForEvaluation(client),
  })
  const profiles = useDarkTransformers(client)
  const status = useQuery({
    queryKey: ['dark-evaluation', runId],
    queryFn: () => client.darkEvaluation(runId!),
    enabled: !!runId,
    retry: false,
    refetchInterval: (query) => {
      const error = query.state.error
      if (error instanceof ApiError && error.status === 404) return false
      return query.state.data?.state === 'RUNNING' ? 1200 : false
    },
  })
  const networkId = selectedNetwork === undefined ? status.data?.source.networkId : selectedNetwork
  const source = useQuery({
    queryKey: ['dark-evaluation-source', networkId],
    queryFn: () => client.darkEvaluationSource(networkId!),
    enabled: networkId != null,
    retry: false,
  })
  const stage = configuration.data?.configuration.stage
  const exception = networkId == null ? undefined : stage?.l1TransformersByNetwork?.[networkId]
  const configuredId = exception ?? stage?.l1TransformersBySchema?.[source.data?.sourceSchema ?? ''] ?? stage?.l1TransformerId ?? null
  const transformerId = override !== undefined ? override
    : selectedNetwork === undefined && status.data ? status.data.transformerId : configuredId
  const start = useMutation({
    mutationFn: () => client.startDarkEvaluation(networkId!, source.data!.snapshotId, transformerId),
    onSuccess: (run: DarkEvaluation) => {
      cache.setQueryData(['dark-evaluation', run.id], run)
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          next.set('evaluation', run.id)
          return next
        },
        { replace: true },
      )
    },
    onError: (error) => {
      if (error instanceof ApiError && error.problem.code === 'SNAPSHOT_CHANGED') void source.refetch()
    },
  })
  function message(error: Error) {
    const key = error instanceof ApiError && error.problem.code
    if (key && i18n.exists(`darkEvaluation.errors.${key}`)) return t(`darkEvaluation.errors.${key}`)
    return (
      <>
        {t('darkEvaluation.errors.requestFailed')}
        <details><summary>{t('darkEvaluation.technicalDetail')}</summary>{error.message}</details>
      </>
    )
  }
  const expired = status.error instanceof ApiError && status.error.status === 404
  const busy = start.isPending || (!expired && status.data?.state === 'RUNNING')
  const profileAvailable =
    transformerId == null || profiles.data?.some((option) => option.id === transformerId)
  const run = expired ? undefined : status.data
  return (
    <Stack spacing={2.5}>
      <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
        <Stack spacing={2}>
          <div>
            <Typography variant="h6">{t('darkEvaluation.collection')}</Typography>
            <Typography variant="body2" color="text.secondary">
              {t('darkEvaluation.help')}
            </Typography>
          </div>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
            <Autocomplete
              fullWidth
              options={networks.data ?? []}
              disabled={busy}
              loading={networks.isLoading}
              value={networks.data?.find((option) => option.id === networkId) ?? null}
              getOptionLabel={(option) => `${option.acronym} · ${option.name}`}
              isOptionEqualToValue={(option, value) => option.id === value.id}
              onChange={(_, option) => {
                start.reset()
                if (networkId != null) setOverride(undefined)
                setNetworkId(option?.id ?? null)
              }}
              renderInput={(input) => <TextField {...input} label={t('darkEvaluation.network')} />}
            />
            <DarkL1TransformerSelect
              client={client}
              value={transformerId}
              defaultSchema={source.data?.sourceSchema}
              editing={!busy && !!configuration.data}
              help={t('darkEvaluation.profileHelp')}
              onChange={(id) => {
                start.reset()
                setOverride(id)
              }}
            />
          </Stack>
          {source.data && (
            <Stack direction="row" alignItems="center" spacing={1}>
              <Typography variant="body2">
                {exception ? uiText('darkException') : uiText('darkConfigured')} · {configuredId == null
                  ? defaultL1Label(source.data.sourceSchema)
                  : profiles.data?.find(profile => profile.id === configuredId)?.name ?? '#' + configuredId}
                {' · L2 '}{stage?.l2FormatsBySchema?.[source.data.sourceSchema ?? ''] ?? source.data.sourceSchema}
              </Typography>
              {configuredId !== transformerId && (
                <Button disabled={busy} onClick={() => setOverride(configuredId)}>{uiText('darkUseConfigured')}</Button>
              )}
            </Stack>
          )}
          {source.isFetching && !source.data && <CircularProgress size={20} aria-label={t('common.loading')} />}
          {source.data && (
            <Typography variant="body2">
              {t('darkEvaluation.source', {
                id: source.data.snapshotId,
                records: t('darkEvaluation.activeRecords', { count: source.data.total }),
              })}
            </Typography>
          )}
          {(networks.isError || configuration.isError) && (
            <Alert severity="error">{t('darkEvaluation.loadError')}</Alert>
          )}
          {source.error && <Alert severity="warning">{message(source.error)}</Alert>}
          {start.error && <Alert severity="error">{message(start.error)}</Alert>}
          <Button
            variant="contained"
            sx={{ alignSelf: 'flex-start' }}
            disabled={
              busy ||
              !source.data ||
              source.isError ||
              !configuration.data ||
              !profiles.data ||
              !profileAvailable
            }
            onClick={() => start.mutate()}
          >
            {t('darkEvaluation.start')}
          </Button>
        </Stack>
      </Paper>
      {status.isLoading && <CircularProgress size={24} aria-label={t('common.loading')} />}
      {status.error && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" onClick={() => void status.refetch()}>
              {t('ui.retryRead')}
            </Button>
          }
        >
          {message(status.error)}
        </Alert>
      )}
      {run && (
        <DarkEvaluationReport
          run={run}
          profileName={
            run.transformerId == null
              ? defaultL1Label(run.source.sourceSchema)
              : (profiles.data?.find((option) => option.id === run.transformerId)?.name ??
                `#${run.transformerId}`)
          }
        />
      )}
    </Stack>
  )
}
