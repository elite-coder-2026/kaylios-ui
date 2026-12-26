import { screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { renderWithSettings } from '../renderWithSettings'
import { Notices } from './Notices'

it('lists what went wrong, and lets each notice be dismissed', async () => {
  const onDismiss = vi.fn<(id: number) => void>()
  const user = renderWithSettings(
    <Notices
      notices={[
        { id: 1, message: 'Not saved', onDismiss: () => onDismiss(1) },
        { id: 2, message: 'Refused', onDismiss: () => onDismiss(2) },
      ]}
    />,
  )
  const [, refused] = screen.getAllByRole('listitem')
  if (!refused) throw new Error('Missing notices')
  await user.click(within(refused).getByRole('button', { name: 'Dismiss' }))
  expect(onDismiss.mock.calls).toEqual([[2]])
})
