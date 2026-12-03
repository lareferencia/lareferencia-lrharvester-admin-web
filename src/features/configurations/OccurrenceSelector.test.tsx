import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import type { ApiClient } from '../../api/client'
import i18n from '../../i18n'
import { ConfigurationEditPage } from './ConfigurationEditPage'
import { xoaiToXPath } from './xoai-selector'

afterEach(cleanup)

it.each([
  ['validator', 'validator--content-length-validator-rule-xpath'],
  ['transformer', 'transformer--remove-empty-occurrences-rule-xpath'],
] as const)('opens the optional prefixes section only for configured %s rules', async (kind, typeId) => {
  await i18n.changeLanguage('es')
  const rules = [
    { id: 1, typeId, name: 'Título', configuration: { expression: '//dc:title' } },
    { id: 2, typeId, name: 'MODS', configuration: { expression: '//mods:title', namespaces: { mods: 'http://www.loc.gov/mods/v3' } } },
    { id: 3, typeId, name: 'Fecha', configuration: { expression: '//dc:date', namespaces: {} } },
  ]
  const schema = { type: 'object', properties: {
    expression: { type: 'string' }, namespaces: { type: 'object', additionalProperties: { type: 'string' } },
  } }
  const client = {
    ruleTypes: async () => [{ typeId, kind, capabilities: { occurrenceSelector: true }, schema, uiSchema: {}, name: 'XPath' }],
    [kind]: async () => ({ id: 1, name: 'Perfil', rules }),
  } as unknown as ApiClient
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/1']}>
    <Routes><Route path="/:id" element={<ConfigurationEditPage client={client} kind={kind} />} /></Routes>
  </MemoryRouter></QueryClientProvider>)
  for (const [index, rule] of rules.entries()) {
    fireEvent.click((await screen.findAllByRole('button', { name: 'Editar regla' }))[index])
    const editor = within(await screen.findByRole('dialog'))
    const section = editor.getByRole('button', { name: 'Prefijos XPath personalizados (opcional)' })
    const configured = Boolean(rule.configuration.namespaces?.mods)
    expect(section).toHaveAttribute('aria-expanded', String(configured))
    if (configured) expect(editor.getByDisplayValue('http://www.loc.gov/mods/v3')).toBeVisible()
    fireEvent.click(section)
    expect(section).toHaveAttribute('aria-expanded', String(!configured))
    fireEvent.click(editor.getByRole('button', { name: 'Cerrar' }))
  }
})

it.each(['validator', 'transformer'] as const)('generates, edits and previews the draft selector in %s', async kind => {
  await i18n.changeLanguage('es')
  const typeId = kind + '--extension-probe'
  const rule = { id: 2, name: 'Test', typeId, configuration: {}, quantifier: 'ALL', runOrder: 0 }
  const type = { typeId, kind, capabilities: { occurrenceSelector: true }, name: 'Test XPath', schema: { type: 'object', properties: {
    expression: { type: 'string' },
  } }, uiSchema: {} }
  const previewSelection = vi.fn().mockResolvedValue({ count: 1, sample: ['Libro'] })
  const saveConfigurationRule = vi.fn()
  const client = {
    ruleTypes: async () => [type], [kind]: async () => ({ id: 1, name: 'Perfil', rules: [rule] }),
    sampleNetworks: async () => [{ id: 1, acronym: 'AREANDINA', name: 'Repo' }],
    sampleHarvests: async () => [{ id: 6 }], sampleRecord: async () => ({
      identifier: 'oai:test:1', publishedAvailable: false, hash: 'stored', xml: '<record/>',
    }), previewSelection, saveConfigurationRule,
  } as unknown as ApiClient
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/1']}>
    <Routes><Route path="/:id" element={<ConfigurationEditPage client={client} kind={kind} />} /></Routes>
  </MemoryRouter></QueryClientProvider>)
  fireEvent.click(await screen.findByRole('button', { name: 'Editar regla' }))
  const editor = within(await screen.findByRole('dialog'))
  fireEvent.click(editor.getByRole('button', { name: 'Generar XPath desde campo XOAI' }))
  const field = editor.getByLabelText('Campo XOAI')
  const xpath = editor.getByRole('textbox', { name: /Selector de ocurrencias/ })
  expect(editor.queryByRole('button', { name: 'Usar este XPath' })).toBeNull()
  fireEvent.change(field, { target: { value: 'dc.title' } })
  expect(xpath).toHaveValue(xoaiToXPath('dc.title'))
  fireEvent.change(field, { target: { value: 'dc.title.' } })
  expect(field).toBeInvalid()
  expect(xpath).toHaveValue(xoaiToXPath('dc.title'))
  fireEvent.change(field, { target: { value: 'dc.title.*' } })
  expect(field).toBeValid()
  expect(xpath).toHaveValue(xoaiToXPath('dc.title.*'))
  fireEvent.change(field, { target: { value: '' } })
  expect(xpath).toHaveValue(xoaiToXPath('dc.title.*'))
  fireEvent.change(xpath, { target: { value: '//dc:title' } })
  fireEvent.click(editor.getByText('Probar esta regla'))
  const source = editor.getByRole('combobox', { name: i18n.t('configurationEditor.sample.network') })
  fireEvent.mouseDown(source)
  fireEvent.click(await screen.findByRole('option', { name: /AREANDINA/ }))
  fireEvent.click(await editor.findByRole('button', { name: i18n.t('configurationEditor.sample.load') }))
  fireEvent.click(await editor.findByRole('button', { name: 'Ver coincidencias' }))
  expect(await editor.findByText('Libro')).toBeVisible()
  expect(previewSelection).toHaveBeenCalledWith(6, expect.objectContaining({ expression: '//dc:title', hash: 'stored', version: 'ORIGINAL' }))
  expect(saveConfigurationRule).not.toHaveBeenCalled()
})
