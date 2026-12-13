import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined'
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Link, Stack, Typography } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ApiClient } from '../../api/client'
import { ApiError } from '../../api/problem-detail'

type Props = { client: ApiClient; acronym: string; snapshotId: number; identifier: string }

export function ResourceLinkAction({ client, acronym, snapshotId, identifier }: Props) {
  const { t } = useTranslation()
  const titleId = useId()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [popupBlocked, setPopupBlocked] = useState(false)
  const links = useQuery({
    queryKey: ['diagnostic-resource-links', acronym, snapshotId, identifier],
    queryFn: ({ signal }) => client.diagnosticResourceLinks(acronym, snapshotId, identifier, signal),
    enabled: false,
    retry: false,
  })
  const urls = links.isSuccess ? links.data : []
  const alternatives = urls.slice(1)
  const title = t('resourceLinks.alternatives', { count: alternatives.length })

  async function openResource() {
    // Open during the click so the asynchronous lookup retains the user's permission to open a tab.
    const tab = window.open('about:blank', '_blank')
    setPopupBlocked(!tab)
    if (tab) tab.opener = null
    const result = await links.refetch()
    if (result.isSuccess && result.data[0]) tab?.location.replace(result.data[0])
    else tab?.close()
  }

  return <Stack alignItems="flex-start">
    <Button size="small" startIcon={<OpenInNewOutlinedIcon />} disabled={links.isFetching} onClick={openResource}>
      {t('resourceLinks.open')}
    </Button>
    {popupBlocked && urls[0] && <Link href={urls[0]} target="_blank" rel="noopener noreferrer">{urls[0]}</Link>}
    {alternatives.length > 0 && <Button size="small" aria-haspopup="dialog" onClick={() => setDialogOpen(true)}>{title}</Button>}
    {links.isSuccess && !urls.length && <Typography role="status" variant="caption">{t('resourceLinks.empty')}</Typography>}
    {links.isError && <Typography role="alert" variant="caption">
      {t(links.error instanceof ApiError
        ? ['resourceLinks.' + links.error.problem.code, 'configurationEditor.ruleErrors.' + links.error.problem.code, 'resourceLinks.readError']
        : 'resourceLinks.readError')}
    </Typography>}
    {dialogOpen && <Dialog open fullWidth maxWidth="sm" onClose={() => setDialogOpen(false)} aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent dividers>
        <Stack component="ul" spacing={2} sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {alternatives.map(url => <li key={url}>
            <Link href={url} target="_blank" rel="noopener noreferrer"
              sx={{ display: 'inline-flex', gap: 1, alignItems: 'baseline', maxWidth: '100%', overflowWrap: 'anywhere' }}>
              <span>{url}</span><OpenInNewOutlinedIcon sx={{ flexShrink: 0, fontSize: '1em' }} />
            </Link>
          </li>)}
        </Stack>
      </DialogContent>
      <DialogActions><Button onClick={() => setDialogOpen(false)}>{t('common.close')}</Button></DialogActions>
    </Dialog>}
  </Stack>
}
