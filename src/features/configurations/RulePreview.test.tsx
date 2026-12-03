import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ApiClient } from '../../api/client'
import type { RulePreviewRequest } from '../../api/types'
import i18n from '../../i18n'
import './configuration-editor-i18n'
import { RulePreview } from './RulePreview'

const xpathType = 'validator--xpath-validator-rule'

afterEach(cleanup)

const draft: RulePreviewRequest = {
  typeId: xpathType, configuration: { mode: 'NODE_COUNT', expression: '//title' },
  identifier: 'oai:test:1', version: 'ORIGINAL', hash: 'original',
}
const trace = { condition: null, booleanValue: null, nodeCount: 0, sample: [] }

function renderPreview(request: RulePreviewRequest) {
  const client = new ApiClient('')
  const previewRule = vi.spyOn(client, 'previewRule')
  const queryClient = new QueryClient()
  const panel = (current: RulePreviewRequest, draftError?: string) =>
    <RulePreview capabilities={{ individualValues: current.typeId === vocabulary.typeId }} client={client} kind="validator" snapshot={1} xml="<record/>" request={current} draftError={draftError} />
  const view = render(panel(request), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  })
  return { previewRule, update: (next: RulePreviewRequest, error?: string) => view.rerender(panel(next, error)) }
}

it.each([
  ['es', 'ONE_OR_MORE', 'Coincidencias encontradas: 0. Se esperaba al menos 1.'],
  ['en', 'ONE_ONLY', 'Matches found: 0. Expected exactly 1.'],
  ['pt', 'ZERO_ONLY', 'Correspondências encontradas: 0. Esperavam-se 0.'],
  ['es', undefined, 'Coincidencias encontradas: 0. Se esperaba al menos 1.'],
] as const)('shows the number found and the submitted %s criterion %s', async (language, quantifier, expected) => {
  await i18n.changeLanguage(language)
  const { previewRule } = renderPreview({ ...draft, quantifier })
  previewRule.mockResolvedValue({ valid: quantifier === 'ZERO_ONLY', xpath: trace, occurrences: [] })
  fireEvent.click(screen.getByRole('button', { name: i18n.t('configurationEditor.preview.validate') }))
  expect(await screen.findByText(expected)).toBeVisible()
})

it('keeps the result with its submitted criterion and blocks an incomplete draft', async () => {
  await i18n.changeLanguage('es')
  const first = { ...draft, quantifier: 'ONE_ONLY' }
  const updated = { ...draft, quantifier: 'ZERO_ONLY' }
  const { previewRule, update } = renderPreview(first)
  previewRule.mockResolvedValueOnce({ valid: true, xpath: { ...trace, nodeCount: 1, sample: ['Title'] }, occurrences: [] })
  previewRule.mockResolvedValueOnce({ valid: false, xpath: { ...trace, nodeCount: 1, sample: ['Title'] }, occurrences: [] })
  const button = screen.getByRole('button', { name: 'Validar este XML' })
  fireEvent.click(button)
  expect(await screen.findByText('Coincidencias encontradas: 1. Se esperaba exactamente 1.')).toBeVisible()

  update(updated)
  expect(screen.queryByText(/Coincidencias encontradas/)).toBeNull()
  fireEvent.click(button)
  expect(await screen.findByText('Coincidencias encontradas: 1. Se esperaban 0.')).toBeVisible()
  expect(screen.getByText('Title')).toBeVisible()

  update(updated, 'Ingresá una condición.')
  expect(screen.getByText('Ingresá una condición.')).toBeVisible()
  expect(screen.queryByText(/Coincidencias encontradas|No cumple|^Title$/)).toBeNull()
  expect(button).toBeDisabled()
  fireEvent.click(button)
  expect(previewRule).toHaveBeenCalledTimes(2)
})

it('shows only the condition when the selected record is outside the rule scope', async () => {
  await i18n.changeLanguage('es')
  const { previewRule } = renderPreview({ ...draft, quantifier: 'ONE_ONLY' })
  previewRule.mockResolvedValue({ valid: true, applicable: false, xpath: { ...trace, condition: false }, occurrences: [] })
  fireEvent.click(screen.getByRole('button', { name: i18n.t('configurationEditor.preview.validate') }))
  expect(await screen.findByText('No aplica')).toBeVisible()
  expect(screen.getByText(/Falso/)).toBeVisible()
  expect(screen.queryByText(/Coincidencias encontradas/)).toBeNull()
})

const vocabulary = { ...draft, typeId: 'validator--controlled-value-validator-rule-xpath' }

it.each([
  ['ALL', true, 'Todos los valores encontrados deben ser válidos. El campo puede estar ausente.'],
  ['ONE_OR_MORE', false, 'Se requiere al menos un valor válido.'],
] as const)('explains an absent field for %s without inventing a failed value', async (quantifier, valid, criterion) => {
  await i18n.changeLanguage('es')
  const { previewRule } = renderPreview({ ...vocabulary, quantifier })
  previewRule.mockResolvedValue({ valid, occurrences: [
    { valid: false, receivedValue: 'no_occurrences_found', diagnostic: 'NO_OCCURRENCES' },
  ] })
  fireEvent.click(screen.getByRole('button', { name: 'Validar este XML' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(valid ? 'El registro cumple la regla' : 'El registro no cumple la regla')
  expect(screen.getByText('No se encontraron valores para evaluar.')).toBeVisible()
  expect(screen.getByText(criterion)).toBeVisible()
  expect(screen.queryByRole('listitem')).toBeNull()
  expect(screen.getByRole('button', { name: 'Ver XML evaluado' })).toHaveAttribute('aria-expanded', 'false')
})

it('shows the evaluated values with the verdict from a single validation', async () => {
  await i18n.changeLanguage('es')
  const { previewRule } = renderPreview({ ...vocabulary, quantifier: 'ONE_OR_MORE' })
  previewRule.mockResolvedValue({ valid: true, occurrences: [
    { valid: true, receivedValue: 'pt' }, { valid: false, receivedValue: 'spa' },
  ] })
  fireEvent.click(screen.getByRole('button', { name: 'Validar este XML' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('El registro cumple la regla')
  expect(screen.getByText('Valores encontrados: 2 · Válidos: 1')).toBeVisible()
  expect(screen.getByText('pt · Válido')).toBeVisible()
  expect(screen.getByText('spa · Inválido')).toBeVisible()
})
