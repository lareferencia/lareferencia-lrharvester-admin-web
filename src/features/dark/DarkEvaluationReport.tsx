import {
  Alert,
  Box,
  LinearProgress,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import { useTranslation } from 'react-i18next'
import type { CoverageField, DarkEvaluation } from '../../api/types'

const sources = ['TRANSFORMER', 'LANDING_PAGE', 'OAI_HOST', 'HANDLE', 'DOI', 'OTHER'] as const
const fields: CoverageField[] = ['title', 'authors', 'year', 'resource_type', 'language', 'publisher', 'rights', 'alternate_identifiers']

export function DarkEvaluationReport({ run, profileName }: { run: DarkEvaluation; profileName: string }) {
  const { t, i18n } = useTranslation()
  const { source, report } = run
  const number = (value: number) => value.toLocaleString(i18n.language)
  const percent = (count: number, total: number) =>
    total
      ? (count / total).toLocaleString(i18n.language, { style: 'percent', maximumFractionDigits: 1 })
      : '—'
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
      <Stack spacing={2.5}>
        <div>
          <Typography variant="h6">{t('darkEvaluation.results')}</Typography>
          <Typography variant="body2" color="text.secondary">
            {source.network} · {t('darkEvaluation.snapshot', { id: source.snapshotId })} · {profileName}
          </Typography>
        </div>
        <Box role="status">
          <Typography variant="body2" sx={{ mb: 0.75 }}>
            {t(`darkEvaluation.state.${run.state}`, {
              processed: number(report.processed),
              records: t('darkEvaluation.activeRecords', { count: source.total }),
            })}
          </Typography>
          {run.state === 'RUNNING' && (
            <LinearProgress
              aria-label={t('darkEvaluation.results')}
              variant="determinate"
              value={source.total ? Math.min(100, (100 * report.processed) / source.total) : 0}
            />
          )}
        </Box>
        {run.error && (
          <Alert severity="error">
            <details><summary>{t('darkEvaluation.technicalDetail')}</summary>{run.error}</details>
          </Alert>
        )}
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={{ xs: 1, sm: 5 }}>
          <div>
            <Typography variant="body2">{t('darkEvaluation.ready')}</Typography>
            <Typography variant="h5" color="success.main">
              {number(report.ready)}{' '}
              <Typography component="span" variant="body2">
                ({percent(report.ready, report.processed)})
              </Typography>
            </Typography>
          </div>
          <div>
            <Typography variant="body2">{t('darkEvaluation.failed')}</Typography>
            <Typography variant="h5">{number(report.processed - report.ready)}</Typography>
          </div>
        </Stack>
        {report.failures.length > 0 && (
          <Box sx={{ overflowX: 'auto' }}>
            <Typography variant="subtitle1" fontWeight={700}>
              {t('darkEvaluation.reasons')}
            </Typography>
            <Table size="small" aria-label={t('darkEvaluation.reasons')}>
              <TableHead>
                <TableRow>
                  <TableCell>{t('darkEvaluation.reason')}</TableCell>
                  <TableCell align="right">{t('darkEvaluation.records')}</TableCell>
                  <TableCell>{t('darkEvaluation.examples')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {report.failures.map((failure) => (
                  <TableRow key={failure.reason}>
                    <TableCell>{t(`darkEvaluation.reasonNames.${failure.reason}`)}</TableCell>
                    <TableCell align="right">{number(failure.count)}</TableCell>
                    <TableCell>
                      <details>
                        <summary>
                          {t('darkEvaluation.showExamples', { count: failure.examples.length })}
                        </summary>
                        {failure.examples.map((example) => (
                          <Box key={example.oaiId} sx={{ my: 1, overflowWrap: 'anywhere' }}>
                            <Typography variant="body2">{example.oaiId}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {t('darkEvaluation.technicalDetail')} · {example.detail}
                            </Typography>
                          </Box>
                        ))}
                      </details>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
        {report.targetSources && (
          <div>
            <Typography variant="subtitle1" fontWeight={700}>
              {t('darkEvaluation.targets')}
            </Typography>
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small" aria-label={t('darkEvaluation.targets')}>
                <TableHead>
                  <TableRow>
                    <TableCell>{t('darkEvaluation.criterion')}</TableCell>
                    <TableCell align="right">{t('darkEvaluation.records')}</TableCell>
                    <TableCell align="right">%</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {sources.map((source) => (
                    <TableRow key={source}>
                      <TableCell>{t(`darkEvaluation.sources.${source}`)}</TableCell>
                      <TableCell align="right">{number(report.targetSources?.[source] ?? 0)}</TableCell>
                      <TableCell align="right">{percent(report.targetSources?.[source] ?? 0, report.ready)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          </div>
        )}
        <div>
          <Typography variant="subtitle1" fontWeight={700}>
            {t('darkEvaluation.coverage')}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t('darkEvaluation.coverageHelp', { ready: number(report.ready) })}
          </Typography>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small" aria-label={t('darkEvaluation.coverage')}>
              <TableHead>
                <TableRow>
                  <TableCell>{t('darkEvaluation.field')}</TableCell>
                  <TableCell align="right">{t('darkEvaluation.records')}</TableCell>
                  <TableCell align="right">%</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {fields.map((field) => (
                  <TableRow key={field}>
                    <TableCell>{t(`darkEvaluation.fields.${field}`)}</TableCell>
                    <TableCell align="right">{number(report.coverage[field] ?? 0)}</TableCell>
                    <TableCell align="right">{percent(report.coverage[field] ?? 0, report.ready)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        </div>
      </Stack>
    </Paper>
  )
}
