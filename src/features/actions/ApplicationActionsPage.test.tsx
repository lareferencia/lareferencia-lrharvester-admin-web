import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { ApiClient } from '../../api/client'
import { ApiError } from '../../api/problem-detail'
import i18n from '../../i18n'
import { ApplicationActionsPage } from './ApplicationActionsPage'

vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ user: { roles: ['ADMIN'] } }) }))
afterEach(cleanup)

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
