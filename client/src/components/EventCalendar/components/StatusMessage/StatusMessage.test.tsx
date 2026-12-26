import { screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { renderWithSettings } from '../renderWithSettings'
import { StatusMessage } from './StatusMessage'

it('shows an error before loading, and retries', async () => {
  const onRetry = vi.fn<() => void>()
  const user = renderWithSettings(<StatusMessage isLoading error="Server is down" onRetry={onRetry} />)
  expect(screen.getByText('Server is down')).toBeTruthy()
  expect(screen.queryByText('Loading events…')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Try again' }))
  expect(onRetry).toHaveBeenCalledOnce()
})

it('has no retry button without a way to retry', () => {
  renderWithSettings(<StatusMessage isLoading={false} error="Server is down" onRetry={undefined} />)
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
})

it('says that events are loading', () => {
  renderWithSettings(<StatusMessage isLoading error={null} onRetry={undefined} />)
  expect(screen.getByText('Loading events…')).toBeTruthy()
})
