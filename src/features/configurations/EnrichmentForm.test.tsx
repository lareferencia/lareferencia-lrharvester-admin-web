import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { ApiClient } from '../../api/client'
import type { Rule, RuleType } from '../../api/types'
import i18n from '../../i18n'
import './configuration-editor-i18n'
import { SchemaRuleForm } from './SchemaRuleForm'

afterEach(cleanup)

const type: RuleType = {
  kind: 'transformer', className: 'ImportEnrichments', name: 'ImportEnrichments', help: null,
  typeId: 'transformer--test-schema-hints', uiSchema: {},
  schema: {
    type: 'object',
    'x-editor-template': 'enrichment-field-rows',
    'x-editor-suggestions': 'enrichment-sqlite',
    required: ['filename', 'fields'],
    properties: {
      filename: { type: 'string', title: 'Archivo SQLite' },
      fields: { type: 'array', items: {
        type: 'object',
        required: ['producer', 'source'],
        properties: {
          producer: { type: 'string', title: 'Productor' },
          source: { type: 'string', title: 'Campo de origen' },
          destination: { type: 'string', title: 'Destino XOAI' },
          condition: { type: 'object', title: 'Condición numérica', required: ['property', 'operator', 'threshold'],
            properties: {
              property: { type: 'string', title: 'Propiedad a evaluar' },
              operator: { type: 'string', title: 'Operador', oneOf: [{ const: 'gte', title: 'Al menos' }, { const: 'eq', title: 'Igual a' }] },
              threshold: { type: 'number', title: 'Umbral del esquema' },
            },
          },
        },
      } },
    },
  },
}

function editor(configuration: Record<string, unknown>, client = { enrichmentReferences: async () => [] } as unknown as ApiClient, ruleType = type) {
  const change = vi.fn()
  function Editor() {
    const [draft, setDraft] = useState(configuration)
    return <SchemaRuleForm client={client} type={ruleType}
      rule={{ configuration: draft, typeId: ruleType.typeId } as Rule}
      change={next => { change(next); setDraft(next) }} />
  }
  render(<QueryClientProvider client={new QueryClient()}><Editor /></QueryClientProvider>)
  return change
}


it.each([['rights', 'dc.rights.license_l2', 'jurisdiction', 'CO'], ['ford', 'dc.subject.ford_field', 'advantage', '0.4525']])(
  'uses a reference network for %s field suggestions', async (producer, target, property, example) => {
    await i18n.changeLanguage('es')
    const config = { filename: 'qa.sqlite', fields: [{ producer, source: target }] }
    const client = {
      enrichmentReferences: async () => [{ id: 33, acronym: 'AREANDINA', files: ['qa.sqlite'] }],
      enrichmentProperties: async () => [{ producer, target, property, example }],
    } as unknown as ApiClient
    const save = editor(config, client)
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /Red de referencia/ }))
    fireEvent.click(await screen.findByRole('option', { name: 'AREANDINA' }))
    expect(await screen.findByText(property)).toBeVisible()
    expect(screen.queryByRole('combobox', { name: 'Propiedad' })).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: /Solo para pruebas/ })).toBeInTheDocument()
    const destination = screen.getByRole('textbox', { name: 'Destino XOAI' })
    fireEvent.change(destination, { target: { value: 'dc.subject.prd_test' } })
    expect(JSON.parse(JSON.stringify(save.mock.lastCall?.[0]))).toEqual({
      filename: 'qa.sqlite', fields: [{ producer, source: target, destination: 'dc.subject.prd_test' }],
    })
  },
)

it('edits the predicted area threshold in its row and preserves the other fields', async () => {
  await i18n.changeLanguage('es')
  const target = 'dc.subject.ford_predicted_area'
  const field = { producer: 'ford', source: 'dc.subject.ford_parent_area' }
  const area = {producer:'ford', source:target, condition:{property:'probability', operator:'gte', threshold:0.7}}
  const config = { filename:'enrichments.sqlite', fields:[field,area] }
  const save = editor(config)
  fireEvent.click(screen.getByRole('button', { name: /P ≥ 0,70/ }))
  const areaRow = screen.getByRole('button', { name: /P ≥ 0,70/ }).parentElement!.parentElement!
  const threshold = within(areaRow).getByRole('spinbutton', { name: /Umbral del esquema/ })
  fireEvent.change(threshold, { target: { value: '0.6999' } })
  expect(screen.getByRole('button', { name: /P ≥ 0,6999/ })).toBeVisible()
  expect(save.mock.lastCall?.[0]).toMatchObject({
    ...config, fields: [field, { ...area, condition: { ...area.condition, threshold: 0.6999 } }],
  })
  fireEvent.click(within(areaRow).getByRole('button', { name: 'Quitar condición' }))
  expect(within(areaRow).queryByRole('spinbutton')).toBeNull()
  expect(save.mock.lastCall?.[0].fields[1].condition).toBeUndefined()
  fireEvent.click(within(areaRow).getByRole('button', { name: 'Agregar condición' }))
  expect(within(areaRow).getByRole('spinbutton', { name: /Umbral del esquema/ })).toBeVisible()
  expect(within(areaRow).getByRole('combobox', { name: /Operador/ })).toBeVisible()
})

it('uses the regular schema form for unregistered hints even for the import rule ID', async () => {
  await i18n.changeLanguage('es')
  const schema = {
    ...type.schema,
    'x-editor-template': 'unregistered-template',
    'x-editor-suggestions': 'unregistered-provider',
  }
  editor({ filename: 'enrichments.sqlite' }, undefined,
    { ...type, typeId: 'transformer--import-enrichments', schema })
  expect(screen.getByRole('textbox', { name: /Archivo SQLite/ })).toHaveValue('enrichments.sqlite')
  expect(screen.queryByRole('combobox', { name: /Red de referencia/ })).toBeNull()
})
