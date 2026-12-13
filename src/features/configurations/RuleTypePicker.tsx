import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import ExpandMore from '@mui/icons-material/ExpandMore'
import Search from '@mui/icons-material/Search'
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, InputAdornment, Stack, TextField, Typography } from '@mui/material'
import type { RuleType } from '../../api/types'
import { ruleParameters, normalizeSearch } from './rule-catalog'

type Props = {
  kind: RuleType['kind']
  types: RuleType[]
  currentType?: string
  onChoose: (type: RuleType) => void
  onClose: () => void
}

export function RuleTypePicker({ kind, types, currentType, onChoose, onClose }: Props) {
  const { t, i18n } = useTranslation()
  const key = 'configurationEditor.catalog.'
  const titleId = useId()
  const [query, setQuery] = useState('')
  const [task, setTask] = useState('all')
  const [expanded, setExpanded] = useState(currentType)
  const entries = types.filter(type => type.kind === kind).map(type => ({
    type, ...type.guide, task: type.guide?.task || 'other', parameters: ruleParameters(type),
  })).sort((a, b) => a.type.name.localeCompare(b.type.name, i18n.language))
  const tasks = [...new Set(entries.map(entry => entry.task))]
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean)
  const visible = entries.filter(entry => {
    if (task !== 'all' && entry.task !== task) return false
    const text = [entry.type.name, entry.type.help, entry.usage, entry.example, entry.xoaiField, entry.type.typeId, t(key + entry.task),
      ...entry.parameters.map(p => p.name + ' ' + p.description)].join(' ')
    const normalized = normalizeSearch(text)
    return terms.every(term => normalized.includes(term))
  })
  return <Dialog open onClose={onClose} fullWidth maxWidth="md" aria-labelledby={titleId} scroll="paper">
    <DialogTitle id={titleId}>{t(key + kind)}</DialogTitle>
    <Box sx={{ px: { xs: 2, sm: 3 }, pb: 2 }}>
      <TextField autoFocus fullWidth type="search" label={t(key + 'search')} value={query} onChange={event => setQuery(event.target.value)}
        slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search /></InputAdornment> } }} />
      {tasks.length > 1 && <Stack direction="row" useFlexGap flexWrap="wrap" spacing={1} sx={{ mt: 1.5 }} role="group" aria-label={t(key + 'task')}>
        {(['all', ...tasks] as const).map(item => <Chip key={item} label={t(key + item, { defaultValue: item })} onClick={() => setTask(item)}
          aria-pressed={task === item} color={task === item ? 'primary' : 'default'} variant={task === item ? 'filled' : 'outlined'} />)}
      </Stack>}
    </Box>
    <DialogContent dividers sx={{ px: { xs: 2, sm: 3 }, bgcolor: 'grey.50' }}>
      {visible.length === 0 && <Typography role="status">{t(key + 'empty')}</Typography>}
      {visible.map(({ type, usage, example, xoaiField, parameters }) => {
        const open = expanded === type.typeId
        const current = currentType === type.typeId
        const sectionId = titleId + '-' + type.typeId
        const summary = type.help || (!open && example)
        return <Accordion key={type.typeId} expanded={open} onChange={(_, next) => setExpanded(next ? type.typeId : undefined)}
          variant="outlined" disableGutters sx={{ mb: 1, '&:before': { display: 'none' } }}>
          <AccordionSummary aria-label={type.name} aria-describedby={summary ? sectionId + '-summary' : undefined} id={sectionId + '-heading'} aria-controls={sectionId} expandIcon={<ExpandMore />}>
            <Stack spacing={0.5} sx={{ minWidth: 0 }}>
              <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1}>
                <Typography component="span" fontWeight={600}>{type.name}</Typography>
                {current && <Chip size="small" label={t(key + 'current')} />}
              </Stack>
              {summary && <Typography id={sectionId + '-summary'} component="span" variant="body2" color="text.secondary"
                sx={open ? undefined : { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                {summary}
              </Typography>}
            </Stack>
          </AccordionSummary>
          <AccordionDetails>
            {open && <Stack spacing={2} alignItems="flex-start">
              {usage && <Box><Typography variant="subtitle2">{t(key + 'usage')}</Typography>
                <Typography variant="body2">{usage}</Typography></Box>}
              {example && <Box sx={{ maxWidth: '100%' }}><Typography variant="subtitle2">{t(key + (usage ? 'example' : 'usage'))}</Typography>
                <Typography variant="body2" sx={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{example}</Typography></Box>}
              {xoaiField && <Typography variant="body2">{t('configurationEditor.xpath.selector.catalogHint', {
                field: xoaiField, generate: t('configurationEditor.xpath.selector.generate'),
                panel: t('configurationEditor.sample.title'), test: t('configurationEditor.xpath.selector.test'),
              })}</Typography>}
              {parameters.length > 0 ? <Box component="details" sx={{ width: '100%', '& summary': { cursor: 'pointer' } }}>
                <Typography component="summary" variant="subtitle2">{t(key + 'settings', { count: parameters.length })}</Typography>
                <Box component="dl" sx={{ my: 1, pl: 2 }}>{parameters.map((p, index) => <Box key={index} sx={{ mb: 1 }}>
                  <Typography component="dt" variant="body2" fontWeight={600}>{p.name}{p.required && ' · ' + t(key + 'required')}</Typography>
                  {p.description && <Typography component="dd" variant="body2" color="text.secondary" sx={{ m: 0 }}>{p.description}</Typography>}
                </Box>)}</Box>
              </Box> : <Typography variant="body2" color="text.secondary">{t(key + 'noSettings')}</Typography>}
              {currentType && !current && <Alert severity="info">{t(key + 'replaceHint')}</Alert>}
              <Button variant="contained" onClick={() => onChoose(type)}>{t(key + (current ? 'keep' : 'choose'))}</Button>
            </Stack>}
          </AccordionDetails>
        </Accordion>
      })}
    </DialogContent>
    <DialogActions><Button onClick={onClose}>{t('configurationEditor.cancel')}</Button></DialogActions>
  </Dialog>
}
