import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { ApiClient } from '../../api/client'
import type { Rule, RuleType } from '../../api/types'
import i18n from '../../i18n'
import './configuration-editor-i18n'
import { EnrichmentForm } from './EnrichmentForm'

afterEach(cleanup)

it.each([['rights', 'dc.rights.license_l2', 'jurisdiction', 'CO'], ['ford', 'dc.subject.ford_field', 'advantage', '0.4525']])(
  'uses a reference network for %s suggestions and preview only', async (producer, target, property, example) => {
    await i18n.changeLanguage('es')
    const config = { filename: 'qa.sqlite', mappings: [{ producer, source: target, property: 'value' }] }
    const type: RuleType = { kind: 'transformer', className: 'ImportEnrichments', name: 'ImportEnrichments', help: null, typeId: 'transformer--import-enrichments', schema: { type: 'object', properties: {
      filename: { type: 'string', title: 'Archivo' }, mappings: { type: 'array', items: { type: 'object', properties: {
        producer: { type: 'string', title: 'Productor' }, source: { type: 'string', title: 'Campo' },
        property: { type: 'string', title: 'Propiedad' },
      } } },
    } }, uiSchema: {} }
    const search = vi.fn(async () => ({ snapshot: 6, identifier: 'oai:test' }))
    const client = {
      enrichmentReferences: async () => [{ id: 33, acronym: 'AREANDINA', files: ['qa.sqlite'] }],
      enrichmentProperties: async () => [{ producer, target, property, example }],
      enrichmentExample: search,
      sampleRecord: async () => ({ xml: '<metadata/>', identifier: 'oai:test', hash: 'hash' }),
    } as unknown as ApiClient
    const save = vi.fn()
    function Editor() {
      const [configuration, update] = useState<Record<string, unknown>>(config)
      return <EnrichmentForm type={type} rule={{ configuration, typeId: type.typeId } as Rule} client={client}
        change={next => { update(next); save(next) }} />
    }
    render(<QueryClientProvider client={new QueryClient()}><Editor /></QueryClientProvider>)
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /Red de referencia/ }))
    fireEvent.click(await screen.findByRole('option', { name: 'AREANDINA' }))
    const find = await screen.findByRole('button', { name: 'Buscar registro de ejemplo' })
    const input = screen.getByRole('combobox', { name: 'Propiedad' })
    fireEvent.change(input, { target: { value: '' } })
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.click(await screen.findByRole('option', { name: property + ' · ' + example }))
    await waitFor(() => expect(save).toHaveBeenLastCalledWith({
      filename: 'qa.sqlite', mappings: [{ producer, source: target, property }],
    }))
    fireEvent.click(find)
    await screen.findByRole('button', { name: 'Transformar este XML' })
    expect(search).toHaveBeenCalledWith(33, 'qa.sqlite', producer, target)
  },
)

it('shows property names and writes JSON Pointers for group conditions', async () => {
  await i18n.changeLanguage('es')
  const target = 'dc.subject.ford_field'
  const config = (pointer: string) => ({ filename: 'qa.sqlite', groups: [{ producer: 'ford', all: [{ left: { target, pointer } }] }] })
  const object = (properties: Record<string, unknown>) => ({ type: 'object', properties })
  const array = (items: unknown) => ({ type: 'array', items })
  const string = { type: 'string' }
  const type: RuleType = { typeId: 'transformer--import-enrichments', kind: 'transformer', className: 'ImportEnrichments',
    name: 'ImportEnrichments', help: null, uiSchema: {}, schema: object({ filename: string, groups: array(object({
      producer: string, all: array(object({ left: object({ target: string, pointer: string }) })),
    })) }) }
  const client = {
    enrichmentReferences: async () => [{ id: 33, acronym: 'AREANDINA', files: ['qa.sqlite'] }],
    enrichmentProperties: async () => ['advantage', 'a/b~c'].map(property => ({ producer: 'ford', target, property, example: '0.4525' })),
  } as unknown as ApiClient
  const save = vi.fn()
  function Editor() {
    const [configuration, update] = useState<Record<string, unknown>>(config('/advantage'))
    return <EnrichmentForm client={client} type={type} rule={{ configuration, typeId: type.typeId } as Rule}
      change={next => { update(next); save(next) }} />
  }
  render(<QueryClientProvider client={new QueryClient()}><Editor /></QueryClientProvider>)
  const input = screen.getByRole('combobox', { name: 'Propiedad JSON' })
  expect(input).toHaveValue('advantage')
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /Red de referencia/ }))
  fireEvent.click(await screen.findByRole('option', { name: 'AREANDINA' }))
  await screen.findByRole('button', { name: 'Buscar registro de ejemplo' })
  for (const [label, pointer] of [['a/b~c', '/a~1b~0c'], ['advantage', '/advantage']]) {
    fireEvent.change(input, { target: { value: '' } })
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.click(await screen.findByRole('option', { name: label + ' · 0.4525' }))
    expect(input).toHaveValue(label)
    expect(save).toHaveBeenLastCalledWith(config(pointer))
  }
})
