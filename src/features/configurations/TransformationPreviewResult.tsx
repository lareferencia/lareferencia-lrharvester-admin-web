import { useMemo } from 'react'
import { Alert, Box, Stack, Typography } from '@mui/material'
import { useTranslation } from 'react-i18next'
import type { RulePreviewResult } from '../../api/types'
import { compareXmlValues, unmatchedOccurrences } from './xml-value-changes'

const prefix = 'configurationEditor.preview.'
type Transformation = Extract<RulePreviewResult, { xml: string }>

function ValueColumn({ side, values, other }: { side: 'before' | 'after'; values: string[]; other: string[] }) {
  const { t } = useTranslation()
  const marked = unmatchedOccurrences(values, other)
  return <Box sx={{ flex: 1, minWidth: 0 }}>
    <Typography variant="caption" color="text.secondary">{t(prefix + side)}</Typography>
    {values.length === 0
      ? <Typography variant="body2">{t(prefix + 'noOccurrence')}</Typography>
      : <Box component="ol" sx={{ m: 0, pl: 3 }}>
          {values.map((value, i) => <Typography component="li" variant="body2" key={i}
            sx={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap', fontWeight: marked[i] ? 600 : 400 }}>
            {value === '' ? t(prefix + 'emptyValue') : value.trim() ? value : JSON.stringify(value)}
          </Typography>)}
        </Box>}
  </Box>
}

export function TransformationPreviewResult({ xml, result, identifier }: {
  xml: string; result: Transformation; identifier: string
}) {
  const { t, i18n } = useTranslation()
  const number = new Intl.NumberFormat(i18n.language, {minimumFractionDigits:2, maximumFractionDigits:20})
  const display = (v: unknown) => typeof v === "number" ? number.format(v) : JSON.stringify(v) ?? "—"
  const changes = useMemo(() => result.xmlChanged ? compareXmlValues(xml, result.xml) : [], [xml, result.xml, result.xmlChanged])
  const identifierChanged = identifier !== result.identifier
  return <Stack spacing={1.5}>
    <Alert severity="info">{t(prefix + (result.xmlChanged ? 'changed' : 'unchanged'))}</Alert>
    {result.enrichmentDecisions?.map((decision, index) => <Box key={index} sx={{pl:1.5,borderLeft:3,borderColor:'divider'}}>
      <Typography variant="subtitle2">{decision.destinations.join(', ')}{decision.value && ` · ${decision.value}`} · {t('configurationEditor.rows.' + decision.outcome)}</Typography>
      {decision.checks.map((check, i) => <Typography key={i} variant="body2">
        {check.property.endsWith('/probability') ? 'P' : check.property} = {display(check.observed)}
        {' · '}{t('configurationEditor.rows.threshold')} {check.operator === 'gte' ? '≥' : '='} {display(check.expected)}
        {' · '}{t('configurationEditor.rows.' + (check.passed ? 'pass' : 'fail'))}
      </Typography>)}
    </Box>)}
    {identifierChanged && <FieldComparison label={t('configurationEditor.sample.identifier')} before={[identifier]} after={[result.identifier]} />}
    {result.xmlChanged && !changes?.length && <Typography variant="body2">
      {t(prefix + (changes ? 'structureOnly' : 'comparisonUnavailable'))}
    </Typography>}
    {changes?.map(field => <FieldComparison key={field.key} label={field.label} before={field.before} after={field.after} />)}
  </Stack>
}

function FieldComparison({ label, before, after }: { label: string; before: string[]; after: string[] }) {
  return <Stack spacing={0.75} sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1.5 }}>
    <Typography component="h5" variant="subtitle2" sx={{ overflowWrap: 'anywhere' }}>{label}</Typography>
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
      <ValueColumn side="before" values={before} other={after} />
      <ValueColumn side="after" values={after} other={before} />
    </Stack>
  </Stack>
}
