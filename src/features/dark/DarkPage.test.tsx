import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import type { ApiClient } from '../../api/client'
import i18n from '../../i18n'
import { DarkPage } from './DarkPage'

vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ user: { roles: ['ADMIN'] } }) }))
afterEach(cleanup)

it('discards unsaved minter settings when cancelling and reopening the editor', async () => {
  await i18n.changeLanguage('es')
  const saved = { client: { baseUrl: 'https://minter.example', authorityId: 'original' } }
  const updateDarkConfiguration = vi.fn()
  const client = {
    darkSummary: async () => ({ total: 0, states: [], naans: [] }),
    darkRecords: async () => ({ items: [], totalElements: 0 }),
    darkAuthentication: async () => ({ mode: 'legacy' }),
    darkConfiguration: async () => ({ configuration: saved }),
    updateDarkConfiguration,
  } as unknown as ApiClient
  const cache = new QueryClient()
  render(<QueryClientProvider client={cache}><DarkPage client={client} /></QueryClientProvider>)

  const url = await screen.findByDisplayValue(saved.client.baseUrl)
  const authority = await screen.findByDisplayValue(saved.client.authorityId)
  fireEvent.click(screen.getByRole('button', { name: 'Editar' }))
  fireEvent.change(url, { target: { value: 'https://changed.example' } })
  fireEvent.change(authority, { target: { value: 'changed' } })
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(url).toHaveValue(saved.client.baseUrl)
  expect(authority).toHaveValue(saved.client.authorityId)
  fireEvent.click(screen.getByRole('button', { name: 'Editar' }))
  expect(url).toHaveValue(saved.client.baseUrl)
  expect(authority).toHaveValue(saved.client.authorityId)
  expect(updateDarkConfiguration).not.toHaveBeenCalled()
})
