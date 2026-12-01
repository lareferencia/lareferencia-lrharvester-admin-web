import { Box } from '@mui/material'

export function XmlCode({ xml, search }: { xml: string; search: string }) {
  const lines = formatXml(xml).split('\n')
  const needle = search.trim().toLocaleLowerCase()
  return <Box component="pre" sx={{ m: 0, p: 2.25, overflow: 'auto', maxHeight: 450, bgcolor: '#10263a', color: '#e8f0f5', borderRadius: 2, fontSize: 12, lineHeight: 1.65, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>{lines.map((line, index) => <Box component="span" key={index} sx={{ display: 'block', borderRadius: .5, px: .5, mx: -.5, bgcolor: needle && line.toLocaleLowerCase().includes(needle) ? 'rgba(250, 204, 21, .25)' : 'transparent' }}>{highlightXmlLine(line)}</Box>)}</Box>
}

function highlightXmlLine(line: string) { return line.split(/(<[^>]+>)/g).map((part, index) => part.startsWith('</') ? <Box component="span" key={index} sx={{ color: '#93c5fd' }}>{part}</Box> : part.startsWith('<') ? <Box component="span" key={index} sx={{ color: '#7dd3fc' }}>{part}</Box> : <Box component="span" key={index} sx={{ color: '#e5edf3' }}>{part}</Box>) }
function formatXml(xml: string) { let padding = 0; return xml.replace(/>\s*</g, '><').replace(/(>)(<)(\/?)/g, '$1\n$2$3').split('\n').map(line => { if (line.match(/^<\//)) padding = Math.max(0, padding - 1); const value = `${'  '.repeat(padding)}${line}`; if (line.match(/^<[^!?/][^>]*[^/]>/) && !line.includes('</')) padding++; return value }).join('\n') }
