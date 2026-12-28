import KeyOutlined from '@mui/icons-material/KeyOutlined'
import VerifiedUserOutlined from '@mui/icons-material/VerifiedUserOutlined'
import ContentCopyOutlined from '@mui/icons-material/ContentCopyOutlined'
import DownloadOutlined from '@mui/icons-material/DownloadOutlined'
import { DarkSettingsHeading } from './DarkSettingsHeading'
import { Accordion, AccordionDetails, AccordionSummary, Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Chip, Divider, Stack, TextField, Typography } from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { useState, type ReactNode } from 'react'
import type { ApiClient } from '../../api/client'
import type { DarkAuthentication } from '../../api/types'
import { ApiError } from '../../api/problem-detail'
import { useTranslation } from 'react-i18next'

export function DarkAuthenticationPanel({ client, configurationEditing, authorityField }: { client: ApiClient; configurationEditing: boolean; authorityField?: ReactNode }) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const status = useQuery({ queryKey: ['dark-authentication'], queryFn: () => client.darkAuthentication(), refetchInterval: 10_000 })
  const [confirmation, setConfirmation] = useState<{ action: 'generate' | 'resume'; value: DarkAuthentication } | null>(null)
  const refresh = () => {
    void cache.invalidateQueries({ queryKey: ['dark-authentication'] })
    void cache.invalidateQueries({ queryKey: ['dark-configuration'] })
  }
  const action = useMutation({
    mutationFn: (request: NonNullable<typeof confirmation>) => request.action === 'generate'
      ? client.generateDarkCredentials(request.value.credentialId) : client.resumeDarkAuthentication(request.value),
    onSuccess: value => { cache.setQueryData(['dark-authentication'], value); setConfirmation(null); refresh() },
    onError: refresh,
  })
  const copy = useMutation({ mutationFn: () => navigator.clipboard.writeText(status.data!.publicKey!) })
  if (status.isLoading) return <Typography>{t('ui.darkAuthTitle')}…</Typography>
  if (!status.data || status.isError) return <Alert severity="error">{t('ui.darkAuthLoadError')}</Alert>
  const value = status.data
  const blocked = configurationEditing || action.isPending
  const stateText = value.mode === 'legacy' ? 'darkAuthLegacy' : ({ not_configured: 'darkAuthNotConfigured', pending_registration: 'darkAuthPending', enabled: 'darkAuthEnabled', unavailable: 'darkAuthUnavailable' } as const)[value.registrationStatus]
  const download = () => {
    const url = URL.createObjectURL(new Blob([`${value.publicKey}\n`], { type: 'text/plain;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = 'dark-minter.pub'; link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  if (value.mode !== 'dark2') return <>{authorityField}</>
  return <Stack spacing={2.5}>
    <Divider />
    <DarkSettingsHeading icon={<KeyOutlined />} title={t('ui.darkPublicKeyStep')} help={t('ui.darkPublicKeyHelp')}
      action={<Chip size="small" label={t(`ui.${stateText}`)}
        color={value.registrationStatus === 'enabled' ? 'success' : value.registrationStatus === 'unavailable' ? 'error' : 'default'} />} />
    {configurationEditing && <Alert severity="info">{t('ui.darkAuthSavedConfig')}</Alert>}
    <Stack spacing={1}>
      {value.publicKey && <TextField multiline fullWidth label={t('ui.darkPublicKey')} value={value.publicKey}
        slotProps={{ input: { readOnly: true, sx: { bgcolor: 'grey.50', fontFamily: 'monospace' } } }} />}
      <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1}>
        {value.publicKey && <>
          <Button startIcon={<ContentCopyOutlined />} onClick={() => copy.mutate()}>{t('ui.darkCopyKey')}</Button>
          <Button startIcon={<DownloadOutlined />} onClick={download}>{t('ui.darkDownloadKey')}</Button>
        </>}
        <Button sx={{ ml: value.publicKey ? { md: 'auto' } : 0 }} variant="outlined" color={value.credentialId ? 'warning' : 'primary'} disabled={blocked || value.mode !== 'dark2'} onClick={() => { action.reset(); setConfirmation({ action: 'generate', value }) }}>{t(value.credentialId ? 'ui.darkRegenerateKeys' : 'ui.darkGenerateKeys')}</Button>
      </Stack>
      <Typography variant="body2" color="text.secondary">{t('ui.darkKeyStorageHelp')}</Typography>
      {copy.isSuccess && <Typography variant="caption" color="text.secondary">{t('ui.darkKeyCopied')}</Typography>}
      {copy.isError && <Alert severity="error">{t('ui.darkCopyError')}</Alert>}
      {value.publicKey && <Accordion disableGutters elevation={0}>
        <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 0, minHeight: 36, '& .MuiAccordionSummary-content': { my: 0.75 } }}>
          <Typography variant="body2" fontWeight={700} color="primary">{t('ui.darkKeyDetails')}</Typography>
        </AccordionSummary>
        <AccordionDetails sx={{ bgcolor: 'grey.50', borderRadius: 1, p: 2 }}>
          <Stack spacing={1}>
            <Typography variant="body2">{t('ui.darkPrivateKeyHelp')}</Typography>
            <Typography variant="body2" fontWeight={700}>{t('ui.darkKeyFingerprint')}</Typography>
            <Typography variant="body2" sx={{ overflowWrap: 'anywhere', fontFamily: 'monospace' }}>{value.keyId}</Typography>
          </Stack>
        </AccordionDetails>
      </Accordion>}
    </Stack>
    <Divider />
    <DarkSettingsHeading icon={<VerifiedUserOutlined />} title={t('ui.darkAuthorityStep')}
      help={t('ui.darkKeyRegistrationHelp')} />
    {authorityField}
    {!authorityField && <Typography variant="body2">{t('ui.authorityId')}: {value.authorityId || '—'}</Typography>}
    {value.credentialId && value.registrationStatus === 'pending_registration' && <Button sx={{ alignSelf: 'flex-start' }} variant="contained" disabled={blocked || !value.publicKey || !value.keyId || !value.authorityId?.trim() || !value.baseUrl} onClick={() => { action.reset(); setConfirmation({ action: 'resume', value }) }}>{t('ui.darkResume')}</Button>}
    {(action.isError && !confirmation) && <Alert severity="error">{t(authenticationErrorKey(action.error))}</Alert>}
    <Dialog open={Boolean(confirmation)} onClose={() => { if (!action.isPending) setConfirmation(null) }} fullWidth maxWidth="sm">
      <DialogTitle>{t(confirmation?.action === 'resume' ? 'ui.darkResume' : confirmation?.value.credentialId ? 'ui.darkRegenerateKeys' : 'ui.darkGenerateKeys')}</DialogTitle>
      <DialogContent><Stack spacing={2}>
        <Typography>{t(confirmation?.action === 'resume' ? 'ui.darkResumeWarning' : confirmation?.value.credentialId ? 'ui.darkGenerateWarning' : 'ui.darkFirstKeyWarning')}</Typography>
        {confirmation?.action === 'resume' && <><Typography sx={{ overflowWrap: 'anywhere' }}>{confirmation.value.authorityId}<br />{confirmation.value.baseUrl}</Typography><Typography sx={{ overflowWrap: 'anywhere' }}>{confirmation.value.keyId}</Typography></>}
        {action.isError && <Alert severity="error">{t(authenticationErrorKey(action.error))}</Alert>}
      </Stack></DialogContent>
      <DialogActions><Button disabled={action.isPending} onClick={() => setConfirmation(null)}>{t('ui.cancel')}</Button><Button variant="contained" disabled={action.isPending} onClick={() => confirmation && action.mutate(confirmation)}>{t('ui.confirm')}</Button></DialogActions>
    </Dialog>
  </Stack>
}

function authenticationErrorKey(error: Error | null) {
  if (error instanceof ApiError) {
    if (error.problem.code === 'DARK_AUTHENTICATION_CONFLICT') return 'ui.darkAuthConflict'
    if (error.problem.code === 'DARK_CREDENTIAL_STORAGE_ERROR') return 'ui.darkCredentialStorageError'
  }
  return 'ui.darkAuthError'
}
