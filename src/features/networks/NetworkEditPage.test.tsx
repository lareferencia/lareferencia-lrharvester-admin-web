import i18n from '../../i18n'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApiClient } from '../../api/client'
import type { AttributeProfile, Network, NetworkActionConfiguration, NetworkRequest } from '../../api/types'
import { NetworkEditPage } from './NetworkEditPage'

vi.mock('react-i18next', async importOriginal => ({ ...await importOriginal<typeof import('react-i18next')>(), useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'es' } }) }))

beforeEach(async () => { await i18n.changeLanguage('es') })
afterEach(cleanup)

async function openEditor(sets: string[] = [], formats: Partial<Pick<Network, 'metadataPrefix' | 'metadataStoreSchema' | 'acronym' | 'attributes' | 'resourceLinkXpaths' | 'transformerId'>> = {}, profiles: AttributeProfile[] = [], actions: NetworkActionConfiguration[] = [],
  catalog: { actionKey: string; definition: { manualOnly: boolean } }[] = []) {
  let saved: Network = {
    id: 1, acronym: 'PA', name: 'Panamá', institutionName: 'SENACYT', institutionAcronym: null,
    published: false, originUrl: 'https://oai.lareferencia.info/request', metadataPrefix: 'oai_dc',
    metadataStoreSchema: 'xoai', sets, attributes: {}, properties: {}, scheduleCronExpression: null,
    prevalidatorId: null, validatorId: null, transformerId: null, secondaryTransformerId: null,
    ...formats,
  }
  const updateNetwork = vi.fn(async (_id: number, request: NetworkRequest) => {
    saved = { id: 1, ...request }
    return saved
  })
  const client = {
    network: vi.fn(async () => saved), updateNetwork, networkTags: vi.fn(async () => ['piloto']),
    validators: vi.fn(async () => ({ items: [] })), transformers: vi.fn(async (page: number) => ({
      items: formats.transformerId === 201 ? Array.from({ length: page === 0 ? 200 : 1 }, (_, index) => {
        const id = page * 200 + index + 1
        return { id, name: 'Transformer ' + id }
      }) : [], totalPages: formats.transformerId === 201 ? 2 : 1,
    })),
    attributeProfiles: vi.fn(async () => profiles),
    resourceLinkDefaults: vi.fn(async () => [{ format: 'xoai', xpath: '//default', origin: 'platform' }, { format: 'xoai_openaire', xpath: '//openaire', origin: 'platform' }]),
    sampleHarvests: vi.fn(async () => []),
    capabilities: vi.fn(async () => ({ metadataFormats: ['oai_dc', 'datacite'], metadataStoreSchemas: ['xoai', 'oai_dc', 'xoai_openaire'] })),
    applicationActions: vi.fn(async () => catalog), networkRuntime: vi.fn(async () => []), networkActions: vi.fn(async () => actions), updateNetworkAction: vi.fn(async () => actions[0]),
  } as unknown as ApiClient
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={cache}><MemoryRouter initialEntries={['/networks/1/edit']}><Routes><Route path="/networks/:id/edit" element={<NetworkEditPage client={client} />} /></Routes></MemoryRouter></QueryClientProvider>)
  await screen.findByDisplayValue('Panamá')
  return { updateNetwork, updateNetworkAction: client.updateNetworkAction }
}

function typeSet(value: string) {
  const input = screen.getByRole('combobox', { name: 'networks.sets' })
  act(() => input.focus())
  fireEvent.change(input, { target: { value } })
  return input
}

function clickButton(name: string) {
  const button = screen.getByRole('button', { name })
  act(() => button.focus())
  fireEvent.click(button)
}

describe('NetworkEditPage set persistence', () => {
  it('sends the typed set when saving without pressing Enter and keeps it after refetch', async () => {
    const { updateNetwork } = await openEditor()
    typeSet('PA')
    clickButton('networks.saveChanges')
    await waitFor(() => expect(updateNetwork).toHaveBeenCalledWith(1, expect.objectContaining({ sets: ['PA'] })))
    await screen.findByText('Los cambios de la fuente se guardaron correctamente.')
    expect(screen.getByText('PA', { selector: '.MuiChip-label' }).textContent).toBe('PA')
  })

  it('keeps the typed set when switching tabs before saving', async () => {
    const { updateNetwork } = await openEditor()
    typeSet('PA')
    const tab = screen.getByRole('tab', { name: 'networks.processing' })
    act(() => tab.focus())
    fireEvent.click(tab)
    clickButton('networks.saveChanges')
    await waitFor(() => expect(updateNetwork).toHaveBeenCalledWith(1, expect.objectContaining({ sets: ['PA'] })))
  })

  it('preserves existing sets when adding another set without Enter', async () => {
    const { updateNetwork } = await openEditor(['PA'])
    typeSet(' UY ')
    clickButton('networks.saveChanges')
    await waitFor(() => expect(updateNetwork).toHaveBeenCalledWith(1, expect.objectContaining({ sets: ['PA', 'UY'] })))
  })

  it('allows clearing the set filter intentionally', async () => {
    const { updateNetwork } = await openEditor(['PA'])
    fireEvent.click(screen.getByTestId('CancelIcon'))
    clickButton('networks.saveChanges')
    await waitFor(() => expect(updateNetwork).toHaveBeenCalledWith(1, expect.objectContaining({ sets: [] })))
  })

  it('still allows confirming with Enter without adding the set twice', async () => {
    const { updateNetwork } = await openEditor()
    fireEvent.keyDown(typeSet('PA'), { key: 'Enter' })
    clickButton('networks.saveChanges')
    await waitFor(() => expect(updateNetwork).toHaveBeenCalledWith(1, expect.objectContaining({ sets: ['PA'] })))
  })
})

describe('NetworkEditPage metadata format selectors', () => {
  it.each([null, ''])('shows and saves defaults when stored formats are %s', async value => {
    const { updateNetwork } = await openEditor([], { metadataPrefix: value, metadataStoreSchema: value })
    expect(screen.getByRole('combobox', { name: 'networks.metadataPrefix' }).textContent).toBe('oai_dc')
    expect(screen.getByRole('combobox', { name: 'networks.storageFormat' }).textContent).toBe('xoai')
    clickButton('networks.saveChanges')
    await waitFor(() => expect(updateNetwork).toHaveBeenCalledWith(1, expect.objectContaining({ metadataPrefix: 'oai_dc', metadataStoreSchema: 'xoai' })))
  })

  it('shows the saved formats instead of defaults', async () => {
    await openEditor([], { metadataPrefix: 'datacite', metadataStoreSchema: 'oai_dc' })
    expect(screen.getByRole('combobox', { name: 'networks.metadataPrefix' }).textContent).toBe('datacite')
    expect(screen.getByRole('combobox', { name: 'networks.storageFormat' }).textContent).toBe('oai_dc')
  })

  it('saves new selections and keeps them visible after reloading the source', async () => {
    const { updateNetwork } = await openEditor()
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'networks.metadataPrefix' }))
    fireEvent.click(await screen.findByRole('option', { name: 'datacite' }))
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'networks.storageFormat' }))
    fireEvent.click(await screen.findByRole('option', { name: 'oai_dc' }))
    clickButton('networks.saveChanges')
    await waitFor(() => expect(updateNetwork).toHaveBeenCalledWith(1, expect.objectContaining({ metadataPrefix: 'datacite', metadataStoreSchema: 'oai_dc' })))
    await screen.findByText('Los cambios de la fuente se guardaron correctamente.')
    expect(screen.getByRole('combobox', { name: 'networks.metadataPrefix' }).textContent).toBe('datacite')
    expect(screen.getByRole('combobox', { name: 'networks.storageFormat' }).textContent).toBe('oai_dc')
  })
})


describe('Network tags', () => {
  it('opens existing tags on focus and saves the selected suggestion', async () => {
    const { updateNetwork } = await openEditor()
    const input = screen.getByRole('combobox', { name: 'networks.tags' })
    act(() => input.focus())
    fireEvent.click(await screen.findByRole('option', { name: 'piloto' }))
    clickButton('networks.saveChanges')
    await waitFor(() => expect(updateNetwork).toHaveBeenCalledWith(1, expect.objectContaining({ tags: ['piloto'] })))
  })

  it('commits a typed tag on blur and normalizes it before saving', async () => {
    const { updateNetwork } = await openEditor()
    const input = screen.getByRole('combobox', { name: 'networks.tags' })
    act(() => input.focus())
    fireEvent.change(input, { target: { value: ' Pais:AR ' } })
    clickButton('networks.saveChanges')
    await waitFor(() => expect(updateNetwork).toHaveBeenCalledWith(1, expect.objectContaining({ tags: ['pais:ar'] })))
    expect(await screen.findByText('pais:ar', { selector: '.MuiChip-label' })).toBeTruthy()
  })
})


describe('NetworkEditPage acronym validation (issue #104)', () => {
  it.each(['SBFGNOSIA-1', 'ABMABCABPOL-1', 'ESCOLADEMINAS-1', 'FUNDACENTRO-1', 'SOURCE_1-OK', 'A'.repeat(20)])('allows updating the URL for %s', async acronym => {
    const { updateNetwork } = await openEditor([], { acronym })
    fireEvent.change(screen.getByLabelText('networks.url', { exact: false }), { target: { value: 'https://example.org/new-oai' } })
    clickButton('networks.saveChanges')
    await waitFor(() => expect(updateNetwork).toHaveBeenCalledWith(1, expect.objectContaining({ acronym, originUrl: 'https://example.org/new-oai' })))
  })
  it.each(['SOURCE 1', ' SOURCE', 'SOURCE ', 'SOURCE.1', 'SOURCE@1', 'SOURCE/1', 'SOURCE+1', 'FUENTEÑ', 'SOURCE\t1', '_SOURCE', '-SOURCE', 'A', 'A'.repeat(21)])('rejects invalid acronym %s', async acronym => {
    const { updateNetwork } = await openEditor([], { acronym })
    clickButton('networks.saveChanges')
    await waitFor(() => expect(screen.getByLabelText('networks.acronym')).toHaveAttribute('aria-invalid', 'true'))
    expect(updateNetwork).not.toHaveBeenCalled()
  })
})

it('edits each storage format in Main without selecting an attribute profile', async () => {
  const { updateNetwork } = await openEditor([], { resourceLinkXpaths: { xoai: '//old' } })
  fireEvent.click(await screen.findByText('resourceLinks.title · xoai'))
  fireEvent.click(await screen.findByRole('button', { name: 'resourceLinks.restore' }))
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'networks.storageFormat' }))
  fireEvent.click(await screen.findByRole('option', { name: 'xoai_openaire' }))
  fireEvent.click(await screen.findByRole('button', { name: 'resourceLinks.customize' }))
  fireEvent.change(screen.getByLabelText('XPath'), { target: { value: '//new' } })
  fireEvent.click(screen.getByRole('tab', { name: 'networks.profile' }))
  expect(screen.queryByText(/resourceLinks.title/)).toBeNull()
  clickButton('networks.saveChanges')
  await waitFor(() => expect(updateNetwork).toHaveBeenCalledWith(1, expect.objectContaining({
    metadataStoreSchema: 'xoai_openaire', resourceLinkXpaths: { xoai_openaire: '//new' }, attributes: {},
  })))
})

it('displays the assigned transformer from the second page', async () => {
  await openEditor([], { transformerId: 201 })
  fireEvent.click(screen.getByRole('tab', { name: 'networks.processing' }))
  expect(await screen.findByText('Transformer 201')).toBeVisible()
})

it('allows enabling orphan metadata cleanup but keeps scheduling unavailable', async () => {
  const action: NetworkActionConfiguration = {
    actionKey: 'METADATA_ORPHAN_CLEANUP_ACTION', globalState: 'ENABLED', enabled: true, scheduleEnabled: false,
    configuration: {}, effectiveConfiguration: {}, schema: {}, uiSchema: {}, problems: [], updatedAt: '', updatedBy: null,
  }
  await openEditor([], {}, [], [action], [{ actionKey: action.actionKey, definition: { manualOnly: true } }])
  fireEvent.click(screen.getByRole('tab', { name: 'networks.actionSchedule' }))
  expect(screen.getByRole('checkbox', { name: 'networks.enableAction' })).toBeEnabled()
  const schedule = screen.getByRole('checkbox', { name: 'networks.scheduled' })
  expect(schedule).toBeDisabled()
  expect(schedule).not.toBeChecked()
})

it.each([
  ['networks.enableAction', false, true],
  ['networks.scheduled', true, false],
] as const)('saves %s immediately and preserves the other flag and options', async (label, enabled, scheduleEnabled) => {
  const configuration = { limit: 10 }
  const action: NetworkActionConfiguration = {
    actionKey: 'HARVESTING_ACTION', globalState: 'ENABLED', enabled: true, scheduleEnabled: true,
    configuration, effectiveConfiguration: configuration, schema: {}, uiSchema: {}, problems: [], updatedAt: '', updatedBy: null,
  }
  const { updateNetwork, updateNetworkAction } = await openEditor([], {}, [], [action])
  fireEvent.click(screen.getByRole('tab', { name: 'networks.actionSchedule' }))
  expect(screen.getByText('networks.actionSaveHelp')).toBeInTheDocument()
  expect(screen.queryByText('networks.processingRelations')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('checkbox', { name: label }))
  await waitFor(() => expect(updateNetworkAction).toHaveBeenCalledWith(1, action.actionKey, {
    enabled, scheduleEnabled, configuration,
  }))
  expect(updateNetwork).not.toHaveBeenCalled()
})
