import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import type { ApiClient } from '../../api/client'
import i18n from '../../i18n'
import { ConfigurationListPage } from './ConfigurationListPage'

vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ user: { roles: ['ADMIN'] } }) }))
afterEach(cleanup)

it('explains that dARK uses a transformer even when it has no associated networks', async () => {
  await i18n.changeLanguage('es')
  const transformerUsage = vi.fn(async () => ({ used: true, darkL1: true, networks: [] }))
  const client = {
    transformers: async () => ({ items: [{ id: 7, name: 'Perfil L1' }] }),
    transformerUsage,
  } as unknown as ApiClient
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>
    <ConfigurationListPage kind="transformer" client={client} />
  </MemoryRouter></QueryClientProvider>)

  fireEvent.click(await screen.findByRole('button', { name: 'Eliminar' }))
  const dialog = await screen.findByRole('dialog', { name: 'Eliminar Perfil L1' })
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Este transformador se utiliza en la configuración L1 de dARK.')
  expect(within(dialog).getByRole('button', { name: 'Eliminar' })).toBeDisabled()
  expect(transformerUsage).toHaveBeenCalledWith(7)
})

it('opens the page containing the 201st profile', async () => {
  const items = Array.from({ length: 201 }, (_, index) => ({ id: index + 1, name: 'Profile ' + (index + 1) }))
  const validators = vi.fn(async (page: number) => ({ items: items.slice(page * 200, (page + 1) * 200), totalPages: 2 }))
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>
    <ConfigurationListPage kind="validator" client={{ validators } as unknown as ApiClient} />
  </MemoryRouter></QueryClientProvider>)
  await screen.findByText('Profile 200')
  fireEvent.click(screen.getByText('2', { selector: 'button' }))
  expect(await screen.findByText('Profile 201')).toBeVisible()
  expect(validators).toHaveBeenCalledWith(1)
})
