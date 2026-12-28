import type { TFunction } from 'i18next'
import type { ProfileAction } from '../../api/types'

export function actionLabel(t: TFunction, key: string, definition?: { profileAction?: ProfileAction; description?: string; name?: string }) {
  const operation = definition?.profileAction
  if (operation) return t(`indexProfiles.${operation.operation}`, { name: operation.name })
  return t(`networks.actionNames.${key}`, { defaultValue: definition?.description || definition?.name || key })
}
