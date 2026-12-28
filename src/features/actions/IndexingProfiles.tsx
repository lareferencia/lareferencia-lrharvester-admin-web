import { localizeSchema } from '../../i18n/schema'
import { translateFormString, translateFormErrors } from '../../i18n/forms'
import Form from '@rjsf/mui'
import validator from '@rjsf/validator-ajv8'
import { ruleConfigurationError } from '../configurations/rule-panel-messages'
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Stack, TextField, Typography } from '@mui/material'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../../api/problem-detail'
import type { IndexingProfileDraft, WorkerConfiguration } from '../../api/types'

export type WorkerEditor = { worker: WorkerConfiguration; mode: 'edit' | 'create' | 'duplicate' }

// Check the saved value before the form fills in the suggested XML default.
function missingThesisFilter(worker: WorkerConfiguration) {
  return worker.workerKey === 'thesisIndexer' && typeof worker.configuration.filterExpression !== 'string'
}

type ProfileListProps = {
  profiles: WorkerConfiguration[]
  canEdit: boolean
  openEditor: (editor: WorkerEditor) => void
}

export function IndexingProfiles({ profiles, canEdit, openEditor }: ProfileListProps) {
  const { t } = useTranslation()
  const template = profiles.find(row => row.available && row.workerKey === 'frontendIndexer')
  return <Stack spacing={1.5}>
    <Stack direction="row" justifyContent="space-between" alignItems="center">
      <Typography variant="h5">{t('indexProfiles.title')}</Typography>
      {canEdit && template && <Button variant="contained" onClick={() => openEditor({ worker: template, mode: 'create' })}>
        {t('indexProfiles.create')}
      </Button>}
    </Stack>
    <Paper variant="outlined">
      {profiles.map(worker => {
        const profile = worker.definition.profile!
        return <Stack key={worker.workerKey} direction={{ xs: 'column', sm: 'row' }} gap={1} alignItems={{ sm: 'center' }}
          sx={{ p: 2, '& + &': { borderTop: 1, borderColor: 'divider' } }}>
          <Box sx={{ flex: 1, overflowWrap: 'anywhere' }}>
            <Typography fontWeight={600}>{profile.name || t(`actions.workerNames.${worker.workerKey}`, { defaultValue: worker.workerKey })}</Typography>
            <Typography variant="body2" color="text.secondary">{worker.workerKey}</Typography>
            {missingThesisFilter(worker) && <Alert severity="warning">{t('indexProfiles.thesisBlocked')}</Alert>}
          </Box>
          <Chip size="small" label={worker.available ? t(`indexProfiles.${profile.origin}`) : t('common.unavailable')} />
          <Stack direction="row">
            <Button disabled={!worker.available} onClick={() => openEditor({ worker, mode: 'edit' })}>{t('common.parameters')}</Button>
            {canEdit && template && <Button disabled={!worker.available} onClick={() => openEditor({ worker, mode: 'duplicate' })}>
              {t('indexProfiles.duplicate')}
            </Button>}
          </Stack>
        </Stack>
      })}
    </Paper>
  </Stack>
}

type DialogProps = {
  editor: WorkerEditor
  error: Error | null
  canEdit: boolean
  saving: boolean
  onClose: () => void
  onSave: (draft: IndexingProfileDraft) => void
}

export function WorkerConfigurationDialog({ editor, error, canEdit, saving, onClose, onSave }: DialogProps) {
  const { t } = useTranslation()
  const { worker, mode } = editor
  const creating = mode !== 'edit'
  const custom = creating || worker.definition.profile?.origin === 'ADMIN'
  const [identifier, setIdentifier] = useState(creating ? '' : worker.definition.profile?.identifier ?? '')
  const [name, setName] = useState(creating ? '' : worker.definition.profile?.name ?? '')
  // Start with schema defaults for a new profile. A copy keeps effective settings except the destination.
  const [configuration, setConfiguration] = useState<Record<string, unknown>>(() => {
    if (!creating) return worker.configuration
    return { ...(mode === 'duplicate' ? worker.configuration : {}), solrUrl: '' }
  })
  const validId = /^[a-z][a-z0-9_]{0,39}$/.test(identifier)
  const invalid = custom && (!validId || !name.trim() || !String(configuration.solrUrl ?? '').trim())
  const hasSchema = Boolean(worker.schema.properties && Object.keys(worker.schema.properties as object).length)
  // Extra fields belong to the new profile, never to the source worker.
  const fields = {
    ...((worker.schema.properties ?? {}) as Record<string, { title?: string; default?: unknown }>),
    ...(creating ? worker.definition.copyProperties : {}),
  }
  const properties = Object.entries(fields).map(([key, field]) => {
    const title = t(`actions.workerProperties.${worker.workerKey}.${key}`, { defaultValue: field.title || key })
    const property = { ...field, title }
    // Clearing the destination must not restore the system collection through the form defaults.
    if (custom && key === 'solrUrl') delete property.default
    return [key, property]
  })
  const schema = { ...worker.schema, properties: Object.fromEntries(properties) }
  const uiSchema = {
    filterExpression: {
      'ui:widget': 'textarea',
      'ui:options': { rows: 4, emptyValue: '' },
      'ui:help': t('schemaFields.filterExpressionHelp'),
    },
  }
  return <Dialog open onClose={onClose} maxWidth="md" fullWidth>
    <DialogTitle>{creating ? t(`indexProfiles.${mode}`) : t('actions.globalConfig', { worker: worker.definition.profile?.name || t(`actions.workerNames.${worker.workerKey}`, { defaultValue: worker.workerKey }) })}</DialogTitle>
    <DialogContent dividers>
      {!creating && missingThesisFilter(worker) && <Alert severity="warning" sx={{ mb: 2 }}>
        {t('indexProfiles.thesisBlocked')} {t('indexProfiles.reviewThesisFilter')}
      </Alert>}
      {custom && <Stack spacing={2} sx={{ mb: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
          <TextField fullWidth required label={t('indexProfiles.name')} value={name} slotProps={{ htmlInput: { maxLength: 100 } }}
            onChange={event => setName(event.target.value)} />
          <TextField fullWidth required disabled={!creating} label={t('indexProfiles.id')} value={identifier}
            error={!!identifier && !validId} helperText={t('indexProfiles.idHint')}
            onChange={event => setIdentifier(event.target.value)} />
        </Stack>
        {creating && <Alert severity="info">
          {t('indexProfiles.hint')}
          {validId && <Box sx={{ overflowWrap: 'anywhere' }}>
            <code>{identifier.toUpperCase()}_INDEXING_ACTION</code> · <code>{identifier.toUpperCase()}_DELETE_ACTION</code>
          </Box>}
        </Alert>}
      </Stack>}
      {hasSchema ? <Form translateString={translateFormString} transformErrors={translateFormErrors}
        schema={localizeSchema(schema)} uiSchema={uiSchema} validator={validator} formData={configuration}
        liveValidate showErrorList={false} readonly={!canEdit}
        onChange={event => setConfiguration((event.formData || {}) as Record<string, unknown>)}><span /></Form>
        : <Alert severity="info">{t('actions.noParams')}</Alert>}
    </DialogContent>
    {error && <Alert severity="error">{ruleConfigurationError(t, error) ?? (error instanceof ApiError
      ? t(`workerErrors.${error.problem.code}`, { defaultValue: error.message }) : error.message)}</Alert>}
    <DialogActions>
      <Button onClick={onClose}>{t('common.close')}</Button>
      {canEdit && <Button variant="contained" disabled={saving || invalid} onClick={() => onSave({ name: name.trim(), identifier, configuration: hasSchema ? configuration : {} })}>{t('common.save')}</Button>}
    </DialogActions>
  </Dialog>
}
