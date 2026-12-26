import { screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { renderWithSettings } from '../renderWithSettings'
import { ConfirmDialog } from './ConfirmDialog'

it('describes the question, starts on the safe answer, and reports each answer', async () => {
  const onConfirm = vi.fn<() => void>()
  const onCancel = vi.fn<() => void>()
  const user = renderWithSettings(
    <ConfirmDialog
      title="Delete event?"
      message="It will be gone."
      confirmLabel="Delete"
      cancelLabel="Keep"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />,
  )
  const dialog = screen.getByRole('alertdialog', { name: 'Delete event?' })
  expect(document.getElementById(dialog.getAttribute('aria-describedby') ?? '')?.textContent).toBe('It will be gone.')
  expect(document.activeElement?.textContent).toBe('Keep')
  await user.keyboard('{Enter}{Escape}')
  expect(onCancel).toHaveBeenCalledTimes(2)
  expect(onConfirm).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Delete' }))
  expect(onConfirm).toHaveBeenCalledOnce()
})
