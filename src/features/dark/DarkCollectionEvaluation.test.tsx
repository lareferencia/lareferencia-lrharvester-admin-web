import { fireEvent, render, screen, waitFor, within, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import type { ApiClient } from '../../api/client'
import type { DarkEvaluation } from '../../api/types'
import i18n from '../../i18n'
import { DarkPage } from './DarkPage'

vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ user: { roles: ['ADMIN'] } }) }))
afterEach(cleanup)

const source = { sourceSchema: 'xoai_openaire', network: 'COL', networkId: 3, snapshotId: 17, total: 10 }
const result: DarkEvaluation = {
  id: 'local', state: 'COMPLETED', transformerId: 23, source, error: null,
  report: { processed: 10, ready: 8, targetSources: { TRANSFORMER: 6, DOI: 2 }, coverage: { title: 8, language: 7, publisher: 6, alternate_identifiers: 2, authors: 4, year: 2, rights: 1, resource_type: 0 }, failures: [
    { reason: 'MISSING_TITLE', count: 2, examples: [{ oaiId: 'oai:test:1', detail: 'Missing dc.title' }] },
  ] },
}

it('tests a different profile, polls for results, and keeps collection evaluation separate from settings and tracking', async () => {
  await i18n.changeLanguage('es')
  const start = vi.fn(async () => ({ ...result, state: 'RUNNING' }))
  const status = vi.fn().mockResolvedValueOnce({ ...result, state: 'RUNNING' }).mockResolvedValue(result)
  const client = {
    networkSummaries: async () => ({ items: [{ id: 3, acronym: 'COL', name: 'Colección' }], totalPages: 1 }),
    darkConfiguration: async () => ({ configuration: { stage: { l1TransformerId: 19, l1TransformersBySchema: { xoai_openaire: 24 } } } }),
    transformers: async () => ({ items: [{ id: 19, name: 'Guardado' }, { id: 24, name: 'OpenAIRE' }, { id: 23, name: 'De prueba' }], totalPages: 1 }),
    darkEvaluationSource: vi.fn(async () => source), startDarkEvaluation: start, darkEvaluation: status,
    updateDarkConfiguration: vi.fn(), darkStage: vi.fn(), darkRecords: vi.fn(),
  }
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={cache}><MemoryRouter initialEntries={['/dark?tab=evaluation']}>
    <DarkPage client={client as unknown as ApiClient} />
  </MemoryRouter></QueryClientProvider>)
  const select = await screen.findByRole('combobox', { name: 'Transformador L1' })
  await waitFor(() => expect(select).toHaveTextContent('Guardado'))
  const network = screen.getByRole('combobox', { name: 'Red' })
  fireEvent.change(network, { target: { value: 'COL' } })
  fireEvent.click(await screen.findByRole('option', { name: 'COL · Colección' }))
  expect(await screen.findByText('Cosecha #17 · 10 registros activos')).toBeVisible()
  await waitFor(() => expect(select).toHaveTextContent('OpenAIRE'))
  fireEvent.mouseDown(select)
  fireEvent.click(await screen.findByRole('option', { name: 'De prueba' }))
  fireEvent.click(screen.getByRole('button', { name: 'Evaluar colección' }))
  await waitFor(() => expect(start).toHaveBeenCalledWith(3, 17, 23))
  await screen.findByText(/Evaluación completa/, {}, { timeout: 4000 })
  expect(screen.getByText('Falta el título')).toBeVisible()
  fireEvent.click(screen.getByText('Ver ejemplo (1)'))
  expect(screen.getByText('oai:test:1')).toBeVisible()
  const targets = screen.getByRole('table', { name: 'Selección de URL de destino' })
  expect(within(targets).getByRole('row', { name: /dark.target/ })).toHaveTextContent(/6.*75\s*%/)
  const coverage = screen.getByRole('table', { name: 'Cobertura del L1' })
  expect(within(coverage).getAllByRole('row')).toHaveLength(9)
  expect(within(coverage).getByRole('row', { name: /Título/ })).toHaveTextContent(/8.*100\s*%/)
  expect(within(coverage).getByRole('row', { name: /Identificadores alternativos/ })).toHaveTextContent(/2.*25\s*%/)
  expect(within(coverage).getByRole('row', { name: /Autores/ })).toHaveTextContent(/4.*50\s*%/)
  expect(screen.getByText('Porcentaje de registros aptos para envío que contienen cada campo (8 en total).')).toBeVisible()
  expect(client.darkRecords).not.toHaveBeenCalled()
  expect(client.updateDarkConfiguration).not.toHaveBeenCalled()
  expect(client.darkStage).not.toHaveBeenCalled()
})
