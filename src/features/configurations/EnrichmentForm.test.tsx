import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { ApiClient } from '../../api/client'
import type { Rule, RuleType } from '../../api/types'
import i18n from '../../i18n'
import './configuration-editor-i18n'
import { EnrichmentRows } from './EnrichmentRows'
import { EnrichmentForm } from './EnrichmentForm'

afterEach(cleanup)

it.each([['rights', 'dc.rights.license_l2', 'jurisdiction', 'CO'], ['ford', 'dc.subject.ford_field', 'advantage', '0.4525']])(
  'uses a reference network for %s suggestions and preview only', async (producer, target, property, example) => {
    await i18n.changeLanguage('es')
    const config = { filename: 'qa.sqlite', fields: [{ producer, source: target, property: 'value' }] }
    const type: RuleType = { kind: 'transformer', className: 'ImportEnrichments', name: 'ImportEnrichments', help: null, typeId: 'transformer--import-enrichments', schema: { type: 'object', properties: {
      filename: { type: 'string', title: 'Archivo' }, fields: { type: 'array', items: { type: 'object', properties: {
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
    fireEvent.click(screen.getByRole('button', { name:'Editar' }))
    const input = screen.getByRole('combobox', { name: 'Propiedad' })
    fireEvent.change(input, { target: { value: '' } })
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.click(await screen.findByRole('option', { name: property }))
    await waitFor(() => expect(save).toHaveBeenLastCalledWith({
      filename: 'qa.sqlite', fields: [{ producer, source: target, property }],
    }))
    fireEvent.click(find)
    await screen.findByRole('button', { name: 'Transformar este XML' })
    expect(search).toHaveBeenCalledWith(33, 'qa.sqlite', producer, target)
  },
)

it('edits the predicted area threshold in its row and preserves the other fields', async () => {
  await i18n.changeLanguage('es')
  const target = 'dc.subject.ford_predicted_area'
  const field = { producer: 'ford', source: 'dc.subject.ford_parent_area', property: 'value' }
  const area = {producer:'ford', source:target, condition:{property:'probability', operator:'gte', threshold:0.7}}
  const config = { filename:'enrichments.sqlite', fields:[field,area] }
  const save = vi.fn()
  function Editor() {
    const [configuration, update] = useState<Record<string, unknown>>(config)
    return <EnrichmentRows configuration={configuration} properties={[]}
      change={next => { update(next); save(next) }} />
  }
  render(<Editor />)
  const row = screen.getByText('P ≥ 0,70').parentElement!
  fireEvent.click(within(row).getByRole('button', { name: 'Editar' }))
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Umbral' }), {target:{value:'0.6999'}})
  expect(screen.getByText('P ≥ 0,6999')).toBeInTheDocument()
  expect(save.mock.lastCall?.[0]).toEqual({
    ...config, fields:[field,{...area,condition:{...area.condition,threshold:0.6999}}],
  })
})
