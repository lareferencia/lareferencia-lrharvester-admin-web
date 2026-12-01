import { deepEquals } from '@rjsf/utils'
import type { Rule } from '../../api/types'

export function hasRuleChanges(draft: Rule, saved?: Rule) {
  return !saved || !deepEquals({ ...saved, description: saved.description || '' }, { ...draft, description: draft.description || '' })
}

// Keep local edits to surviving rules when the server refreshes the profile after a deletion.
export function reconcileRules(incoming: Rule[], previous: Rule[], drafts: Rule[]) {
  const stored = new Map(previous.map(rule => [rule.id, rule]))
  const edited = new Map(drafts.filter(rule => rule.id && hasRuleChanges(rule, stored.get(rule.id))).map(rule => [rule.id, rule]))
  return [...incoming.map(rule => edited.get(rule.id) ?? rule), ...drafts.filter(rule => !rule.id)]
}
