import type { RuleType } from '../../api/types'

export function ruleParameters(type: RuleType) {
  const properties = type.schema.properties ?? {}
  return Object.entries(properties).map(([key, field]) => ({
    name: typeof field?.title === 'string' ? field.title : key,
    description: typeof field?.description === 'string' ? field.description : '',
    required: Array.isArray(type.schema.required) && type.schema.required.includes(key),
  }))
}

export function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}
