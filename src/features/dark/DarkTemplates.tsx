import OpenInNew from '@mui/icons-material/OpenInNew'
import DownloadOutlined from '@mui/icons-material/DownloadOutlined'
import { Button, Stack, Typography } from '@mui/material'
import { Link } from 'react-router-dom'
import type { ConfigurationExport, DarkMetadataOptions } from '../../api/types'
import { uiText } from '../../i18n'
import { l1Formats } from './DarkL1TransformerSelect'

function download(template: ConfigurationExport) {
  const link = document.createElement('a')
  link.download = String(template.configuration.name) + '.json'
  link.href = URL.createObjectURL(new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' }))
  link.click()
  URL.revokeObjectURL(link.href)
}

export function DarkTemplates({ templates }: Pick<DarkMetadataOptions, 'templates'>) {
  return (
    <Stack spacing={1}>
      <Typography variant="body2" fontWeight={700}>{uiText('darkTemplates')}</Typography>
      {Object.keys(l1Formats).map(key => templates[key] &&
        <DarkTemplateRow key={key} templateKey={key} item={templates[key]} />)}
    </Stack>
  )
}

export function DarkTemplateRow({ templateKey, item }: { templateKey: string; item: ConfigurationExport }) {
  return (
    <Stack direction={{ xs: 'column', md: 'row' }} alignItems={{ xs: 'flex-start', md: 'center' }}
      sx={{ bgcolor: '#f3f6f8', borderRadius: 1, px: 2, py: 1 }}>
      <Typography variant="body2" fontWeight={600} sx={{ flex: 1 }}>{String(item.configuration.name)}</Typography>
      <Stack direction="row" flexWrap="wrap" gap={1} sx={{ '& .MuiButton-root': { px: 1 } }}>
        <Button component={Link} to={'/transformers/new?template=' + encodeURIComponent(templateKey)}
          target="_blank" rel="noopener" startIcon={<OpenInNew />}>
          {uiText('darkOpenTemplate')}
        </Button>
        <Button startIcon={<DownloadOutlined />} onClick={() => download(item)}>{uiText('darkDownload')}</Button>
      </Stack>
    </Stack>
  )
}
