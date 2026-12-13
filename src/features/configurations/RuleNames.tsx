import { Box } from '@mui/material'
import { useTranslation } from 'react-i18next'
import type { Rule } from '../../api/types'

export function RuleNames({ rules }: { rules: Rule[] }) {
  const { t } = useTranslation()
  return <Box component="ol" sx={{ my: 1, pl: 3, maxHeight: 180, overflowY: 'auto' }}>
    {rules.map((rule, index) => <li key={rule.id ?? `draft-${index}`}>{rule.name || t('configurationEditor.unnamed')}</li>)}
  </Box>
}
