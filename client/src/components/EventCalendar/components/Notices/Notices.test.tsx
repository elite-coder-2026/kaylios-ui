import { screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { renderWithSettings } from '../renderWithSettings'
import { Notices } from './Notices'

it('offers a retry only where one can help', async () => {
  const onRetry = vi.fn<() => void>()
  const onDismiss = vi.fn<() => void>()
  const user = renderWithSettings(
    <Notices
      notices={[
        { id: 'a', message: 'Not saved', onRetry, onDismiss: () => {} },
        { id: 'b', message: 'Refused', onRetry: null, onDismiss },
      ]}
    />,
  )
  const [failed, refused] = screen.getAllByRole('listitem')
  if (!failed || !refused) throw new Error('Missing notices')
  await user.click(within(failed).getByRole('button', { name: 'Try again' }))
  expect(onRetry).toHaveBeenCalledOnce()
  expect(within(refused).queryByRole('button', { name: 'Try again' })).toBeNull()
  await user.click(within(refused).getByRole('button', { name: 'Dismiss' }))
  expect(onDismiss).toHaveBeenCalledOnce()
})
