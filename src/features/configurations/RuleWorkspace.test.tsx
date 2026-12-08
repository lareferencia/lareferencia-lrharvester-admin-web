import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import i18n from '../../i18n'
import './configuration-editor-i18n'
import { RuleWorkspace } from './RuleWorkspace'

afterEach(cleanup)

it('guards button and Escape exits until the user confirms or the draft is clean', async () => {
  await i18n.changeLanguage('es')
  const onClose = vi.fn()
  const onSave = vi.fn()
  const workspace = (dirty: boolean) => <RuleWorkspace title="Título" dirty={dirty} onClose={onClose}
    onSave={onSave} saveDisabled={false} sample={<input aria-label="Muestra" />}>Configuración</RuleWorkspace>
  render(workspace(true))
  fireEvent.click(screen.getByRole('button', { name: 'Probar esta regla' }))
  const sample = screen.getByLabelText('Muestra')
  fireEvent.change(sample, { target: { value: 'oai:test:123' } })
  const editor = screen.getByRole('dialog', { name: 'Título' })
  const warning = () => screen.getByRole('dialog', { name: '¿Cerrar la regla sin guardar?' })
  fireEvent.keyDown(editor, { key: 'Escape' })
  fireEvent.keyDown(warning(), { key: 'Escape' })
  await waitFor(() => expect(screen.queryByText('¿Cerrar la regla sin guardar?')).toBeNull())
  fireEvent.click(within(editor).getByRole('button', { name: 'Cerrar' }))
  fireEvent.click(within(warning()).getByRole('button', { name: 'Seguir editando' }))
  await waitFor(() => expect(screen.queryByText('¿Cerrar la regla sin guardar?')).toBeNull())
  expect(sample).toHaveValue('oai:test:123')
  expect(onClose).not.toHaveBeenCalled()
  fireEvent.click(within(editor).getByRole('button', { name: 'Cerrar' }))
  fireEvent.click(within(warning()).getByRole('button', { name: 'Cerrar sin guardar' }))
  expect(onClose).toHaveBeenCalledTimes(1)
  expect(onSave).not.toHaveBeenCalled()
  cleanup()
  render(workspace(false))
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
  expect(onClose).toHaveBeenCalledTimes(2)
  expect(screen.queryByText('¿Cerrar la regla sin guardar?')).toBeNull()
})
