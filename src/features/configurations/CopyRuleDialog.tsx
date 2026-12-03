import { Alert, Autocomplete, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material'
import { RuleNames } from './RuleNames'
import { ruleConfigurationError } from './rule-panel-messages'
import { hasRuleChanges, xpathDraftIssue } from './editor-rules'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { ApiClient } from '../../api/client'
import { queryKeys } from '../../api/query-keys'
import type { NamedConfiguration, Rule, RuleCapabilities } from '../../api/types'

type Props = {
  client: ApiClient
  kind: 'validator' | 'transformer'
  sourceId?: number
  capabilitiesFor: (rule: Rule) => RuleCapabilities | undefined
  drafts: Rule[]
  savedRules: Rule[]
  onClose: () => void
}

async function listProfiles(client: ApiClient, kind: Props['kind']) {
  const profiles: NamedConfiguration[] = []
  let page = 0
  let totalPages: number
  do {
    const result = kind === 'validator' ? await client.validators(page) : await client.transformers(page)
    profiles.push(...result.items.map(({ id, name, description }) => ({ id, name, description })))
    totalPages = result.totalPages
    page++
  } while (page < totalPages)
  return profiles
}

export function CopyRuleDialog({ client, kind, sourceId, drafts, capabilitiesFor, savedRules, onClose }: Props) {
  const { t } = useTranslation()
  const cache = useQueryClient()
  const [destination, setDestination] = useState<NamedConfiguration | null>(null)
  const profiles = useQuery({
    queryKey: [...(kind === 'validator' ? queryKeys.validators : queryKeys.transformers), 'copy-destinations'],
    queryFn: () => listProfiles(client, kind),
  })
  const copy = useMutation({
    mutationFn: (profile: NamedConfiguration) => client.copyConfigurationRules(kind, profile.id, drafts),
    onSuccess: (_, profile) => {
      void cache.invalidateQueries({ queryKey: kind === 'validator' ? queryKeys.validator(profile.id) : queryKeys.transformer(profile.id) })
      void cache.invalidateQueries({ queryKey: kind === 'validator' ? queryKeys.validators : queryKeys.transformers })
    },
  })
  const options = profiles.data?.filter(profile => profile.id !== sourceId) ?? []
  const multiple = drafts.length > 1
  const draft = drafts[0]
  const dirty = drafts.some(rule => hasRuleChanges(rule, savedRules.find(saved => saved.id === rule.id)))
  const incomplete = drafts.some(rule => !rule.name.trim() || !rule.typeId)
  const xpathIssue = drafts.map(rule => xpathDraftIssue(rule, capabilitiesFor(rule))).find(Boolean)
  const label = (key: string) => t(`configurationEditor.copy.${key}`)

  return <Dialog open fullWidth maxWidth="sm" aria-labelledby="copy-rule-title" onClose={copy.isPending ? undefined : onClose}>
    <DialogTitle id="copy-rule-title">{label(multiple ? 'multipleTitle' : 'title')}</DialogTitle>
    <DialogContent>
      {copy.isSuccess && destination ? <Alert severity="success">
        {t(multiple ? 'configurationEditor.copy.multipleSuccess' : 'configurationEditor.copy.success', { count: drafts.length, name: draft.name, profile: destination.name })}
      </Alert> : <Stack spacing={2} sx={{ pt: 1 }}>
        <Typography>{t(multiple ? 'configurationEditor.copy.multipleHint' : 'configurationEditor.copy.hint', { count: drafts.length, name: draft.name || t('configurationEditor.unnamed') })}</Typography>
        {multiple && <RuleNames rules={drafts} />}
        {kind === 'transformer' && <Typography variant="body2">{label(multiple ? 'multipleAppend' : 'append')}</Typography>}
        {dirty && <Alert severity="warning">{label(multiple ? 'multipleUnsaved' : 'unsaved')}</Alert>}
        {incomplete && <Alert severity="info">{label(multiple ? 'multipleIncomplete' : 'incomplete')}</Alert>}
        {xpathIssue && <Alert severity="info">{t(`configurationEditor.xpath.form.${xpathIssue}`)}</Alert>}
        {profiles.isError ? <Alert severity="error" action={<Button onClick={() => profiles.refetch()}>{label('retry')}</Button>}>{label('loadError')}</Alert> :
          <Autocomplete options={options} value={destination} loading={profiles.isLoading} disabled={copy.isPending}
            loadingText={t('configurationEditor.loading')} noOptionsText={label('noMatches')}
            getOptionLabel={profile => `${profile.name} (#${profile.id})`} isOptionEqualToValue={(a, b) => a.id === b.id}
            onChange={(_, profile) => { setDestination(profile); copy.reset() }}
            renderInput={params => <TextField {...params} label={label('destination')} />}
          />}
        {profiles.isSuccess && !options.length && <Alert severity="info">{label('empty')}</Alert>}
        {copy.isError && <Alert severity="error">{ruleConfigurationError(t, copy.error) ?? label(multiple ? 'multipleError' : 'copyError')}</Alert>}
      </Stack>}
    </DialogContent>
    <DialogActions>
      <Button disabled={copy.isPending} onClick={onClose}>{t(copy.isSuccess ? 'configurationEditor.close' : 'configurationEditor.cancel')}</Button>
      {copy.isSuccess && destination ?
        <Button component={Link} to={`/${kind}s/${destination.id}`} target="_blank" rel="noopener" variant="contained">{label('open')}</Button> :
        <Button variant="contained" disabled={!destination || incomplete || Boolean(xpathIssue) || !profiles.isSuccess || copy.isPending}
          onClick={() => destination && copy.mutate(destination)}>{label(multiple ? 'multipleConfirm' : 'confirm')}</Button>}
    </DialogActions>
  </Dialog>
}
