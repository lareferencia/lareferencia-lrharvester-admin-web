import { useEffect, useState, type ReactNode } from 'react'
import { Box, Paper, Stack, Tab, Tabs, Typography } from '@mui/material'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import type { ApiClient } from '../../api/client'
import { useAuth } from '../../auth/AuthProvider'
import { DarkTrackingPanel } from './DarkTrackingPanel'
import { DarkCollectionEvaluation } from './DarkCollectionEvaluation'
import { DarkConfigurationPanel } from './DarkConfigurationPanel'

function Panel({ name, active, children }: { name: string; active: string; children: ReactNode }) {
  // Keep selections, unsaved settings and in-flight operations when switching sections.
  const [visited, setVisited] = useState(active === name)
  useEffect(() => {
    if (active === name) setVisited(true)
  }, [active, name])
  return (
    <Box
      role="tabpanel"
      id={`dark-panel-${name}`}
      aria-labelledby={`dark-tab-${name}`}
      hidden={active !== name}
    >
      {(visited || active === name) && children}
    </Box>
  )
}

export function DarkPage({ client }: { client: ApiClient }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const sections = user?.roles.includes('ADMIN')
    ? ['tracking', 'evaluation', 'settings']
    : ['tracking', 'settings']
  const selected = params.get('tab') ?? 'tracking'
  const tab = sections.includes(selected) ? selected : 'tracking'
  return (
    <Stack spacing={2.5}>
      <Typography variant="h4" fontWeight={800}>
        {t('dark.title')}
      </Typography>
      <Paper variant="outlined">
        <Tabs
          value={tab}
          sx={{
            '& .MuiTab-root': {
              flex: { xs: '1 1 0', sm: '0 0 auto' },
              minWidth: 0,
              px: { xs: 0.5, sm: 2 },
              fontSize: { xs: '.76rem', sm: '.875rem' },
            },
          }}
          aria-label={t('dark.title')}
          onChange={(_, value: string) =>
            setParams((previous) => {
              const next = new URLSearchParams(previous)
              next.set('tab', value)
              return next
            })
          }
        >
          {sections.map((name) => (
            <Tab
              key={name}
              id={`dark-tab-${name}`}
              aria-controls={`dark-panel-${name}`}
              value={name}
              label={t(`darkEvaluation.tabs.${name}`)}
            />
          ))}
        </Tabs>
      </Paper>
      <Panel active={tab} name="tracking">
        <DarkTrackingPanel client={client} />
      </Panel>
      {sections.includes('evaluation') && (
        <Panel active={tab} name="evaluation">
          <DarkCollectionEvaluation client={client} />
        </Panel>
      )}
      <Panel active={tab} name="settings">
        <DarkConfigurationPanel client={client} />
      </Panel>
    </Stack>
  )
}
