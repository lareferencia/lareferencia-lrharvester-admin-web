import { Box, Stack, Typography } from '@mui/material'
import { useTranslation } from 'react-i18next'
import type { EvaluationStep, RulePreviewOccurrence } from '../../api/types'
import { occurrenceText } from './rule-panel-messages'

const prefix = 'configurationEditor.preview.'
const visibleValues = 5

export function OccurrenceList({ entries, includeDiagnostics = false, comparison = false }: {
  entries: RulePreviewOccurrence[]
  includeDiagnostics?: boolean
  comparison?: boolean
}) {
  const { t } = useTranslation()
  const positive = comparison ? 'matchesValue' : 'accepted'
  const negative = comparison ? 'doesNotMatch' : 'rejected'
  function list(values: RulePreviewOccurrence[]) {
    return <Stack component="ul" spacing={0.5} sx={{ m: 0, pl: 2.5 }}>
      {values.map((entry, index) => <Typography component="li" key={index} variant="body2" sx={{ overflowWrap: 'anywhere' }}>
        {occurrenceText(t, entry)}
        {(!entry.diagnostic || includeDiagnostics) && <> · {t(prefix + (entry.valid ? positive : negative))}</>}
      </Typography>)}
    </Stack>
  }
  if (!entries.length) return null
  if (!comparison || entries.length <= visibleValues) return list(entries)
  return <>
    {list(entries.slice(0, visibleValues))}
    <details>
      <summary>{t(prefix + 'showMoreValues', { count: entries.length - visibleValues })}</summary>
      {list(entries.slice(visibleValues))}
    </details>
  </>
}

type StepProps = { step: EvaluationStep; occurrences: RulePreviewOccurrence[] }

function Step({ step, occurrences }: StepProps) {
  const { t } = useTranslation()
  const values = step.values
  return <Stack spacing={0.5} sx={{ borderLeft: 1, borderColor: 'divider', pl: 1.5, overflowWrap: 'anywhere' }}>
    <Typography variant="body2"><strong>{step.label}</strong> · {t(prefix + (step.valid ? 'stepTrue' : 'stepFalse'))}</Typography>
    {values && <>
      <Typography variant="body2" color="text.secondary">
        {values.total ? t(prefix + 'matchSummary', values) : t(prefix + 'noValues')}
        {' · '}{t('configurationEditor.quantifier')}: {t('configurationEditor.quantifiers.' + values.quantifier)}
      </Typography>
      <OccurrenceList comparison entries={occurrences.slice(values.offset, values.offset + values.total)} />
    </>}
    {step.children.map((child, index) => <Step key={index} step={child} occurrences={occurrences} />)}
  </Stack>
}

export function EvaluationDetails(props: StepProps) {
  const { t } = useTranslation()
  return <Box>
    <Typography variant="subtitle2" sx={{ mb: 1 }}>{t(prefix + 'howEvaluated')}</Typography>
    <Step {...props} />
  </Box>
}
