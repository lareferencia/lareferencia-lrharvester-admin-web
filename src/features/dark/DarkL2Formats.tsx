import { Alert, Box, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { uiText } from '../../i18n'
import { l1Formats } from './DarkL1TransformerSelect'

type Props = {
  crosswalks: Record<string, string[]>
  outputs: Record<string, string>
  editing: boolean
  onChange: (source: string, target: string | null) => void
}

const names: Record<string, string> = l1Formats
const columns = { xs: '1fr', md: '1fr 1.4fr 1.3fr' }

export function DarkL2Formats({ crosswalks, outputs, editing, onChange }: Props) {
  const sources = new Set([...Object.keys(names), ...Object.keys(outputs)])
  const extraSources = Object.keys(crosswalks).filter(key => !sources.has(key)).sort()
  const convert = (target: string) => uiText('darkConvertTo', { format: names[target] ?? target })

  function row(source: string) {
    const targets = crosswalks[source] ?? []
    const selected = outputs[source]
    const missing = Boolean(selected && !targets.includes(selected))
    const label = names[source] ?? source
    const output = selected ? convert(selected) : uiText('darkKeepOriginal')
    return (
      <Box key={source} sx={{ display: 'grid', gridTemplateColumns: columns, alignItems: 'center',
        gap: { xs: 1, md: 2 }, px: 2, py: 1.5, borderBottom: 1, borderColor: 'divider' }}>
        <Typography variant="body2" fontWeight={700}>{label}</Typography>
        {editing && (targets.length > 0 || missing) ? (
          <TextField select fullWidth value={selected ?? 'original'} error={missing}
            slotProps={{ select: { SelectDisplayProps: { 'aria-label': uiText('darkSendFormat') + ' · ' + label } } }}
            onChange={event => onChange(source, event.target.value === 'original' ? null : event.target.value)}>
            <MenuItem value="original">{uiText('darkKeepOriginal')}</MenuItem>
            {missing && <MenuItem disabled value={selected}>{output}</MenuItem>}
            {targets.map(target => <MenuItem key={target} value={target}>{convert(target)}</MenuItem>)}
          </TextField>
        ) : <Typography variant="body2">{output}</Typography>}
        <Stack>
          {missing && <Typography variant="body2" color="error">{uiText('darkMissingConversion')}</Typography>}
          <Typography variant="body2" color="text.secondary">
            {targets.length > 0 && <Box component="span" sx={{ display: { md: 'none' } }}>{uiText('darkConversions')} · </Box>}
            {targets.length ? targets.map(target => names[target] ?? target).join(', ') : uiText('darkNoConversions')}
          </Typography>
        </Stack>
      </Box>
    )
  }

  return (
    <Stack spacing={1.5}>
      {Object.keys(outputs).length > 0 && <Alert severity="warning">{uiText('darkConversionWarning')}</Alert>}
      <Box>
        <Box sx={{ display: { xs: 'none', md: 'grid' }, gridTemplateColumns: columns, gap: 2,
          bgcolor: 'background.default', px: 2, py: 1, borderRadius: 0.5 }}>
          {[uiText('darkSourceFormat'), uiText('darkSendFormat'), uiText('darkConversions')].map(title =>
            <Typography key={title} variant="body2" fontWeight={700}>{title}</Typography>)}
        </Box>
        {[...sources].map(row)}
        {extraSources.length > 0 && (
          <details>
            <Typography component="summary" variant="body2" fontWeight={700} sx={{ cursor: 'pointer', color: 'primary.main', pt: 1.5 }}>
              {uiText('darkOtherFormats')}
            </Typography>
            {extraSources.map(row)}
          </details>
        )}
      </Box>
    </Stack>
  )
}
