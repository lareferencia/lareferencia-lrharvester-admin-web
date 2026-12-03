import { useMemo } from 'react'
import { Box, Stack, Typography } from '@mui/material'
import { useTranslation } from 'react-i18next'
import { xmlDiff } from './xml-diff'

export function XmlDiff({ original, transformed }: { original: string; transformed: string }) {
  const { t } = useTranslation()
  const hunks = useMemo(() => xmlDiff(original, transformed), [original, transformed])
  if (!hunks?.length) return <Typography variant="body2">
    {t('configurationEditor.preview.' + (hunks ? 'noDiff' : 'comparisonUnavailable'))}
  </Typography>
  return <Stack spacing={1}>
    {hunks.map(hunk => <Box component="pre" key={hunk.oldStart} sx={{
      m: 0, py: 1, borderRadius: 1, bgcolor: 'action.hover', fontSize: 12, overflow: 'auto',
    }}>
      {hunk.lines.map((line, i) => {
        const marker = line[0]
        const background = marker === '+' ? 'success' : marker === '-' ? 'error' : undefined
        return <Box component="span" key={i} sx={theme => ({
          display: 'block', px: 1, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
          bgcolor: background ? theme.palette[background].main + '18' : undefined,
        })}>{marker === '-' ? '−' : marker} {line.slice(1)}</Box>
      })}
    </Box>)}
  </Stack>
}
