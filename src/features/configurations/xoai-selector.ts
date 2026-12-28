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
  const axis = last.length === 1 && !segments.includes('*') ? '//' : '/'
  return literalName.test(field) ? path + axis + "*[local-name()='field' and @name='" + field + "']" : undefined
}
