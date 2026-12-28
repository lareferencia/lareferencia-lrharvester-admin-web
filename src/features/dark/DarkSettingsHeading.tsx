import { Stack, Typography } from '@mui/material'
import type { ReactNode } from 'react'

type Props = {
  icon: ReactNode
  title: string
  help?: string
  action?: ReactNode
}

export function DarkSettingsHeading({ icon, title, help, action }: Props) {
  return (
    <Stack spacing={0.75}>
      <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
        <Stack sx={{ color: 'primary.main', '& svg': { fontSize: 21 } }}>{icon}</Stack>
        <Typography component="h2" variant="h6" sx={{ fontSize: '1.125rem', lineHeight: 1.4, flex: '1 1 11rem' }}>
          {title}
        </Typography>
        {action}
      </Stack>
      {help && <Typography variant="body2" color="text.secondary">{help}</Typography>}
    </Stack>
  )
}
