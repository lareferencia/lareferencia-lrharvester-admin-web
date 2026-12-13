import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import type { ApiClient } from '../../api/client'
import { ApiError } from '../../api/problem-detail'
import { RuleSamplePanel } from './RuleSamplePanel'
import i18n from '../../i18n'
import { ConfigurationEditPage } from './ConfigurationEditPage'

afterEach(cleanup)

// This full editor flow performs several asynchronous renders and can exceed 5 seconds on CI.
it.each(['validator', 'transformer'] as const)('loads the selected XML in an unsaved %s rule', async kind => {
  await i18n.changeLanguage('es')
  const action = kind === 'validator' ? 'Validar este XML' : 'Transformar este XML'
  const sampleRecord = vi.fn(async (snapshot: number, identifier: string, version?: string) => ({
    identifier: identifier || 'oai:test:first', publishedAvailable: snapshot === 2, identical: false,
    hash: version || null, xml: version ? '<' + version.toLowerCase() + '/>' : null,
  }))
  const previewRule = vi.fn(async () => kind === 'validator'
    ? { valid: false, occurrences: [{ receivedValue: 'test value', valid: false }] }
    : { xml: '<transformed/>', xmlChanged: true, identifier: 'oai:test:first' })
  const client = {
    ruleTypes: async () => [{ typeId: 'type', kind, name: 'Test type', schema: { type: 'object', properties: { value: { type: 'string', title: 'Draft value' } } }, uiSchema: {} }],
    sampleNetworks: async () => [{ id: 1, acronym: 'FIX', name: 'Fixture' }],
    sampleHarvests: async () => [{ id: 2, date: null }, { id: 1, date: null }],
    sampleRecord, previewRule,
  } as unknown as ApiClient
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/new']}>
    <Routes><Route path="/:id" element={<ConfigurationEditPage kind={kind} client={client} />} /></Routes>
  </MemoryRouter></QueryClientProvider>)

  fireEvent.change(await screen.findByRole('textbox', { name: i18n.t('configurationEditor.name') }), { target: { value: 'National' } })
  fireEvent.click(await screen.findByRole('button', { name: i18n.t('configurationEditor.addRule') }))
  fireEvent.click(await screen.findByRole('button', { name: 'Test type' }))
  fireEvent.click(screen.getByRole('button', { name: 'Usar esta regla' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Probar esta regla' }))
  expect(screen.getByRole('heading', { name: '1. Elegir el registro y cargar su XML' })).toBeVisible()
  expect(screen.getByText(/primer registro activo.*identificador OAI-PMH exacto/)).toBeVisible()
  fireEvent.change(screen.getByRole('combobox', { name: 'Repositorio' }), { target: { value: 'FIX' } })
  fireEvent.click(await screen.findByRole('option', { name: 'FIX · Fixture' }))
  await screen.findByText('oai:test:first')
  expect(screen.getByText('Registro seleccionado')).toBeVisible()
  expect(screen.queryByRole('button', { name: action })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Cargar XML' }))
  const initial = kind === 'validator' ? 'PUBLISHED' : 'ORIGINAL'
  const xmlLabel = kind === 'validator' ? 'Ver XML evaluado' : 'XML de entrada'
  const input = await screen.findByRole('button', { name: xmlLabel })
  expect(input).toHaveAttribute('aria-expanded', 'false')
  fireEvent.click(input)
  await screen.findByText('<' + initial.toLowerCase() + '/>')
  expect(screen.getByRole('heading', { name: '2. Probar la regla con el XML cargado' })).toBeVisible()
  if (kind === 'transformer') expect(screen.getByText(/Cada prueba parte del XML de entrada/)).toBeVisible()
  expect(sampleRecord).toHaveBeenCalledWith(2, 'oai:test:first', initial)
  fireEvent.click(input)

  fireEvent.click(screen.getByRole('button', { name: 'Volver a configuración' }))
  expect(screen.queryByRole('button', { name: action })).toBeNull()
  fireEvent.change(screen.getByLabelText('Draft value'), { target: { value: 'edited' } })
  fireEvent.click(screen.getByRole('button', { name: 'Probar esta regla' }))
  expect(screen.getByLabelText('Draft value')).toHaveValue('edited')
  fireEvent.click(screen.getByRole('button', { name: action }))
  expect(await screen.findByText(kind === 'validator' ? 'El registro no cumple la regla' : 'La regla modificó el XML.')).toBeTruthy()
  expect(previewRule).toHaveBeenCalledWith(2, expect.objectContaining({ typeId: 'type',
    profileName: 'National', ruleName: '', identifier: 'oai:test:first', version: initial, hash: initial, configuration: { value: 'edited' } }))
  if (kind === 'transformer') {
    const output = screen.getByRole('button', { name: 'XML transformado' })
    expect(output).toHaveAttribute('aria-expanded', 'false')
    expect(input).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getAllByText('Antes')).toHaveLength(2)
    const diff = screen.getByRole('button', { name: 'Ver diferencias' })
    expect(diff).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(diff)
    expect(await screen.findByText('− <original/>')).toBeVisible()
    expect(screen.getByText('+ <transformed/>')).toBeVisible()
    expect(output).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(output)
    expect(await screen.findByText('<transformed/>')).toBeVisible()
    fireEvent.click(input)
    await screen.findByText('<original/>')
  }
  fireEvent.change(screen.getByLabelText('Draft value'), { target: { value: 'another edit' } })
  await screen.findByText('El borrador cambió. Volvé a probar la regla.')
  expect(screen.queryByText(kind === 'validator' ? 'El registro no cumple la regla' : 'La regla modificó el XML.')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Cambiar registro' }))
  fireEvent.change(screen.getByLabelText('Identificador OAI-PMH'), { target: { value: 'oai:test:123' } })
  fireEvent.click(screen.getByRole('button', { name: 'Buscar' }))
  await screen.findByText('oai:test:123')
  expect(screen.queryByText('<' + initial.toLowerCase() + '/>')).toBeNull()
  expect(screen.queryByRole('button', { name: action })).toBeNull()

  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Versión del XML' }))
  fireEvent.click(await screen.findByRole('option', { name: initial === 'PUBLISHED' ? 'Original cosechado' : 'Publicado tras la validación' }))
  fireEvent.click(screen.getByRole('button', { name: 'Cargar XML' }))
  fireEvent.click(await screen.findByRole('button', { name: xmlLabel }))
  await screen.findByText(initial === 'PUBLISHED' ? '<original/>' : '<published/>')

  fireEvent.click(screen.getByRole('button', { name: 'Cambiar registro' }))
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Cosecha' }))
  fireEvent.click(await screen.findByRole('option', { name: '#1' }))
  await screen.findByText('Esta cosecha solo dispone del XML original para este registro.')
  await waitFor(() => expect(sampleRecord).toHaveBeenCalledWith(1, ''))
  expect(screen.queryByText('oai:test:123')).toBeNull()
}, 15_000)

const panelMessages = [
  { language: 'es', read: 'No se pudo leer la versión seleccionada del XML.',
    missing: 'Uno de los campos evaluados no tiene valores.', invalidXml: 'No se pudo interpretar el XML seleccionado. Comprobá su estructura.' },
  { language: 'en', read: 'Could not read the selected XML version.',
    missing: 'One of the evaluated fields has no values.', invalidXml: 'Could not parse the selected XML. Check its structure.' },
  { language: 'pt', read: 'Não foi possível ler a versão selecionada do XML.',
    missing: 'Um dos campos avaliados não tem valores.', invalidXml: 'Não foi possível interpretar o XML selecionado. Verifique a sua estrutura.' },
]

it.each(['validator', 'transformer'] as const)('translates sample and execution diagnostics in the %s editor', async kind => {
  await i18n.changeLanguage('es')
  const literal = 'no_occurrences_found'
  const sample = { identifier: 'oai:test:1', publishedAvailable: false, identical: false }
  const sampleRecord = vi.fn()
    .mockResolvedValueOnce(sample)
    .mockRejectedValueOnce(new ApiError({ code: 'XML_UNAVAILABLE', detail: 'The stored XML is unavailable' }, 404))
    .mockResolvedValue({ ...sample, hash: 'original', xml: '<record/>' })
  const client = {
    sampleNetworks: async () => [{ id: 1, acronym: 'FIX', name: 'Fixture' }],
    sampleHarvests: async () => [{ id: 2 }],
    sampleRecord,
    previewRule: async () => {
      if (kind === 'transformer') throw new ApiError({ code: 'SAMPLE_XML_INVALID' }, 422)
      return { valid: false, occurrences: [
        { valid: false, receivedValue: literal, diagnostic: 'NO_OCCURRENCES' },
        { valid: false, receivedValue: literal },
      ] }
    },
  } as unknown as ApiClient
  render(<QueryClientProvider client={new QueryClient()}>
    <RuleSamplePanel kind={kind} client={client} rule={{ name: '', description: null, typeId: 'type', configuration: {} }} />
  </QueryClientProvider>)
  fireEvent.change(screen.getByRole('combobox', { name: 'Repositorio' }), { target: { value: 'FIX' } })
  fireEvent.click(await screen.findByRole('option', { name: 'FIX · Fixture' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Cargar XML' }))
  for (const { language, read } of panelMessages) {
    await act(async () => { await i18n.changeLanguage(language) })
    expect(await screen.findByText(read)).toBeVisible()
  }

  fireEvent.click(screen.getByRole('button', { name: 'Carregar XML' }))
  fireEvent.click(await screen.findByRole('button', { name: kind === 'validator' ? 'Validar este XML' : 'Transformar este XML' }))
  for (const { language, missing, invalidXml } of panelMessages) {
    await act(async () => { await i18n.changeLanguage(language) })
    if (kind === 'validator') {
      const occurrences = await screen.findAllByRole('listitem')
      expect(screen.getByText(missing)).toBeVisible()
      expect(occurrences).toHaveLength(1)
      expect(occurrences[0]).toHaveTextContent(literal)
    } else {
      expect(await screen.findByText(invalidXml)).toBeVisible()
    }
  }
})
