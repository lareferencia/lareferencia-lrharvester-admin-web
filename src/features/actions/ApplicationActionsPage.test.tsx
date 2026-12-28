import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { ApiClient } from '../../api/client'
import { ApiError } from '../../api/problem-detail'
import i18n from '../../i18n'
import { ApplicationActionsPage } from './ApplicationActionsPage'

vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ user: { roles: ['ADMIN'] } }) }))
afterEach(cleanup)

it.each([
  ['es', 'Indexar en el portal de tesis', 'manuales y programadas', 'Revisá los flujos de trabajo'],
  ['en', 'Index thesis portal', 'manual and scheduled', 'Review the workflows'],
  ['pt', 'Indexar no portal de teses', 'manuais e agendadas', 'Revise os fluxos de trabalho'],
])('confirms global deactivation without requesting usage in %s', async (language, label, scope, guidance) => {
  await i18n.changeLanguage(language)
  const actionKey = 'THESIS_INDEXING_ACTION'
  const configuration = { INDEX_FULLTEXT: true }
  const client = {
    applicationActions: async () => [{
      actionKey, engineType: 'legacy', state: 'ENABLED', enabled: true, available: true, definition: {}, configuration,
    }],
    workerConfigurations: async () => [],
    applicationActionUsage: vi.fn(),
    updateApplicationAction: vi.fn().mockResolvedValue({}),
  } as unknown as ApiClient
  render(<QueryClientProvider client={new QueryClient()}><ApplicationActionsPage client={client} /></QueryClientProvider>)
  const toggle = await screen.findByRole('switch')
  fireEvent.click(toggle)
  const dialog = await screen.findByRole('dialog')
  expect(dialog).toHaveAccessibleName(new RegExp(label))
  expect(dialog).toHaveTextContent(scope)
  expect(dialog).toHaveTextContent(guidance)
  fireEvent.click(within(dialog).getByRole('button', { name: i18n.t('ui.cancel') }))
  expect(client.updateApplicationAction).not.toHaveBeenCalled()
  expect(toggle).toBeChecked()

  fireEvent.click(toggle)
  const confirmation = within(await screen.findByRole('dialog'))
  fireEvent.click(confirmation.getByRole('button', { name: i18n.t('ui.disable') }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(client.updateApplicationAction).toHaveBeenCalledExactlyOnceWith(actionKey, false, configuration)
  expect(client.applicationActionUsage).not.toHaveBeenCalled()
})

it.each([true, false])('distinguishes an absent Thesis filter from an explicit empty one (missing=%s)', async missing => {
  await i18n.changeLanguage('es')
  const suggested = "dc.type.driver=='masterThesis'"
  const updateWorkerConfiguration = vi.fn().mockResolvedValue({})
  const client = {
    applicationActions: async () => [],
    workerConfigurations: async () => [{
      workerKey: 'thesisIndexer', engineType: 'legacy', available: true, definition: { profile: { type: 'SOLR_INDEX', origin: 'SYSTEM' } },
      configuration: missing ? {} : { filterExpression: '' },
      schema: { type: 'object', properties: { filterExpression: { type: 'string', default: suggested } } },
    }],
    updateWorkerConfiguration,
  } as unknown as ApiClient
  render(<QueryClientProvider client={new QueryClient()}><ApplicationActionsPage client={client} /></QueryClientProvider>)
  const edit = await screen.findByRole('button', { name: i18n.t('common.parameters') })
  expect(Boolean(screen.queryByText(/Falta el filtro guardado/))).toBe(missing)
  fireEvent.click(edit)
  const dialog = within(await screen.findByRole('dialog'))
  expect(Boolean(dialog.queryByText(/Revisá la expresión sugerida/))).toBe(missing)
  const filterExpression = missing ? suggested : ''
  expect(dialog.getByRole('textbox')).toHaveValue(filterExpression)
  expect(updateWorkerConfiguration).not.toHaveBeenCalled()
  fireEvent.click(dialog.getByRole('button', { name: i18n.t('common.save') }))
  await waitFor(() => expect(updateWorkerConfiguration).toHaveBeenCalledWith('thesisIndexer', { filterExpression }))
})

it('edits the thesis profile separately from the shared worker and keeps rejected drafts visible', async () => {
  await i18n.changeLanguage('es')
  const filterExpression = "dc.type.driver=='masterThesis'"
  const invalid = new ApiError({ code: 'FIELD_EXPRESSION_OPERAND', field: 'expression',
    parameters: { position: 5, fragment: 'foo' } }, 422)
  const updateWorkerConfiguration = vi.fn().mockRejectedValueOnce(invalid).mockResolvedValue({})
  const client = {
    applicationActions: async () => [],
    workerConfigurations: async () => [{
      workerKey: 'thesisIndexer', available: true, definition: { beanName: 'frontendIndexerWorker' },
      configuration: { filterExpression, solrUrl: 'http://solr/solr/thesis' },
      schema: { type: 'object', properties: {
        filterExpression: { type: 'string', default: filterExpression }, solrUrl: { type: 'string' },
      } },
    }],
    updateWorkerConfiguration,
  } as unknown as ApiClient
  render(<QueryClientProvider client={new QueryClient()}><ApplicationActionsPage client={client} /></QueryClientProvider>)
  const row = (await screen.findByText('Indexación de tesis')).closest('tr')!
  fireEvent.click(within(row).getByRole('button'))
  const dialog = within(await screen.findByRole('dialog'))
  const input = dialog.getByDisplayValue(filterExpression)
  expect(input.tagName).toBe('TEXTAREA')
  fireEvent.change(input, { target: { value: 'NOT foo' } })
  const save = dialog.getByRole('button', { name: i18n.t('common.save') })
  fireEvent.click(save)
  expect(await dialog.findByText(/Revisá «foo» .*posición 5/)).toBeInTheDocument()
  expect(input).toHaveValue('NOT foo')
  fireEvent.change(input, { target: { value: '' } })
  fireEvent.click(save)
  await waitFor(() => expect(updateWorkerConfiguration).toHaveBeenLastCalledWith('thesisIndexer', {
    filterExpression: '', solrUrl: 'http://solr/solr/thesis',
  }))
})

it.each(['create', 'duplicate'] as const)('starts an independent profile using %s', async mode => {
  await i18n.changeLanguage('es')
  const configuration = { solrUrl: 'http://solr/solr/biblio', serialLaneId: 7 }
  const saveIndexingProfile = vi.fn().mockRejectedValueOnce(new ApiError({ code: 'INDEX_PROFILE_CONFLICT' }, 409)).mockResolvedValue({})
  const client = {
    applicationActions: async () => [],
    workerConfigurations: async () => [{
      workerKey: 'frontendIndexer', engineType: 'legacy', available: true, configuration,
      definition: { profile: { type: 'SOLR_INDEX', origin: 'SYSTEM' },
        copyProperties: { filterExpression: { type: 'string', default: '' } } },
      schema: { type: 'object', properties: {
        solrUrl: { type: 'string', default: configuration.solrUrl },
        serialLaneId: { type: 'integer', default: 1 },
      } },
    }],
    saveIndexingProfile,
  } as unknown as ApiClient
  render(<QueryClientProvider client={new QueryClient()}><ApplicationActionsPage client={client} /></QueryClientProvider>)
  fireEvent.click(await screen.findByRole('button', { name: i18n.t('common.parameters') }))
  expect(screen.queryByRole('textbox', { name: /Filtro de metadatos/ })).not.toBeInTheDocument()
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: i18n.t('common.close') }))
  fireEvent.click(await screen.findByRole('button', { name: i18n.t(`indexProfiles.${mode}`) }))
  const dialog = within(await screen.findByRole('dialog'))
  const save = dialog.getByRole('button', { name: i18n.t('common.save') })
  expect(save).toBeDisabled()
  expect(dialog.getByRole('textbox', { name: /URL de Solr/ })).toHaveValue('')
  const filter = dialog.getByRole('textbox', { name: /Filtro de metadatos/ })
  expect(filter).toHaveValue('')
  const filterExpression = "dc.type.driver=='article'"
  fireEvent.change(filter, { target: { value: filterExpression } })
  fireEvent.change(dialog.getByRole('textbox', { name: /Nombre del perfil/ }), { target: { value: 'Artículos' } })
  fireEvent.change(dialog.getByRole('textbox', { name: /Identificador/ }), { target: { value: 'articles' } })
  expect(dialog.getByText('ARTICLES_INDEXING_ACTION')).toBeInTheDocument()
  expect(dialog.getByText('ARTICLES_DELETE_ACTION')).toBeInTheDocument()
  const solrUrl = 'http://solr/solr/articles'
  fireEvent.change(dialog.getByRole('textbox', { name: /URL de Solr/ }), { target: { value: solrUrl } })
  fireEvent.click(save)
  expect(await dialog.findByText(/ya está en uso/)).toBeInTheDocument()
  expect(dialog.getByDisplayValue(solrUrl)).toBeInTheDocument()
  fireEvent.click(save)
  expect(await screen.findByText(/Se creó «Artículos»/)).toBeInTheDocument()
  expect(saveIndexingProfile).toHaveBeenLastCalledWith({
    identifier: 'articles', name: 'Artículos', configuration: {
      solrUrl, filterExpression, serialLaneId: mode === 'duplicate' ? 7 : 1,
    },
  }, undefined)
  expect(configuration.solrUrl).toBe('http://solr/solr/biblio')
})

it('renames the custom profile with a fixed identifier and translates the action pair', async () => {
  await i18n.changeLanguage('pt')
  const configuration = { solrUrl: 'http://solr/solr/articles' }
  const saveIndexingProfile = vi.fn().mockResolvedValue({})
  const client = {
    applicationActions: async () => ['INDEX', 'UNINDEX'].map(operation => ({
      actionKey: operation, engineType: 'legacy', state: 'DISABLED', enabled: false, available: true,
      definition: { profileAction: { operation, name: 'Artigos' } },
    })),
    workerConfigurations: async () => [{
      workerKey: 'articlesIndexer', engineType: 'legacy', available: true, configuration,
      definition: { profile: { type: 'SOLR_INDEX', origin: 'ADMIN', identifier: 'articles', name: 'Artigos' } },
      schema: { type: 'object', properties: { solrUrl: { type: 'string' } } },
    }],
    saveIndexingProfile,
  } as unknown as ApiClient
  render(<QueryClientProvider client={new QueryClient()}><ApplicationActionsPage client={client} /></QueryClientProvider>)
  expect(await screen.findByText('Indexar · Artigos')).toBeInTheDocument()
  expect(screen.getByText('Remover do índice · Artigos')).toBeInTheDocument()
  fireEvent.click(await screen.findByRole('button', { name: i18n.t('common.parameters') }))
  const dialog = within(await screen.findByRole('dialog'))
  expect(dialog.getByDisplayValue('articles')).toBeDisabled()
  fireEvent.change(dialog.getByDisplayValue('Artigos'), { target: { value: 'Revistas' } })
  fireEvent.click(dialog.getByRole('button', { name: i18n.t('common.save') }))
  await waitFor(() => expect(saveIndexingProfile).toHaveBeenCalledWith(
    { identifier: 'articles', name: 'Revistas', configuration }, 'articlesIndexer'))
})

it('requires confirmation to delete only an unavailable worker and refreshes the list', async () => {
  await i18n.changeLanguage('es')
  const active = { workerKey: 'harvestingWorker', available: true, definition: {} }
  const obsolete = { workerKey: 'frontendDeleteWorker', available: false, definition: {} }
  const profile = { workerKey: 'articlesIndexer', engineType: 'legacy', available: false,
    definition: { profile: { type: 'SOLR_INDEX', origin: 'ADMIN', name: 'Articles' } },
    configuration: {}, schema: { properties: {} } }
  const workerConfigurations = vi.fn().mockResolvedValueOnce([active, obsolete, profile])
    .mockResolvedValue([active, profile])
  const deleteWorkerConfiguration = vi.fn().mockResolvedValue(undefined)
  const client = { applicationActions: async () => [], workerConfigurations, deleteWorkerConfiguration } as unknown as ApiClient
  render(<QueryClientProvider client={new QueryClient()}><ApplicationActionsPage client={client} /></QueryClientProvider>)
  const remove = await screen.findByRole('button', { name: 'Eliminar configuración de frontendDeleteWorker' })
  expect(screen.getAllByRole('button', { name: /Eliminar configuración de/ })).toHaveLength(1)
  fireEvent.click(remove)
  const dialog = within(await screen.findByRole('dialog'))
  expect(dialog.getByText(/parámetros guardados de frontendDeleteWorker/)).toBeInTheDocument()
  fireEvent.click(dialog.getByRole('button', { name: i18n.t('common.cancel') }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(deleteWorkerConfiguration).not.toHaveBeenCalled()
  fireEvent.click(remove)
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Eliminar configuración' }))
  await waitFor(() => expect(remove).not.toBeInTheDocument())
  expect(deleteWorkerConfiguration).toHaveBeenCalledExactlyOnceWith('frontendDeleteWorker')
  expect(workerConfigurations).toHaveBeenCalledTimes(2)
})
