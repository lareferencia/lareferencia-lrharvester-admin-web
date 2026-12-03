import { structuredPatch } from 'diff'

const xmlNamespace = 'http://www.w3.org/XML/1998/namespace'
const xmlnsNamespace = 'http://www.w3.org/2000/xmlns/'

// Use the same prefix for a URI in both documents, even if a serializer renamed it.
class NamespaceNames {
  private prefixes = new Map<string, string>([[xmlNamespace, 'xml']])
  private used = new Set(['xml', 'xmlns'])

  prefix(uri: string, preferred: string | null): string {
    const known = this.prefixes.get(uri)
    if (known !== undefined) return known
    let prefix = preferred || 'ns'
    while (this.used.has(prefix)) prefix += '_'
    this.used.add(prefix)
    this.prefixes.set(uri, prefix)
    return prefix
  }
}

function escapeText(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('\r', '&#13;').replaceAll('\n', '&#10;')
}

function quoteAttribute(value: string) {
  return '"' + escapeText(value).replaceAll('"', '&quot;').replaceAll('\t', '&#9;') + '"'
}

/** Put elements on comparable lines while keeping whitespace inside metadata values. */
function normalizedXml(doc: Document, names: NamespaceNames, defaultNamespace: string | null) {
  const lines: string[] = []
  function visit(node: Node, depth: number, scope: ReadonlyMap<string, string>, preserveSpace: boolean) {
    const indent = '  '.repeat(depth)
    if (node.nodeType !== Node.ELEMENT_NODE) {
      if (node.nodeType === Node.COMMENT_NODE || node.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
        lines.push(indent + new XMLSerializer().serializeToString(node))
      } else if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
        lines.push(indent + escapeText(node.nodeValue ?? ''))
      }
      return
    }

    const element = node as Element
    const bindings = new Map(scope)
    const attributes: string[] = []
    function qualifiedName(local: string, uri: string | null, preferred: string | null, attribute = false) {
      if (attribute && !uri) return local
      const prefix = uri && (uri !== defaultNamespace || attribute) ? names.prefix(uri, preferred) : ''
      if ((bindings.get(prefix) ?? '') !== (uri ?? '')) {
        attributes.push((prefix ? 'xmlns:' + prefix : 'xmlns') + '=' + quoteAttribute(uri ?? ''))
        bindings.set(prefix, uri ?? '')
      }
      return prefix ? prefix + ':' + local : local
    }

    const tag = qualifiedName(element.localName, element.namespaceURI, element.prefix)
    for (const attr of Array.from(element.attributes)) {
      if (attr.namespaceURI === xmlnsNamespace) continue
      attributes.push(qualifiedName(attr.localName, attr.namespaceURI, attr.prefix, true) + '=' + quoteAttribute(attr.value))
    }
    const start = indent + '<' + [tag, ...attributes.sort()].join(' ')
    const space = element.getAttributeNS(xmlNamespace, 'space')
    const preserve = space === 'preserve' || (space === null && preserveSpace)
    const nodes = Array.from(element.childNodes)
    const isText = (n: Node) => n.nodeType === Node.TEXT_NODE || n.nodeType === Node.CDATA_SECTION_NODE
    if (nodes.every(isText)) {
      const value = element.textContent ?? ''
      lines.push(value ? start + '>' + escapeText(value) + '</' + tag + '>' : start + '/>')
      return
    }

    const mixed = nodes.some(n => isText(n) && n.nodeValue?.trim())
    lines.push(start + '>')
    for (const child of nodes) {
      if (!preserve && !mixed && isText(child) && !child.nodeValue?.trim()) continue
      visit(child, depth + 1, bindings, preserve)
    }
    lines.push(indent + '</' + tag + '>')
  }

  // CDATA and ordinary text are equivalent, including adjacent runs in mixed content.
  const cdata = doc.createTreeWalker(doc, NodeFilter.SHOW_CDATA_SECTION)
  const sections: Node[] = []
  while (cdata.nextNode()) sections.push(cdata.currentNode)
  for (const section of sections) section.parentNode?.replaceChild(doc.createTextNode(section.nodeValue ?? ''), section)
  doc.normalize()
  for (const node of Array.from(doc.childNodes)) visit(node, 0, new Map([['xml', xmlNamespace]]), false)
  return lines.join('\n') + '\n'
}

export function xmlDiff(original: string, transformed: string) {
  const parser = new DOMParser()
  const before = parser.parseFromString(original, 'application/xml')
  const after = parser.parseFromString(transformed, 'application/xml')
  if ([before, after].some(doc => doc.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml', 'parsererror').length)) {
    return undefined
  }
  const names = new NamespaceNames()
  const root = before.documentElement
  const defaultNamespace = root.prefix ? null : root.namespaceURI
  const left = normalizedXml(before, names, defaultNamespace)
  const right = normalizedXml(after, names, defaultNamespace)
  return structuredPatch('before', 'after', left, right, undefined, undefined,
    { context: 3, timeout: 500 })?.hunks
}
