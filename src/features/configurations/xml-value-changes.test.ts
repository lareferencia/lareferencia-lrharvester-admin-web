import { expect, it } from 'vitest'
import { compareXmlValues, unmatchedOccurrences } from './xml-value-changes'

const metadata = (fields: string) => '<metadata xmlns="http://www.lyncode.com/xoai"><element name="dc">' + fields + '</element></metadata>'
const titles = (values: string[]) => '<element name="title">' + values.map(value => '<field name="value">' + value + '</field>').join('') + '</element>'

it('compares repetitions and order within each XOAI field', () => {
  const values = ['A', 'B', 'C', 'B']
  const changes = compareXmlValues(metadata(titles(values)), metadata(titles(['A', 'B', 'C'])))
  expect(changes).toEqual([expect.objectContaining({ label: 'dc.title', before: values, after: ['A', 'B', 'C'] })])
  expect(unmatchedOccurrences(values, ['A', 'B', 'C'])).toEqual([false, false, false, true])
  expect(compareXmlValues(metadata(titles(['A', 'B'])), metadata(titles(['B', 'A'])))).toHaveLength(1)
})

it('distinguishes an empty field from absence, and preserves whitespace changes', () => {
  const changes = compareXmlValues(metadata('<field name="handle"/>' + titles([' A '])), metadata(titles(['A']) + '<field name="id">1</field>'))
  expect(changes).toMatchObject([
    { label: 'dc:handle', before: [''], after: [] },
    { label: 'dc.title', before: [' A '], after: ['A'] },
    { label: 'dc:id', before: [], after: ['1'] },
  ])
})

it('compares XML attributes and text independently of namespace prefixes and indentation', () => {
  const left = '<a:r xmlns:a="urn:r"><a:t xml:lang="es"><![CDATA[A]]></a:t></a:r>'
  const right = '<b:r xmlns:b="urn:r">\n<b:t xml:lang="pt">A</b:t>\n</b:r>'
  expect(compareXmlValues(left, right)).toMatchObject([{ before: ['es'], after: ['pt'] }])
  expect(compareXmlValues(left, right.replace('"pt"', '"es"'))).toEqual([])
  expect(compareXmlValues(left, '<broken>')).toBeUndefined()
})
