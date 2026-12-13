import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ApiClient } from '../../api/client'
import { ApiError } from '../../api/problem-detail'
import type { RulePreviewRequest } from '../../api/types'
import i18n from '../../i18n'
import './configuration-editor-i18n'
import { RulePreview } from './RulePreview'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const xpathType = 'validator--xpath-validator-rule'

const draft: RulePreviewRequest = {
  typeId: xpathType, identifier: 'oai:test:1', version: 'ORIGINAL', hash: 'stored',
  configuration: { applyWhen: 'boolean(//m:title)', namespaces: { m: 'urn:catalog' } },
}

function renderPanel(client: ApiClient, request = draft, error?: string) {
  const queryClient = new QueryClient()
  const panel = (current: RulePreviewRequest, snapshot = 1, kind: 'validator' | 'transformer' = 'validator', draftError?: string) =>
    <RulePreview capabilities={{ xpathAssertion: kind === 'validator' && current.typeId === xpathType }} client={client} request={current} xml="<record/>" snapshot={snapshot} kind={kind} draftError={draftError} />
  const view = render(panel(request, 1, 'validator', error), {
    wrapper: ({ children }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>,
  })
  return (next: RulePreviewRequest, snapshot = 1, kind: 'validator' | 'transformer' = 'validator') =>
    view.rerender(panel(next, snapshot, kind))
}

it.each([
  ['es', 'Probar solo la condición', 'Aplica a este registro', 'No aplica a este registro'],
  ['en', 'Test only the condition', 'Applies to this record', 'Does not apply to this record'],
  ['pt', 'Testar apenas a condição', 'Aplica-se a este registro', 'Não se aplica a este registro'],
])('tests applicability on its own and keeps its result when the main expression changes in %s', async (language, action, applies, skips) => {
  await i18n.changeLanguage(language)
  const client = new ApiClient('/api/v5')
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ token: 'csrf-token' }))
    .mockResolvedValueOnce(Response.json({ applies: true }))
    .mockResolvedValueOnce(Response.json({ applies: false }))
  vi.stubGlobal('fetch', fetch)
  const update = renderPanel(client, draft, i18n.t('configurationEditor.xpath.form.expressionRequired'))
  expect(screen.getByRole('button', { name: i18n.t('configurationEditor.preview.validate') })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: action }))
  expect(await screen.findByText(applies)).toBeVisible()
  expect(fetch).toHaveBeenCalledTimes(2)
  const [url, options] = fetch.mock.calls[1]
  expect(url).toBe('/api/v5/rule-samples/snapshots/1/preview-condition')
  expect(options.method).toBe('POST')
  expect(JSON.parse(options.body)).toEqual({
    identifier: draft.identifier, hash: draft.hash, version: draft.version,
    applyWhen: draft.configuration.applyWhen, namespaces: draft.configuration.namespaces,
  })
  update({ ...draft, configuration: { ...draft.configuration, expression: 'broken(' } })
  expect(screen.getByText(applies)).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: action }))
  expect(await screen.findByText(skips)).toBeVisible()
  expect(screen.queryByText(i18n.t('configurationEditor.preview.fails'))).toBeNull()
})

it('discards pending and completed results when the condition, namespace or XML selection changes', async () => {
  await i18n.changeLanguage('es')
  const client = new ApiClient('')
  let finish!: (value: { applies: boolean }) => void
  const pending = new Promise<{ applies: boolean }>(resolve => { finish = resolve })
  const test = vi.spyOn(client, 'previewCondition').mockResolvedValue({ applies: true }).mockReturnValueOnce(pending)
  const update = renderPanel(client)
  const run = () => fireEvent.click(screen.getByRole('button', { name: 'Probar solo la condición' }))
  run()
  await waitFor(() => expect(test).toHaveBeenCalledTimes(1))
  const changed = { ...draft, configuration: { ...draft.configuration, applyWhen: 'false()' } }
  update(changed)
  await act(async () => { finish({ applies: false }); await pending })
  expect(screen.queryByText('No aplica a este registro')).toBeNull()

  const namespaces = { ...changed, configuration: { ...changed.configuration, namespaces: { m: 'urn:other' } } }
  const record = { ...namespaces, identifier: 'oai:test:2' }
  const published = { ...record, version: 'PUBLISHED' as const }
  const newHash = { ...published, hash: 'new' }
  const selections: Array<[RulePreviewRequest, number]> = [[namespaces, 1], [record, 1], [published, 1], [newHash, 1], [newHash, 2]]
  for (const [next, snapshot] of selections) {
    run()
    expect(await screen.findByText('Aplica a este registro')).toBeVisible()
    update(next, snapshot)
    expect(screen.queryByText('Aplica a este registro')).toBeNull()
  }
})

it('only enables conditional XPath drafts and translates errors without producing a rule verdict', async () => {
  await i18n.changeLanguage('es')
  const client = new ApiClient('')
  const test = vi.spyOn(client, 'previewCondition')
    .mockRejectedValueOnce(new ApiError({ code: 'XPATH_CONDITION_REQUIRED', field: 'applyWhen' }, 422))
    .mockRejectedValueOnce(new ApiError({ code: 'XPATH_INVALID_NAMESPACE', field: 'namespaces' }, 422))
  const update = renderPanel(client, { ...draft, configuration: {} })
  const button = () => screen.queryByRole('button', { name: 'Probar solo la condición' })
  expect(button()).toBeNull()
  update({ ...draft, configuration: { applyWhen: ' ' } })
  expect(button()).toBeNull()
  update({ ...draft, typeId: 'other' })
  expect(button()).toBeNull()
  update(draft, 1, 'transformer')
  expect(button()).toBeNull()
  update({ ...draft, configuration: { applyWhen: undefined } })
  expect(button()).toBeDisabled()
  fireEvent.click(button()!)
  expect(test).not.toHaveBeenCalled()
  update(draft)
  fireEvent.click(button()!)
  expect(await screen.findByText(i18n.t('configurationEditor.xpath.form.conditionRequired'))).toBeVisible()
  fireEvent.click(button()!)
  expect(await screen.findByText('Revisá el prefijo y su URI en «Prefijos XPath personalizados (opcional)».')).toBeVisible()
  expect(screen.queryByText('No aplica a este registro')).toBeNull()
  expect(screen.queryByText('No cumple')).toBeNull()
})
