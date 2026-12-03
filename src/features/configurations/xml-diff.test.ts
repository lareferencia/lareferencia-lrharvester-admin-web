import { expect, it } from 'vitest'
import { xmlDiff } from './xml-diff'

it('ignores indentation, attribute order, namespace aliases, empty tag syntax and CDATA spelling', () => {
  const before = '<m:r xmlns:m="urn:r" a="1" b="2"><m:x/><m:y>A &amp; B</m:y></m:r>'
  const after = '<?xml version="1.0"?><r b="2" xmlns="urn:r" a="1">\n  <x></x>\n  <y><![CDATA[A & B]]></y>\n</r>'
  expect(xmlDiff(before, after)).toEqual([])
  expect(xmlDiff('<r>pre<x/>a<![CDATA[b]]></r>', '<r>pre<x/>ab</r>')).toEqual([])
  expect(xmlDiff(before, '<broken>')).toBeUndefined()
})

it('preserves significant whitespace and changes to a namespace URI', () => {
  expect(xmlDiff('<r> A </r>', '<r>A</r>')?.[0].lines).toEqual(['-<r> A </r>', '+<r>A</r>'])
  expect(xmlDiff('<r xml:space="preserve"> <x/></r>', '<r xml:space="preserve"><x/></r>')).toHaveLength(1)
  expect(xmlDiff('<r xmlns="urn:one"/>', '<r xmlns="urn:two"/>')).toHaveLength(1)
})

it('shows additions and removals surrounded by three lines of unchanged XML', () => {
  const rows = Array.from({ length: 22 }, (_, i) => '<v>' + i + '</v>')
  const before = '<r>' + rows.join('') + '</r>'
  const after = before.replace('<v>4</v>', '<v>new</v>').replace('<v>18</v>', '')
  const hunks = xmlDiff(before, after)
  expect(hunks).toHaveLength(2)
  expect(hunks?.[0].lines).toEqual(['   <v>1</v>', '   <v>2</v>', '   <v>3</v>', '-  <v>4</v>', '+  <v>new</v>',
    '   <v>5</v>', '   <v>6</v>', '   <v>7</v>'])
  expect(hunks?.[1].lines).toContain('-  <v>18</v>')
})
