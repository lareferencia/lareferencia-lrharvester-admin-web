type FieldValues = { label: string; values: string[] }
export type FieldChange = { key: string; label: string; before: string[]; after: string[] }

const xoaiNamespace = 'http://www.lyncode.com/xoai'

function fieldValues(xml: string): Map<string, FieldValues> | undefined {
  const root = new DOMParser().parseFromString(xml, 'application/xml').documentElement
  if (root.localName === 'parsererror' || root.getElementsByTagNameNS('*', 'parsererror').length) return undefined

  const fields = new Map<string, FieldValues>()
  const xoai = root.localName === 'metadata' && (!root.namespaceURI || root.namespaceURI === xoaiNamespace)

  function add(key: string, label: string, value: string) {
    const field = fields.get(key)
    if (field) field.values.push(value)
    else fields.set(key, { label, values: [value] })
  }

  function visit(node: Element, parentKey: string, parentLabel: string) {
    const inXoai = xoai && (!node.namespaceURI || node.namespaceURI === xoaiNamespace)
    const name = inXoai && (node.localName === 'element' || node.localName === 'field') ? node.getAttribute('name') : null
    // Namespace URIs identify fields even when a serializer changes the prefix.
    const key = parentKey + JSON.stringify([node.namespaceURI, node.localName, name])
    let label = [parentLabel, node.tagName].filter(Boolean).join('/')
    if (xoai && node === root) label = ''
    if (name !== null) {
      if (node.localName === 'field') label = name === 'value' && parentLabel ? parentLabel : parentLabel + ':' + name
      else label = [parentLabel, name].filter(Boolean).join('.')
    }

    for (const attr of Array.from(node.attributes)) {
      if (attr.namespaceURI === 'http://www.w3.org/2000/xmlns/' || (name !== null && attr.name === 'name')) continue
      add(key + JSON.stringify(['@', attr.namespaceURI, attr.localName]), (label || node.tagName) + '/@' + attr.name, attr.value)
    }

    if (!node.children.length) {
      // XOAI containers left empty by a deletion do not themselves hold a metadata value.
      if (!(inXoai && (node.localName === 'metadata' || node.localName === 'element'))) {
        add(key, label, node.textContent ?? '')
      }
      return
    }
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.ELEMENT_NODE) visit(child as Element, key, label)
      else if ((child.nodeType === Node.TEXT_NODE || child.nodeType === Node.CDATA_SECTION_NODE) && child.textContent?.trim()) {
        add(key, label, child.textContent)
      }
    }
  }

  visit(root, '', '')
  return fields
}

/** Compare ordered occurrences by field, preserving duplicates and empty values. */
export function compareXmlValues(original: string, transformed: string): FieldChange[] | undefined {
  const before = fieldValues(original)
  const after = fieldValues(transformed)
  if (!before || !after) return undefined
  const changes: FieldChange[] = []
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    const previous = before.get(key)
    const next = after.get(key)
    const left = previous?.values ?? []
    const right = next?.values ?? []
    if (left.length !== right.length || left.some((value, i) => value !== right[i])) {
      changes.push({ key, label: (next ?? previous)!.label, before: left, after: right })
    }
  }
  return changes
}

/** Match equal occurrences once, in order, so only surplus duplicates are marked. */
export function unmatchedOccurrences(values: string[], other: string[]): boolean[] {
  const remaining = new Map<string, number>()
  for (const value of other) remaining.set(value, (remaining.get(value) ?? 0) + 1)
  return values.map(value => {
    const count = remaining.get(value) ?? 0
    if (!count) return true
    remaining.set(value, count - 1)
    return false
  })
}
