// Match the paths produced by the core XOAIXPATHHelper, including namespace-neutral names.
export function xoaiToXPath(input: string): string | undefined {
  const segments = input.trim().split('.')
  const last = segments.pop()!.split(':')
  if (last.length > 2) return undefined
  segments.push(last[0])
  const literalName = /^[\p{L}\p{N}_-]+$/u
  let path = "/*[local-name()='metadata']"
  for (const [index, name] of segments.entries()) {
    if (name === '$' && index === segments.length - 1 && last.length === 1) return path
    if (name === '*') path += "//*[local-name()='element']"
    else if (literalName.test(name)) path += "/*[local-name()='element' and @name='" + name + "']"
    else return undefined
  }
  const field = last[1] ?? 'value'
  return literalName.test(field) ? path + "/*[local-name()='field' and @name='" + field + "']" : undefined
}

export const occurrenceRuleTypes = new Set([
  'validator--content-length-validator-rule-xpath', 'validator--regex-content-validator-rule-xpath',
  'validator--controlled-value-validator-rule-xpath', 'transformer--remove-all-but-first-occurrences-rule-xpath',
  'transformer--remove-duplicate-occurrences-rule-xpath', 'transformer--remove-empty-occurrences-rule-xpath',
])
