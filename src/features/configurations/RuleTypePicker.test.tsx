import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import type { ApiClient } from '../../api/client'
import type { Rule, RuleType } from '../../api/types'
import i18n from '../../i18n'
import { ConfigurationEditPage } from './ConfigurationEditPage'
import { RuleTypePicker } from './RuleTypePicker'

afterEach(cleanup)

const length: RuleType = {
  kind: 'validator', typeId: 'validator--content-length-validator-rule-xpath', name: 'Longitud · XPath',
  capabilities: { occurrenceSelector: true }, guide: { task: 'values', example: 'Exigí entre 5 y 200 caracteres.', xoaiField: 'dc.title.*' },
  className: 'ContentLengthValidatorRuleXPath', help: 'Comprueba la extensión de un valor.',
  schema: { required: ['expression'], properties: { expression: { title: 'Expresión', type: 'string' },
    minLength: { title: 'Mínimo', type: 'integer', description: 'Umbral inferior' } } }, uiSchema: {},
}
const vocabulary: RuleType = {
  kind: 'validator', typeId: 'validator--single-accepted-vocabulary-validator-rule', name: 'Vocabulario',
  capabilities: { fixedQuantifier: 'ONE_ONLY' }, guide: { task: 'vocabularies' },
  className: 'SingleAcceptedVocabularyValidatorRule', help: 'Acepta términos del vocabulario.',
  schema: { properties: { fieldname: { title: 'Campo', type: 'string' } } }, uiSchema: {},
}
const extension: RuleType = {
  kind: 'transformer', typeId: 'transformer--extension', name: 'Limpiar código', className: 'Example',
  help: 'Recorta el prefijo del registro.', schema: { properties: { prefix: { title: 'Prefijo', type: 'string' } } }, uiSchema: {},
}

it('filters by task, symptom and parameters and exposes usage without committing a choice', async () => {
  await i18n.changeLanguage('es')
  const onChoose = vi.fn()
  render(<RuleTypePicker kind="validator" types={[length, vocabulary, extension]} onChoose={onChoose} onClose={() => {}} />)
  const search = screen.getByRole('searchbox')
  expect(screen.queryByText(extension.name)).toBeNull()
  fireEvent.change(search, { target: { value: 'inferior minimo' } })
  expect(screen.queryByRole('button', { name: vocabulary.name })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: length.name }))
  expect(screen.getByText(/entre 5 y 200 caracteres/)).toBeVisible()
  expect(screen.getByText(/Generar XPath desde campo XOAI/)).toHaveTextContent('dc.title.*')
  fireEvent.click(screen.getByText('Parámetros (2)'))
  expect(screen.getByText('Expresión · Obligatorio')).toBeVisible()
  expect(screen.getByText('Umbral inferior')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Vocabularios' }))
  expect(screen.getByRole('status')).toHaveTextContent('No se encontraron')
  fireEvent.change(search, { target: { value: '' } })
  fireEvent.click(screen.getByRole('button', { name: vocabulary.name }))
  expect(screen.queryByText(/Generar XPath desde campo XOAI/)).toBeNull()
  expect(onChoose).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Usar esta regla' }))
  expect(onChoose).toHaveBeenCalledWith(vocabulary)
})

async function renderProfile(kind: RuleType['kind'], rules: Rule[]) {
  await i18n.changeLanguage('es')
  const saveConfigurationRule = vi.fn(async (_kind, _id, rule) => rule)
  const client = {
    [kind]: async () => ({ id: 1, name: 'Perfil', rules }), saveConfigurationRule,
    ruleTypes: async () => kind === 'validator' ? [length, vocabulary] : [extension],
  } as unknown as ApiClient
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/1']}>
    <Routes><Route path="/:id" element={<ConfigurationEditPage client={client} kind={kind} />} /></Routes>
  </MemoryRouter></QueryClientProvider>)
  return saveConfigurationRule
}

it('creates an extension draft only after confirmation and preserves the current settings when browsing', async () => {
  const save = await renderProfile('transformer', [])
  const add = await screen.findByRole('button', { name: 'Añadir regla' })
  fireEvent.click(add)
  fireEvent.click(screen.getByRole('button', { name: extension.name }))
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(screen.queryByRole('button', { name: 'Editar regla' })).toBeNull()
  fireEvent.click(add)
  fireEvent.click(screen.getByRole('button', { name: extension.name }))
  fireEvent.click(screen.getByRole('button', { name: 'Usar esta regla' }))
  const editor = within(await screen.findByRole('dialog'))
  fireEvent.change(editor.getByLabelText('Prefijo'), { target: { value: 'custom-' } })
  fireEvent.click(editor.getByRole('button', { name: 'Cambiar tipo' }))
  fireEvent.click(screen.getByRole('button', { name: 'Conservar este tipo' }))
  expect(editor.getByLabelText('Prefijo')).toHaveValue('custom-')
  expect(save).not.toHaveBeenCalled()
})

it('preserves a validator draft on cancel and applies type defaults only upon choosing another type', async () => {
  const rule = { id: 7, name: 'Título', description: '', typeId: length.typeId, mandatory: true,
    quantifier: 'ALL', configuration: { expression: '//dc:title' } }
  const save = await renderProfile('validator', [rule])
  fireEvent.click(await screen.findByRole('button', { name: 'Editar regla' }))
  const editor = within(await screen.findByRole('dialog'))
  fireEvent.change(editor.getByRole('textbox', { name: /Selector de ocurrencias/ }), { target: { value: '//dc:subject' } })
  fireEvent.click(editor.getByRole('button', { name: 'Cambiar tipo' }))
  fireEvent.click(screen.getByRole('button', { name: vocabulary.name }))
  expect(screen.getByRole('alert')).toHaveTextContent('se restablecen')
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(editor.getByRole('textbox', { name: /Selector de ocurrencias/ })).toHaveValue('//dc:subject')
  fireEvent.click(editor.getByRole('button', { name: 'Cambiar tipo' }))
  fireEvent.click(screen.getByRole('button', { name: vocabulary.name }))
  fireEvent.click(screen.getByRole('button', { name: 'Usar esta regla' }))
  expect(editor.getByLabelText('Campo')).toBeVisible()
  expect(save).not.toHaveBeenCalled()
  fireEvent.click(editor.getByRole('button', { name: 'Guardar esta regla' }))
  await vi.waitFor(() => expect(save).toHaveBeenCalledWith('validator', 1, expect.objectContaining({
    id: 7, name: 'Título', mandatory: true, quantifier: 'ONE_ONLY', typeId: vocabulary.typeId, configuration: {},
  })))
})

it.each([
  ['en', 'Choose a validation rule', 'How to use it', 'Select titles with XPath', 'Use this rule'],
  ['pt', 'Escolher regra de validação', 'Como usar', 'Selecione os títulos com XPath', 'Usar esta regra'],
])('shows task guidance and actions in %s', async (language, title, usage, example, action) => {
  await i18n.changeLanguage(language)
  render(<RuleTypePicker kind="validator" types={[{ ...length, guide: { ...length.guide!, example } }]} onChoose={() => {}} onClose={() => {}} />)
  const picker = within(screen.getByRole('dialog', { name: title }))
  fireEvent.click(picker.getByRole('button', { name: length.name }))
  expect(picker.getByText(usage)).toBeVisible()
  expect(picker.getByText(example, { exact: false })).toBeVisible()
  expect(picker.getByRole('button', { name: action })).toBeVisible()
})

it.each([
  ['es', length, 'Cómo usarla', 'Ejemplo'],
  ['en', extension, 'How to use it', 'Example'],
  ['pt', extension, 'Como usar', 'Exemplo'],
] as const)('finds and displays the annotated instructions and example in %s', async (language, type, heading, exampleHeading) => {
  await i18n.changeLanguage(language)
  const guide = { task: 'other', usage: 'dc.identifier.uri', example: 'doi:10.1234/abc → https://doi.org/10.1234/abc' }
  render(<RuleTypePicker kind={type.kind} types={[{ ...type, guide }]} onChoose={() => {}} onClose={() => {}} />)
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: guide.usage } })
  fireEvent.click(screen.getByRole('button', { name: type.name }))
  for (const text of [heading, guide.usage, exampleHeading, guide.example]) expect(screen.getByText(text)).toBeVisible()
})
