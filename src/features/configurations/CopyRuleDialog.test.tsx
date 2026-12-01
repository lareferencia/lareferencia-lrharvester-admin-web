import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { ApiClient } from '../../api/client'
import type { Rule } from '../../api/types'
import i18n from '../../i18n'
import { ConfigurationEditPage } from './ConfigurationEditPage'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it.each(['validator', 'transformer'] as const)('copies the current %s draft without saving the source', async kind => {
  await i18n.changeLanguage('es')
  const client = new ApiClient('/api/v5')
  const original: Rule = {
    id: 100, typeId: 'type', className: 'Legacy', name: 'Guardada', description: null,
    configuration: { value: 'original' },
    ...(kind === 'validator' ? { mandatory: true, quantifier: 'ALL' } : { runOrder: 20 }),
  }
  const source = { id: 1, name: 'Origen', description: null, rules: [original] }
  const destination = { id: 2, name: 'Destino', description: null }
  vi.spyOn(client, kind).mockResolvedValue(source)
  vi.spyOn(client, kind === 'validator' ? 'validators' : 'transformers').mockImplementation(async (page = 0) => ({
    items: page === 0 ? [source] : [destination], page: page ?? 0, size: 1, totalElements: 2, totalPages: 2,
  }))
  vi.spyOn(client, 'ruleTypes').mockResolvedValue([{ typeId: 'type', name: 'Tipo', kind,
    className: 'Legacy', help: null, schema: { type: 'object', properties: { value: { type: 'string', title: 'Valor' } } }, uiSchema: {} }])
  const fetch = vi.fn(async (url: string, _init?: RequestInit) => Response.json(url.endsWith('/csrf') ? { token: 'test' } : { id: 101 }))
  vi.stubGlobal('fetch', fetch)
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/1']}>
    <Routes><Route path="/:id" element={<ConfigurationEditPage client={client} kind={kind} />} /></Routes>
  </MemoryRouter></QueryClientProvider>)
  const openCopy = 'Copiar regla a otro perfil'
  fireEvent.click(await screen.findByRole('button', { name: openCopy }))
  let dialog = within(await screen.findByRole('dialog'))
  expect(dialog.queryByText(/tiene cambios sin guardar/)).toBeNull()
  fireEvent.click(dialog.getByRole('button', { name: 'Cancelar' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Editar regla' }))
  const editor = within(await screen.findByRole('dialog'))
  fireEvent.change(editor.getByRole('textbox', { name: 'Valor' }), { target: { value: 'borrador' } })
  fireEvent.click(editor.getByRole('button', { name: openCopy }))
  dialog = within(await screen.findByRole('dialog', { name: openCopy }))
  expect(dialog.getByText(/tiene cambios sin guardar/)).toBeVisible()
  const submit = dialog.getByRole('button', { name: 'Copiar regla' })
  expect(submit).toBeDisabled()
  fireEvent.mouseDown(dialog.getByRole('combobox'))
  expect(screen.queryByRole('option', { name: /Origen/ })).toBeNull()
  fireEvent.click(await screen.findByRole('option', { name: /Destino/ }))
  fireEvent.click(submit)
  expect(await dialog.findByRole('link', { name: /Abrir perfil de destino/ })).toHaveAttribute('href', `/${kind}s/2`)
  const writes = fetch.mock.calls
  const posts = writes.filter(([, init]) => init?.method === 'POST' || init?.method === 'PUT')
  expect(posts).toHaveLength(1)
  expect(posts[0][0]).toBe(`/api/v5/${kind}s/2/rules/copies`)
  expect(JSON.parse(String(posts[0][1]?.body))).toEqual({ rules: [{
    typeId: 'type', name: 'Guardada', description: null, configuration: { value: 'borrador' },
    ...(kind === 'validator' ? { mandatory: true, quantifier: 'ALL' } : {}),
  }] })
  fireEvent.click(dialog.getByRole('button', { name: 'Cerrar' }))
  expect(await editor.findByRole('textbox', { name: 'Valor' })).toHaveValue('borrador')
  expect(original.configuration).toEqual({ value: 'original' })
})

it.each(['validator', 'transformer'] as const)('copies the %s selection and removes only confirmed rows after a retry', async kind => {
  await i18n.changeLanguage('es')
  const client = new ApiClient('/api/v5')
  const rule = (id: number, name: string): Rule => ({ id, name, typeId: 'type', description: null, configuration: {} })
  const profile = { id: 1, name: 'Perfil', description: null, rules: [rule(10, 'Uno'), rule(11, 'Dos'), rule(12, 'Tres')] }
  const detail = vi.spyOn(client, kind).mockResolvedValue(profile)
  vi.spyOn(client, 'ruleTypes').mockResolvedValue([])
  const target = { id: 2, name: 'Otro perfil', description: null }
  vi.spyOn(client, kind === 'validator' ? 'validators' : 'transformers').mockResolvedValue({
    items: [profile, target], page: 0, size: 2, totalElements: 2, totalPages: 1,
  })
  const copy = vi.spyOn(client, 'copyConfigurationRules').mockResolvedValue([])
  const remove = vi.spyOn(client, 'deleteConfigurationRules').mockRejectedValueOnce(new Error('offline')).mockImplementation(async () => {
    detail.mockResolvedValue({ ...profile, rules: [profile.rules[2]] })
  })
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/1']}>
    <Routes><Route path="/:id" element={<ConfigurationEditPage client={client} kind={kind} />} /></Routes>
  </MemoryRouter></QueryClientProvider>)

  fireEvent.click(await screen.findByRole('checkbox', { name: 'Seleccionar todas las reglas' }))
  fireEvent.click(screen.getByRole('checkbox', { name: 'Seleccionar Tres' }))
  fireEvent.click(screen.getByRole('button', { name: 'Copiar selección' }))
  const copyDialog = within(await screen.findByRole('dialog', { name: 'Copiar reglas a otro perfil' }))
  expect(copyDialog.getAllByRole('listitem').map(item => item.textContent)).toEqual(['Uno', 'Dos'])
  fireEvent.mouseDown(copyDialog.getByRole('combobox'))
  fireEvent.click(await screen.findByRole('option', { name: /Otro perfil/ }))
  fireEvent.click(copyDialog.getByRole('button', { name: 'Copiar reglas' }))
  await copyDialog.findByRole('link')
  expect(copy).toHaveBeenCalledWith(kind, 2, profile.rules.slice(0, 2))
  fireEvent.click(copyDialog.getByRole('button', { name: 'Cerrar' }))
  fireEvent.click(screen.getByRole('button', { name: 'Eliminar selección' }))
  const title = '¿Eliminar las reglas seleccionadas?'
  let dialog = within(await screen.findByRole('dialog', { name: title }))
  expect(dialog.getAllByRole('listitem').map(item => item.textContent)).toEqual(['Uno', 'Dos'])
  fireEvent.click(dialog.getByRole('button', { name: 'Cancelar' }))
  expect(remove).not.toHaveBeenCalled()
  fireEvent.click(await screen.findByRole('button', { name: 'Eliminar selección' }))
  dialog = within(await screen.findByRole('dialog', { name: title }))
  fireEvent.click(dialog.getByRole('button', { name: 'Eliminar selección' }))
  expect(await dialog.findByRole('alert')).toHaveTextContent('No se pudieron eliminar las reglas seleccionadas.')
  fireEvent.click(dialog.getByRole('button', { name: 'Eliminar selección' }))
  expect(await screen.findByText('Se eliminaron las reglas seleccionadas.')).toBeVisible()
  expect(remove).toHaveBeenLastCalledWith(kind, 1, [10, 11])
  expect(screen.queryByRole('row', { name: /Uno|Dos/ })).toBeNull()
  expect(screen.getByRole('checkbox', { name: 'Seleccionar Tres' })).not.toBeChecked()
})
