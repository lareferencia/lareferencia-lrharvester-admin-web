import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import Form from '@rjsf/mui'
import type { RJSFSchema } from '@rjsf/utils'
import validator from '@rjsf/validator-ajv8'
import { afterEach, expect, it, vi } from 'vitest'
import i18n from '../../i18n'
import './configuration-editor-i18n'
import { ruleListTemplates } from './CompactRuleList'

afterEach(cleanup)

async function editList(items: RJSFSchema, values: unknown[]) {
  await i18n.changeLanguage('es')
  const change = vi.fn()
  render(<Form schema={{ type: 'array', title: 'Lista', items }} formData={values}
    validator={validator} templates={ruleListTemplates} liveValidate onChange={event => change(event.formData)}><span /></Form>)
  return change
}

it('edits the original vocabulary index through a filter and reveals a newly appended entry', async () => {
  const values = Array.from({ length: 14 }, (_, i) => 'term-' + i)
  const change = await editList({ type: 'string' }, values)
  expect(screen.getAllByRole('textbox')).toHaveLength(10)
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'term-12' } })
  expect(screen.getAllByRole('textbox')).toHaveLength(1)
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'changed' } })
  expect(change).toHaveBeenLastCalledWith([...values.slice(0, 12), 'changed', 'term-13'])
  fireEvent.click(screen.getByRole('button', { name: 'Añadir entrada' }))
  const added = screen.getAllByRole('textbox').at(-1)!
  expect(added).toHaveValue('')
  await waitFor(() => expect(added).toHaveFocus())
  fireEvent.change(added, { target: { value: 'new term' } })
  expect(change).toHaveBeenLastCalledWith([...values.slice(0, 12), 'changed', 'term-13', 'new term'])
})

it('expands mappings individually and keeps their order and inline diagnostics', async () => {
  const change = await editList({ type: 'object', properties: {
    from: { type: 'string', title: 'Origen' }, to: { type: 'string', title: 'Destino', minLength: 2 },
  } }, [{ from: 'first', to: 'one' }, { from: 'second', to: 'two' }])
  expect(screen.queryByRole('textbox')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'second → two' }))
  fireEvent.change(screen.getByLabelText('Destino'), { target: { value: 'X' } })
  expect(change).toHaveBeenLastCalledWith([{ from: 'first', to: 'one' }, { from: 'second', to: 'X' }])
  fireEvent.click(screen.getByRole('button', { name: /second → X.*Revisar campos/ }))
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(screen.getByRole('button', { name: /Revisar campos/ })).toHaveAttribute('aria-expanded', 'false')
})
