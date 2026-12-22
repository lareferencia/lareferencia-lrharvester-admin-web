import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import type { ApiClient } from '../../api/client'
import { ApiError } from '../../api/problem-detail'
import i18n from '../../i18n'
import { commandErrorMessage } from './workflow-command'
import { NetworkListPage } from './NetworkListPage'

vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ user: { roles: ['ADMIN'] } }) }))
afterEach(cleanup)

function renderList(engineType: string, command: ReturnType<typeof vi.fn>) {
  const source = {
    id: 1, name: 'Repository', acronym: 'REPO', scheduleCronExpression: null,
    runtime: { runningCount: 0, queuedCount: 0, scheduledCount: 0, running: [], queued: [], scheduled: [] },
  }
  const client = {
    networkSummaries: async () => ({ items: [source], totalElements: 1, totalPages: 1 }),
    networkTags: async () => [], networkIndexers: async () => [],
    capabilities: async () => ({ engineType, actions: [{ name: 'EXAMPLE', description: 'Example action' }] }),
    command,
  } as unknown as ApiClient
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={cache}><MemoryRouter><NetworkListPage client={client} /></MemoryRouter></QueryClientProvider>)
}

it.each([
  ['legacy', 'es', 'Ejecutar flujo programado ahora', 'aunque la fuente no tenga un horario definido'],
  ['legacy', 'en', 'Run scheduled workflow now', 'even if the source has no schedule'],
  ['legacy', 'pt', 'Executar fluxo agendado agora', 'mesmo que a fonte não tenha um horário definido'],
  ['flowable', 'es', 'Ejecutar acciones habilitadas', 'Se enviarán al motor'],
])('describes the %s workflow in %s without changing the command', async (engineType, language, label, help) => {
  await i18n.changeLanguage(language)
  const command = vi.fn(async () => ({ command: 'RUN_ENABLED_ACTIONS', requestId: '123' }))
  renderList(engineType, command)

  fireEvent.click(await screen.findByRole('button', { name: label }))
  expect(await screen.findByRole('dialog')).toHaveTextContent(help)
  expect(command).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: i18n.t('ui.confirm') }))
  await waitFor(() => expect(command).toHaveBeenCalledWith(1, { type: 'RUN_ENABLED_ACTIONS' }))
})

it.each([
  ['es', 'Acciones y programación', 'Acciones de la aplicación'],
  ['en', 'Actions and scheduling', 'Application actions'],
  ['pt', 'Ações e agendamento', 'Ações da aplicação'],
])('explains a rejected action in %s using the submitted action and source', async (language, sourceSettings, globalSettings) => {
  await i18n.changeLanguage(language)
  const command = vi.fn().mockRejectedValue(new ApiError({ code: 'ACTION_DISABLED', detail: 'Action is disabled' }, 409))
  renderList('legacy', command)
  fireEvent.click(await screen.findByRole('button', { name: i18n.t('ui.runAction') }))
  fireEvent.click(await screen.findByText('Example action'))
  fireEvent.click(await screen.findByRole('button', { name: i18n.t('ui.confirm') }))
  const error = await screen.findByLabelText(new RegExp(sourceSettings))
  const message = error.getAttribute('aria-label')
  expect(message).toContain('Example action')
  expect(message).toContain('REPO')
  expect(message).toContain(globalSettings)
  expect(command).toHaveBeenCalledTimes(1)
})

it('preserves the server detail for other errors and workflow commands', () => {
  const request = { type: 'RUN_ACTION', actionName: 'EXAMPLE' } as const
  const unavailable = new ApiError({ code: 'ACTION_UNAVAILABLE', detail: 'Worker unavailable' }, 409)
  const disabled = new ApiError({ code: 'ACTION_DISABLED', detail: 'Process disabled' }, 409)
  expect(commandErrorMessage(unavailable, request, 'REPO', [])).toBe('Worker unavailable')
  expect(commandErrorMessage(disabled, 'RUN_ENABLED_ACTIONS', 'REPO', [])).toBe('Process disabled')
})
