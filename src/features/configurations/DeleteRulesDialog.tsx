import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material'
import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { ApiClient } from '../../api/client'
import type { Rule } from '../../api/types'
import { RuleNames } from './RuleNames'

type Props = {
  client: ApiClient
  kind: 'validator' | 'transformer'
  profileId?: number
  rules: Rule[]
  onClose: () => void
  onDeleted: () => void
}

export function DeleteRulesDialog({ client, kind, profileId, rules, onClose, onDeleted }: Props) {
  const { t } = useTranslation()
  const remove = useMutation({
    mutationFn: async () => {
      const ids = rules.flatMap(rule => rule.id === undefined ? [] : [rule.id])
      if (profileId !== undefined && ids.length) await client.deleteConfigurationRules(kind, profileId, ids)
    },
    onSuccess: onDeleted,
  })
  return <Dialog open fullWidth maxWidth="sm" aria-labelledby="delete-rules-title" onClose={remove.isPending ? undefined : onClose}>
    <DialogTitle id="delete-rules-title">{t('configurationEditor.selection.title')}</DialogTitle>
    <DialogContent>
      <DialogContentText>{t('configurationEditor.selection.warning')}</DialogContentText>
      <RuleNames rules={rules} />
      {remove.isError && <Alert severity="error">{t('configurationEditor.selection.error')}</Alert>}
    </DialogContent>
    <DialogActions>
      <Button disabled={remove.isPending} onClick={onClose}>{t('configurationEditor.cancel')}</Button>
      <Button color="error" variant="contained" disabled={remove.isPending} onClick={() => remove.mutate()}>{t('configurationEditor.selection.remove')}</Button>
    </DialogActions>
  </Dialog>
}
