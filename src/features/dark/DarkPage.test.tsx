import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import type { ApiClient } from '../../api/client'
import i18n from '../../i18n'
import { ConfigurationEditPage } from '../configurations/ConfigurationEditPage'
import { DarkL2Formats } from './DarkL2Formats'
import { DarkTemplates } from './DarkTemplates'
import { DarkPage } from './DarkPage'

vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ user: { roles: ['ADMIN'] } }) }))
afterEach(cleanup)

it('discards unsaved minter settings when cancelling and reopening the editor', async () => {
  await i18n.changeLanguage('es')
  const saved = { client: { baseUrl: 'https://minter.example', authorityId: 'original-authority' } }
  const updateDarkConfiguration = vi.fn()
  const client = {
    darkSummary: async () => ({ total: 0, states: [], naans: [] }),
    darkRecords: async () => ({ items: [], totalElements: 0 }),
    darkAuthentication: async () => ({ mode: 'legacy' }),
    darkMetadataOptions: async () => ({ templates: {}, crosswalks: { xoai: ['xoai_openaire'] } }),
    networkSummaries: async () => ({ items: [{ id: 33, acronym: 'COL', name: 'Colombia' }], totalPages: 1 }),
    darkConfiguration: async () => ({ configuration: saved }),
    transformers: async () => ({ items: [], totalPages: 0 }),
    updateDarkConfiguration,
  } as unknown as ApiClient
  const cache = new QueryClient()
  render(<QueryClientProvider client={cache}><MemoryRouter><DarkPage client={client} /></MemoryRouter></QueryClientProvider>)

  fireEvent.click(screen.getByRole('tab', { name: 'Configuración' }))
  const url = await screen.findByDisplayValue(saved.client.baseUrl)
  const authority = await screen.findByDisplayValue(saved.client.authorityId)
  fireEvent.click(screen.getByRole('button', { name: /Editar · Configuración del minter/ }))
  expect(screen.getByText(/Por defecto se envía el XML original/)).toBeInTheDocument()
  expect(screen.queryByLabelText('Esquema de metadatos')).not.toBeInTheDocument()
  fireEvent.change(url, { target: { value: 'https://changed.example' } })
  fireEvent.change(authority, { target: { value: 'changed' } })
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(url).toHaveValue(saved.client.baseUrl)
  expect(authority).toHaveValue(saved.client.authorityId)
  fireEvent.click(screen.getByRole('button', { name: /Editar · Configuración del minter/ }))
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
    darkMetadataOptions: async () => ({ templates: {
      xoai: { configuration: { name: 'Plantilla XOAI' } },
      enrichment: { configuration: { name: 'dARK Enrichment' } },
    }, crosswalks: { xoai: ['xoai_openaire'] } }),
    networkSummaries: async () => ({ items: [{ id: 33, acronym: 'COL', name: 'Colombia' }], totalPages: 1 }),
    darkConfiguration: async () => ({ configuration }),
    updateDarkConfiguration,
    transformers,
  } as unknown as ApiClient
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><DarkPage client={client} /></MemoryRouter></QueryClientProvider>)

  fireEvent.click(screen.getByRole('tab', { name: 'Configuración' }))
  fireEvent.click(await screen.findByText('Configuración avanzada'))
  const selector = await screen.findByRole('combobox', { name: 'Transformador L1' })
  expect(selector).toHaveTextContent('Plantilla predeterminada por formato')
  expect(screen.getByRole('combobox', { name: 'Transformador L1 · XOAI' })).toHaveTextContent('Predeterminada · dARK L1 XOAI')
  expect(screen.getByRole('combobox', { name: 'Transformador L1 · XOAI-OpenAIRE' })).toHaveTextContent('Predeterminada · dARK L1 XOAI-OpenAIRE')
  await screen.findByText('dARK Enrichment')
  expect(screen.getAllByRole('link', { name: /Abrir en Transformadores/ }).map(link => link.getAttribute('href')))
    .toEqual(['/transformers/new?template=xoai', '/transformers/new?template=enrichment'])
  const l2 = screen.getByText('Formato de salida de L2')
  expect(l2.compareDocumentPosition(screen.getByText('dARK Enrichment')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(screen.getByText(/transformador principal o secundario/)).toHaveTextContent('dc.identifier.dark')
  const choose = async (name: string) => {
    fireEvent.click(screen.getByRole('button', { name: /Editar · Configuración avanzada/ }))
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
  await screen.findByRole('button', { name: /Editar · Configuración avanzada/ })
  expect(selector).toHaveTextContent('dARK L1 · Base v1')
  expect(transformers).toHaveBeenCalledWith(1)
  await choose('Plantilla predeterminada por formato')
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(updateDarkConfiguration).toHaveBeenLastCalledWith({
    client: { baseUrl: 'https://minter.example' }, stage: { pageSize: 100, l1TransformerId: null },
  }))
})

it('opens an unsaved template, discards on cancel and creates all rules only on Save', async () => {
  await i18n.changeLanguage('es')
  const template = { format: 'lareferencia-harvester-configuration', version: 1, exportedAt: '', kind: 'transformer' as const,
    configuration: { name: 'dARK L1 XOAI', rules: [
      { name: 'Segundo', className: 'Select', runOrder: 20, configuration: { targetFieldName: 'dark.author' } },
      { name: 'Primero', className: 'Select', runOrder: 10, configuration: { targetFieldName: 'dark.title' } },
    ] } }
  const createTransformer = vi.fn(async () => ({ id: 76 }))
  const client = {
    darkMetadataOptions: async () => ({ templates: { xoai: template } }),
    ruleTypes: async () => [{ typeId: 'select', className: 'Select', name: 'Seleccionar' }],
    createTransformer,
  } as unknown as ApiClient
  const wrapper = (path: string) => render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/" element={<DarkTemplates templates={{ xoai: template }} />} />
      <Route path="/transformers/:id" element={<ConfigurationEditPage client={client} kind="transformer" />} />
      <Route path="/transformers" element={<p>Listado</p>} />
    </Routes>
  </MemoryRouter></QueryClientProvider>)
  const settings = wrapper('/')
  const link = screen.getByRole('link', { name: /Abrir en Transformadores/ })
  expect(link).toHaveAttribute('target', '_blank')
  const path = link.getAttribute('href')!
  settings.unmount()
  const draft = wrapper(path)
  fireEvent.change(await screen.findByDisplayValue('dARK L1 XOAI'), { target: { value: 'Descartar' } })
  fireEvent.click(screen.getByText('Cancelar'))
  expect(await screen.findByText('Listado')).toBeVisible()
  expect(createTransformer).not.toHaveBeenCalled()
  draft.unmount()
  wrapper(path)
  fireEvent.change(await screen.findByDisplayValue('dARK L1 XOAI'), { target: { value: 'Local' } })
  expect(createTransformer).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(createTransformer).toHaveBeenCalledTimes(1))
  expect(createTransformer).toHaveBeenCalledWith(expect.objectContaining({ name: 'Local', rules: [
    expect.objectContaining({ typeId: 'select', name: 'Primero', configuration: { targetFieldName: 'dark.title' } }),
    expect.objectContaining({ typeId: 'select', name: 'Segundo' }),
  ] }))
})

it('isolates L1 overrides from L2 conversion edits and keeps read-only formats explicit', async () => {
  await i18n.changeLanguage('es')
  let saved = { stage: { pageSize: 100 } }
  const updateDarkConfiguration = vi.fn(async (configuration: typeof saved) => {
    saved = configuration
    return { configuration }
  })
  const client = {
    darkSummary: async () => ({ total: 0, states: [], naans: [] }),
    darkRecords: async () => ({ items: [], totalElements: 0 }),
    darkAuthentication: async () => ({ mode: 'legacy' }),
    darkMetadataOptions: async () => ({ templates: {}, crosswalks: { xoai: ['xoai_openaire'] } }),
    networkSummaries: async () => ({ items: [{ id: 33, acronym: 'COL', name: 'Colombia' }], totalPages: 1 }),
    darkConfiguration: async () => ({ configuration: saved }),
    transformers: async () => ({ items: [{ id: 45, name: 'Perfil local' }], totalPages: 1 }),
    updateDarkConfiguration,
  } as unknown as ApiClient
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><DarkPage client={client} /></MemoryRouter></QueryClientProvider>)
  fireEvent.click(screen.getByRole('tab', { name: 'Configuración' }))
  fireEvent.click(await screen.findByRole('button', { name: /Editar · Preparación de L1/ }))
  fireEvent.change(screen.getByRole('combobox', { name: /Elegir red/ }), { target: { value: 'COL' } })
  fireEvent.click(await screen.findByRole('option', { name: /Colombia/ }))
  fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Transformador L1 · COL' }))
  fireEvent.click(await screen.findByRole('option', { name: 'Perfil local' }))
  const editL2 = () => screen.getByRole('button', { name: /Editar · Formato de salida de L2/ })
  expect(editL2()).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(editL2()).toBeEnabled())
  expect(updateDarkConfiguration).toHaveBeenCalledWith({
    stage: { pageSize: 100, l1TransformersByNetwork: { '33': 45 } },
  })
  const chooseConversion = async () => {
    fireEvent.click(editL2())
    expect(screen.getByText('Sin conversiones disponibles')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Formato de envío · XOAI-OpenAIRE' })).toBeNull()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Formato de envío · XOAI' }))
    fireEvent.click(await screen.findByRole('option', { name: 'Convertir a XOAI-OpenAIRE' }))
    expect(screen.getByText(/La conversión puede omitir/)).toBeInTheDocument()
  }
  await chooseConversion()
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(updateDarkConfiguration).toHaveBeenCalledTimes(1)
  expect(screen.getAllByText('Conservar original')).toHaveLength(2)
  await chooseConversion()
  fireEvent.click(screen.getByRole('button', { name: 'Guardar' }))
  await waitFor(() => expect(updateDarkConfiguration).toHaveBeenCalledWith({
    stage: { pageSize: 100, l1TransformersByNetwork: { '33': 45 }, l2FormatsBySchema: { xoai: 'xoai_openaire' } },
  }))
})

it('lets the operator restore the original when a saved conversion is no longer installed', async () => {
  await i18n.changeLanguage('es')
  const onChange = vi.fn()
  render(<DarkL2Formats editing crosswalks={{}} outputs={{ xoai: 'old_format' }} onChange={onChange} />)
  expect(screen.getByText('La conversión guardada ya no está disponible.')).toBeInTheDocument()
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Formato de envío · XOAI' }))
  fireEvent.click(await screen.findByRole('option', { name: 'Conservar original' }))
  expect(onChange).toHaveBeenCalledWith('xoai', null)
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
    darkMetadataOptions: async () => ({ templates: {}, crosswalks: { xoai: ['xoai_openaire'] } }),
    networkSummaries: async () => ({ items: [{ id: 33, acronym: 'COL', name: 'Colombia' }], totalPages: 1 }),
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
