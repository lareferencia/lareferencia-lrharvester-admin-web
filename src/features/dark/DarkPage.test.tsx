import { MemoryRouter } from 'react-router-dom'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
    transformers: async () => ({ items: [], totalPages: 0 }),
    updateDarkConfiguration,
  } as unknown as ApiClient
  const cache = new QueryClient()
  render(<QueryClientProvider client={cache}><MemoryRouter><DarkPage client={client} /></MemoryRouter></QueryClientProvider>)

  fireEvent.click(screen.getByRole('tab', { name: 'Configuración' }))
  const url = await screen.findByDisplayValue(saved.client.baseUrl)
  const authority = await screen.findByDisplayValue(saved.client.authorityId)
  fireEvent.click(screen.getByRole('button', { name: 'Editar' }))
  expect(screen.getByText('L2 conserva el XML original y el esquema de cada red.')).toBeInTheDocument()
  expect(screen.queryByLabelText('Esquema de metadatos')).not.toBeInTheDocument()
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

it('saves and clears an L1 transformer from a later page only when the draft is saved', async () => {
  await i18n.changeLanguage('es')
  const stage: { pageSize: number; l1TransformerId?: number | null } = { pageSize: 100 }
  let configuration = { client: { baseUrl: 'https://minter.example' }, stage }
  const updateDarkConfiguration = vi.fn(async (draft: typeof configuration) => {
    configuration = draft
    return { configuration }
  })
  const transformers = vi.fn(async (page: number) => ({
    items: page === 0 ? [{ id: 12, name: 'Otro perfil' }] : [{ id: 301, name: 'dARK L1 · Base v1' }],
    totalPages: 2,
  }))
  const client = {
    darkSummary: async () => ({ total: 0, states: [], naans: [] }),
    darkRecords: async () => ({ items: [], totalElements: 0 }),
    darkAuthentication: async () => ({ mode: 'legacy' }),
    darkConfiguration: async () => ({ configuration }),
    updateDarkConfiguration,
    transformers,
  } as unknown as ApiClient
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><DarkPage client={client} /></MemoryRouter></QueryClientProvider>)

  fireEvent.click(screen.getByRole('tab', { name: 'Configuración' }))
  const selector = await screen.findByRole('combobox', { name: 'Transformador L1' })
  expect(selector).toHaveTextContent('Plantilla predeterminada por formato')
  expect(screen.getByRole('combobox', { name: 'Transformador L1 · XOAI' })).toHaveTextContent('Predeterminada · dARK L1 XOAI')
  expect(screen.getByRole('combobox', { name: 'Transformador L1 · XOAI-OpenAIRE' })).toHaveTextContent('Predeterminada · dARK L1 XOAI-OpenAIRE')
  const choose = async (name: string) => {
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }))
    await waitFor(() => expect(selector).not.toHaveAttribute('aria-disabled', 'true'))
    fireEvent.mouseDown(selector)
    fireEvent.click(await screen.findByRole('option', { name }))
  }

  await choose('dARK L1 · Base v1')
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(selector).toHaveTextContent('Plantilla predeterminada por formato')
  expect(updateDarkConfiguration).not.toHaveBeenCalled()
  await choose('dARK L1 · Base v1')
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(updateDarkConfiguration).toHaveBeenCalledWith({
    client: { baseUrl: 'https://minter.example' }, stage: { pageSize: 100, l1TransformerId: 301 },
  }))
  await screen.findByRole('button', { name: 'Editar' })
  expect(selector).toHaveTextContent('dARK L1 · Base v1')
  expect(transformers).toHaveBeenCalledWith(1)
  await choose('Plantilla predeterminada por formato')
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(updateDarkConfiguration).toHaveBeenLastCalledWith({
    client: { baseUrl: 'https://minter.example' }, stage: { pageSize: 100, l1TransformerId: null },
  }))
})

it('shows title-only L1 and preserves the original L2 XML as plain text', async () => {
  await i18n.changeLanguage('es')
  const oaiId = 'oai:example:title'
  const originalMetadata = '<metadata>\n  <field name="value">A &amp; B</field>\n</metadata>'
  const darkPreview = vi.fn(async () => ({
    items: [{ oaiId, eligible: true, originalMetadata, minimalMetadata: { title: 'Solo título' },
      targetUrl: 'https://example.org/item', l1Bytes: 24, l2Bytes: 212 }],
  }))
  const client = {
    darkSummary: async () => ({ total: 1, states: [], naans: [] }),
    darkRecords: async () => ({ items: [{ oaiId, arkNaan: '12345', state: 'RESERVED' }], totalElements: 1 }),
    darkAuthentication: async () => ({ mode: 'legacy' }),
    darkConfiguration: async () => ({ configuration: {} }),
    darkPreview,
  } as unknown as ApiClient
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><DarkPage client={client} /></MemoryRouter></QueryClientProvider>)
  fireEvent.click(await screen.findByRole('checkbox'))
  fireEvent.click(screen.getByRole('button', { name: 'Previsualizar' }))
  const dialog = await screen.findByRole('dialog', { name: 'Previsualización dARK' })
  fireEvent.click(within(dialog).getByText('Metadatos L1'))
  expect(within(dialog).getByText('{ "title": "Solo título" }')).toBeVisible()
  fireEvent.click(within(dialog).getByText('XML original de L2'))
  const xml = within(dialog).getByText(originalMetadata, { normalizer: text => text })
  expect(xml).toBeVisible()
  expect(xml.childElementCount).toBe(0)
  expect(darkPreview).toHaveBeenCalledWith('12345', [oaiId])
})
