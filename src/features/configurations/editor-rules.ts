import { deepEquals } from '@rjsf/utils'
import type { Rule, RuleCapabilities } from '../../api/types'

export const xpathCriteria = ['ONE_OR_MORE', 'ONE_ONLY', 'ZERO_ONLY', 'BOOLEAN'] as const
export type XPathCriterion = typeof xpathCriteria[number]

export function xpathCriterion(rule: Rule): XPathCriterion {
  if (rule.configuration.mode !== 'NODE_COUNT') return 'BOOLEAN'
  if (rule.quantifier === 'ZERO_ONLY' || rule.quantifier === 'ONE_ONLY') return rule.quantifier
  return 'ONE_OR_MORE'
}

export function xpathConditionDraft({ configuration }: Pick<Rule, 'configuration'>) {
  const { applyWhen } = configuration
  if (typeof applyWhen === 'string' && applyWhen.trim()) return applyWhen
  // An explicitly undefined value represents an empty conditional draft. Persisted blank,
  // null and absent values all represent a rule that applies to every record.
  if (Object.hasOwn(configuration, 'applyWhen') && applyWhen === undefined) return ''
  return undefined
}

export function xpathDraftIssue(rule: Pick<Rule, 'configuration'>, capabilities?: RuleCapabilities) {
  if (!capabilities?.xpathAssertion && !capabilities?.occurrenceSelector && !capabilities?.elementSelector) return null
  if (capabilities.xpathAssertion && xpathConditionDraft(rule) === '') return 'conditionRequired'
  const { expression } = rule.configuration
  if (typeof expression !== 'string' || !expression.trim()) return 'expressionRequired'
  return null
}

export function displayedQuantifier(rule: Rule, capabilities?: RuleCapabilities) {
  if (capabilities?.xpathAssertion && rule.configuration.mode !== 'NODE_COUNT') return null
  return capabilities?.fixedQuantifier ?? rule.quantifier
}

export function hasRuleChanges(draft: Rule, saved?: Rule) {
  return !saved || !deepEquals({ ...saved, description: saved.description || '' }, { ...draft, description: draft.description || '' })
}

// Keep local edits to surviving rules when the server refreshes the profile after a deletion.
export function reconcileRules(incoming: Rule[], previous: Rule[], drafts: Rule[]) {
  const stored = new Map(previous.map(rule => [rule.id, rule]))
  const edited = new Map(drafts.filter(rule => rule.id && hasRuleChanges(rule, stored.get(rule.id))).map(rule => [rule.id, rule]))
  return [...incoming.map(rule => edited.get(rule.id) ?? rule), ...drafts.filter(rule => !rule.id)]
}
