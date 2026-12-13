import { useId, useState, type ReactNode } from 'react'
import { Box, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Stack, Typography } from '@mui/material'
import SaveIcon from '@mui/icons-material/Save'
import { useTranslation } from 'react-i18next'

type Props = {
  title: string
  dirty: boolean
  onClose: () => void
  onSave?: () => void
  saveDisabled: boolean
  children: ReactNode
  sample: ReactNode
}

const wide = '@media (min-width: 1100px)'
const pane = { minWidth: 0, minHeight: 0, overflow: 'auto', p: { xs: 2, md: 3 } }

export function RuleWorkspace({ title, dirty, onClose, onSave, saveDisabled, children, sample }: Props) {
  const { t } = useTranslation()
  const titleId = useId()
  const sampleId = useId()
  const warningId = useId()
  const [confirmClose, setConfirmClose] = useState(false)
  const [testing, setTesting] = useState(false)
  const [visited, setVisited] = useState(false)

  function requestClose() {
    if (dirty) setConfirmClose(true)
    else onClose()
  }

  function toggleTest() {
    setVisited(true)
    setTesting(open => !open)
  }

  return <Dialog open fullScreen onClose={requestClose} aria-labelledby={titleId}>
    <Stack direction="row" alignItems="center" useFlexGap flexWrap="wrap" spacing={1}
      sx={{ px: { xs: 2, md: 3 }, py: 1, borderBottom: 1, borderColor: 'divider' }}>
      <Box sx={{ flex: '1 1 16rem', minWidth: 0 }}>
        <Typography id={titleId} variant="h6" sx={{ overflowWrap: 'anywhere' }}>{title}</Typography>
        {dirty && <Typography variant="caption" color="text.secondary">{t('configurationEditor.workspace.dirty')}</Typography>}
      </Box>
      <Button variant="outlined" aria-expanded={testing} aria-controls={sampleId} onClick={toggleTest}>
        {t(testing ? 'configurationEditor.workspace.hideTest' : 'configurationEditor.sample.title')}
      </Button>
      {onSave && <Button variant="contained" startIcon={<SaveIcon />} disabled={saveDisabled} onClick={onSave}>
        {t('configurationEditor.saveRule')}
      </Button>}
      <Button onClick={requestClose}>{t('configurationEditor.close')}</Button>
    </Stack>
    <Box sx={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateRows: 'minmax(0, 1fr)',
      gridTemplateColumns: 'minmax(0, 1fr)', [wide]: { gridTemplateColumns: testing ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)' } }}>
      <Box sx={{ ...pane, display: testing ? 'none' : 'block', [wide]: { display: 'block' } }}>{children}</Box>
      {/* Hiding a pane preserves its form state, loaded sample and scroll position. */}
      <Box component="section" id={sampleId} aria-label={t('configurationEditor.sample.title')}
        sx={{ ...pane, display: testing ? 'block' : 'none', [wide]: { borderLeft: 1, borderColor: 'divider' } }}>
        {visited && sample}
      </Box>
    </Box>
    <Dialog open={confirmClose} onClose={() => setConfirmClose(false)} aria-labelledby={warningId}
      aria-describedby={warningId + '-description'}>
      <DialogTitle id={warningId}>{t('configurationEditor.workspace.closeTitle')}</DialogTitle>
      <DialogContent><DialogContentText id={warningId + '-description'}>
        {t('configurationEditor.workspace.closeHint')}
      </DialogContentText></DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('configurationEditor.workspace.closeDraft')}</Button>
        <Button variant="contained" autoFocus onClick={() => setConfirmClose(false)}>{t('configurationEditor.workspace.keepEditing')}</Button>
      </DialogActions>
    </Dialog>
  </Dialog>
}
