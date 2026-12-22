import { ApiError } from '../../api/problem-detail'
import type { CapabilityAction, CommandRequest, CommandType } from '../../api/types'
import i18n, { uiText } from '../../i18n'
import { actionLabel } from '../actions/action-label'

// Only the legacy engine uses the scheduled selection for RUN_ENABLED_ACTIONS.
export function workflowCommandText(engineType?: string) {
  return engineType === 'legacy'
    ? { label: uiText('runScheduledWorkflow'), help: uiText('runScheduledWorkflowHelp') }
    : { label: uiText('runEnabledActions'), help: uiText('runEnabledHelp') }
}

// ACTION_DISABLED can come from either the source policy or the global catalog.
export function commandErrorMessage(error: Error, command: CommandRequest | CommandType, source: string, actions: CapabilityAction[]) {
  if (!(error instanceof ApiError) || error.problem.code !== 'ACTION_DISABLED'
      || typeof command === 'string' || command.type !== 'RUN_ACTION' || !command.actionName) {
    return error.message
  }

  const definition = actions.find(action => action.name === command.actionName)
  return uiText('actionDisabledForSource', { action: actionLabel(i18n.t, command.actionName, definition), source })
}
