import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { version } from '../../package.json'
import { AppLayout } from './AppLayout'

vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ user: { roles: ['READER'] } }) }))

it('shows the frontend build in the compact and expanded sidebar', () => {
  render(<MemoryRouter><AppLayout /></MemoryRouter>)
  const build = screen.getByTitle(version)
  expect(build).toBeVisible()
  expect(build.textContent?.replace('\n', '-')).toBe(version)

  fireEvent.mouseEnter(screen.getByRole('link'))
  expect(build).toHaveTextContent(version)
})
