import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ApiClient } from '../../api/client'
import type { RulePreviewRequest } from '../../api/types'
import i18n from '../../i18n'
import './configuration-editor-i18n'
import { xpathType } from './editor-rules'
import { RulePreview } from './RulePreview'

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
    <RulePreview client={client} kind="validator" snapshot={1} xml="<record/>" request={current} draftError={draftError} />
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
  fireEvent.click(screen.getByRole('button'))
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
  fireEvent.click(screen.getByRole('button'))
  expect(await screen.findByText('No aplica')).toBeVisible()
  expect(screen.getByText(/Falso/)).toBeVisible()
  expect(screen.queryByText(/Coincidencias encontradas/)).toBeNull()
})
