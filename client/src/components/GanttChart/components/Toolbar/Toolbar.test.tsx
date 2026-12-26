import { screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { renderWithSettings } from '../renderWithSettings'
import { Toolbar } from './Toolbar'

it('runs actions, but not disabled ones, which stay focusable', async () => {
  const onRun = vi.fn<(id: string) => void>()
  const user = renderWithSettings(
    <Toolbar
      groups={[
        {
          label: 'History',
          actions: [
            { id: 'undo', label: 'Undo', shortcut: 'Control+Z', onRun: () => onRun('undo') },
            { id: 'redo', label: 'Redo', isDisabled: true, onRun: () => onRun('redo') },
          ],
        },
      ]}
    />,
  )
  expect(screen.getByRole('group', { name: 'History' })).toBeDefined()
  const undo = screen.getByRole('button', { name: 'Undo' })
  expect(undo.getAttribute('aria-keyshortcuts')).toBe('Control+Z')
  await user.click(undo)
  await user.click(screen.getByRole('button', { name: 'Redo' }))
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Redo' }))
  expect(onRun.mock.calls).toEqual([['undo']])
})
