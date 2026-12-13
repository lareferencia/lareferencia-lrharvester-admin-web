import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import type { ApiClient } from '../../api/client'
import { ApiError } from '../../api/problem-detail'
import type { Rule, RulePreviewRequest, RuleType } from '../../api/types'
import i18n from '../../i18n'
import { ConfigurationEditPage } from './ConfigurationEditPage'
import { RulePreview } from './RulePreview'

const xpathType = 'validator--xpath-validator-rule'

afterEach(cleanup)

const type: RuleType = {
  kind: 'validator', typeId: xpathType, capabilities: { xpathAssertion: true }, className: 'XPathValidatorRule', name: 'XPath', help: null, uiSchema: {},
  schema: { type: 'object', properties: {
    applyWhen: { type: 'string', title: 'Aplicar cuando' },
    mode: { type: 'string', title: 'Qué comprobar', default: 'BOOLEAN', 'x-initial-value': 'NODE_COUNT', oneOf: [
      { const: 'BOOLEAN', title: 'Condición verdadera' }, { const: 'NODE_COUNT', title: 'Cantidad de coincidencias' },
    ] },
    expression: { type: 'string', title: 'Expresión XPath' },
    namespaces: { type: 'object', additionalProperties: { type: 'string' } },
  } },
}

const stored: Rule = {
  id: 8, typeId: xpathType, name: 'Título', description: null, mandatory: true, quantifier: 'ONE_ONLY',
  configuration: { mode: 'NODE_COUNT', expression: '//custom:title', applyWhen: 'true()', namespaces: { custom: 'urn:catalog' } },
}

async function openRule(rule?: Rule) {
  await i18n.changeLanguage('es')
  const saveConfigurationRule = vi.fn(async (_kind, _id, draft: Rule) => draft)
  const createValidator = vi.fn()
  const client = {
    ruleTypes: async () => [type],
    validator: async () => ({ id: 1, name: 'Perfil', description: null, rules: [rule] }),
    saveConfigurationRule,
    createValidator,
  } as unknown as ApiClient
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[rule ? '/1' : '/new']}>
    <Routes><Route path="/:id" element={<ConfigurationEditPage client={client} kind="validator" />} /></Routes>
  </MemoryRouter></QueryClientProvider>)
  fireEvent.click(await screen.findByRole('button', { name: rule ? 'Editar regla' : 'Añadir regla' }))
  if (!rule) {
    const picker = within(await screen.findByRole('dialog', { name: 'Elegir regla de validación' }))
    fireEvent.click(picker.getByRole('button', { name: 'XPath' }))
    fireEvent.click(picker.getByRole('button', { name: 'Usar esta regla' }))
  }
  return { editor: within(await screen.findByRole('dialog')), saveConfigurationRule, createValidator }
}

async function choose(label: string, value: string) {
  fireEvent.mouseDown(within(screen.getByRole('dialog')).getByRole('combobox', { name: label }))
  fireEvent.click(await screen.findByRole('option', { name: value }))
}

it('starts a new XPath rule in existence mode and keeps the expression when the criterion changes', async () => {
  const { editor } = await openRule()
  const criterion = editor.getByRole('combobox', { name: 'Qué debe cumplirse' })
  expect(criterion).toHaveTextContent('Al menos una coincidencia')
  expect(editor.getByRole('textbox', { name: /Qué nodos buscar/ })).toHaveValue('')
  expect(editor.getByText('Ejemplo XOAI para buscar al menos un título')).toBeVisible()
  expect(editor.getByRole('combobox', { name: 'A qué registros se aplica' })).toHaveTextContent('A todos los registros')
  expect(editor.queryByRole('textbox', { name: /Aplicar cuando/ })).toBeNull()
  expect(editor.getByRole('button', { name: 'Prefijos XPath personalizados (opcional)' })).toHaveAttribute('aria-expanded', 'false')
  fireEvent.change(editor.getByRole('textbox', { name: /Qué nodos buscar/ }), { target: { value: '//dc:title' } })
  fireEvent.mouseDown(criterion)
  const options = within(await screen.findByRole('listbox'))
  expect(options.getAllByRole('option')).toHaveLength(4)
  fireEvent.click(options.getByRole('option', { name: 'La expresión es verdadera' }))
  expect(editor.getByRole('textbox', { name: /Condición que debe cumplirse/ })).toHaveValue('//dc:title')
  expect(editor.getByText('Ejemplo XOAI para comprobar si hay un título con texto')).toBeVisible()
  expect(editor.queryByRole('combobox', { name: 'Cuantificador' })).toBeNull()
})

it.each([
  ['Al menos una coincidencia', 'NODE_COUNT', 'ONE_OR_MORE'],
  ['Exactamente una coincidencia', 'NODE_COUNT', 'ONE_ONLY'],
  ['Ninguna coincidencia', 'NODE_COUNT', 'ZERO_ONLY'],
  ['La expresión es verdadera', 'BOOLEAN', 'ONE_ONLY'],
])('saves “%s” with its core mode and quantifier', async (choice, mode, quantifier) => {
  const { editor, saveConfigurationRule } = await openRule(stored)
  expect(editor.getByRole('combobox', { name: 'Qué debe cumplirse' })).toHaveTextContent('Exactamente una coincidencia')
  await choose('Qué debe cumplirse', choice)
  fireEvent.click(editor.getByRole('button', { name: 'Guardar esta regla' }))
  await waitFor(() => expect(saveConfigurationRule).toHaveBeenCalledWith('validator', 1, {
    ...stored, quantifier, configuration: { ...stored.configuration, mode },
  }))
})

it('preserves implicit boolean mode, an old quantifier and a blank stored condition when saved unchanged', async () => {
  const rule = { ...stored, quantifier: 'ALL', configuration: { expression: 'false()', applyWhen: '' } }
  const { editor, saveConfigurationRule } = await openRule(rule)
  expect(editor.getByRole('combobox', { name: 'Qué debe cumplirse' })).toHaveTextContent('La expresión es verdadera')
  expect(editor.getByRole('combobox', { name: 'A qué registros se aplica' })).toHaveTextContent('A todos los registros')
  fireEvent.click(editor.getByRole('button', { name: 'Guardar esta regla' }))
  await waitFor(() => expect(saveConfigurationRule).toHaveBeenCalledWith('validator', 1, rule))
})

it('restores a conditional draft when re-enabled, excludes it for all records and edits custom namespace values', async () => {
  const { editor, saveConfigurationRule } = await openRule(stored)
  const condition = () => editor.getByRole('textbox', { name: /Aplicar cuando/ })
  expect(condition()).toHaveValue('true()')
  fireEvent.change(condition(), { target: { value: 'false()' } })
  await choose('A qué registros se aplica', 'A todos los registros')
  expect(editor.queryByRole('textbox', { name: /Aplicar cuando/ })).toBeNull()
  await choose('A qué registros se aplica', 'Solo cuando se cumple una condición')
  expect(condition()).toHaveValue('false()')
  fireEvent.change(condition(), { target: { value: '' } })
  expect(editor.getByRole('button', { name: 'Guardar esta regla' })).toBeDisabled()
  await choose('A qué registros se aplica', 'A todos los registros')
  expect(editor.getByRole('button', { name: 'Prefijos XPath personalizados (opcional)' })).toHaveAttribute('aria-expanded', 'true')
  const prefix = editor.getByDisplayValue('custom')
  fireEvent.change(prefix, { target: { value: 'catalog' } })
  fireEvent.blur(prefix)
  fireEvent.change(editor.getByDisplayValue('urn:catalog'), { target: { value: 'urn:changed' } })
  fireEvent.change(editor.getByRole('textbox', { name: /Qué nodos buscar/ }), { target: { value: '//catalog:title' } })
  fireEvent.click(editor.getByRole('button', { name: 'Guardar esta regla' }))
  await waitFor(() => expect(saveConfigurationRule).toHaveBeenCalledWith('validator', 1, {
    ...stored, configuration: { mode: 'NODE_COUNT', expression: '//catalog:title', namespaces: { catalog: 'urn:changed' } },
  }))
})

it('keeps an unfinished condition visible when reopening a new rule and blocks profile creation', async () => {
  const { editor, createValidator } = await openRule()
  fireEvent.change(editor.getByRole('textbox', { name: /Nombre/ }), { target: { value: 'Título' } })
  fireEvent.change(editor.getByRole('textbox', { name: /Qué nodos buscar/ }), { target: { value: '//dc:title' } })
  await choose('A qué registros se aplica', 'Solo cuando se cumple una condición')
  fireEvent.click(editor.getByRole('button', { name: 'Cerrar' }))
  const warning = within(screen.getByRole('dialog', { name: '¿Cerrar la regla sin guardar?' }))
  fireEvent.click(warning.getByRole('button', { name: 'Cerrar sin guardar' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  const profileName = await screen.findByRole('textbox', { name: /Nombre/ })
  fireEvent.change(profileName, { target: { value: 'Perfil nuevo' } })
  fireEvent.click(screen.getByRole('button', { name: /Crear validador/i }))
  expect(createValidator).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Editar regla' }))
  const reopened = within(await screen.findByRole('dialog'))
  expect(reopened.getByRole('textbox', { name: /Aplicar cuando/ })).toHaveAttribute('aria-invalid', 'true')
})

const verdicts = [
  ['es', 'No aplica', 'Validar este XML', 'Aplicar cuando · Falso', 'Resultado de la expresión · Falso', 'Nodos seleccionados · 2'],
  ['en', 'Not applicable', 'Validate this XML', 'Apply when · False', 'Expression result · False', 'Selected nodes · 2'],
  ['pt', 'Não se aplica', 'Validar este XML', 'Aplicar quando · Falso', 'Resultado da expressão · Falso', 'Nós selecionados · 2'],
]
it.each(verdicts)('renders XPath applicability, boolean values, node counts and input errors in %s', async (lang, skipped, run, condition, bool, count) => {
  await i18n.changeLanguage(lang)
  const trace = { condition: null, booleanValue: null, nodeCount: null, sample: [] }
  const previewRule = vi.fn()
    .mockResolvedValueOnce({ valid: true, applicable: false, xpath: { ...trace, condition: false }, occurrences: [] })
    .mockResolvedValueOnce({ valid: false, applicable: true, xpath: { ...trace, booleanValue: false }, occurrences: [] })
    .mockResolvedValueOnce({ valid: true, applicable: true, xpath: { ...trace, nodeCount: 2, sample: ['A', 'B'] }, occurrences: [] })
    .mockRejectedValueOnce(new ApiError({ code: 'XPATH_INVALID_EXPRESSION', field: 'applyWhen' }, 422))
  const request: RulePreviewRequest = { typeId: xpathType, configuration: {}, identifier: 'sample', version: 'ORIGINAL', hash: 'stored' }
  render(<QueryClientProvider client={new QueryClient()}><RulePreview client={{ previewRule } as unknown as ApiClient}
    kind="validator" snapshot={1} xml="<record/>" request={request} /></QueryClientProvider>)
  const button = screen.getByRole('button', { name: run })
  fireEvent.click(button)
  expect(await screen.findByText(skipped)).toBeVisible()
  expect(screen.getByText(condition)).toBeVisible()
  fireEvent.click(button)
  expect(await screen.findByText(bool)).toBeVisible()
  fireEvent.click(button)
  expect(await screen.findByText(count)).toBeVisible()
  expect(screen.getAllByRole('listitem').map(item => item.textContent)).toEqual(['A', 'B'])
  fireEvent.click(button)
  expect(await screen.findByText(i18n.t('configurationEditor.xpath.errors.XPATH_INVALID_EXPRESSION', {
    field: i18n.t('configurationEditor.xpath.fields.applyWhen'),
  }))).toBeVisible()
})
