import { screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import type { RecurrenceScope } from '../../EventCalendar.types'
import { renderWithSettings } from '../renderWithSettings'
import { ScopeDialog } from './ScopeDialog'

const setup = (canChooseOne: boolean) => {
  const onChoose = vi.fn<(scope: RecurrenceScope) => void>()
  const user = renderWithSettings(
    <ScopeDialog action="edit" title="Standup" canChooseOne={canChooseOne} onChoose={onChoose} onClose={() => {}} />,
  )
  return { user, onChoose }
}

it('starts on this event, and moves with the arrow keys', async () => {
  const { user, onChoose } = setup(true)
  expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'This event' }))
  await user.keyboard('{ArrowDown}')
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(onChoose).toHaveBeenCalledWith('following')
})

it('leaves out this event when one occurrence cannot be changed', async () => {
  const { user, onChoose } = setup(false)
  expect(screen.getAllByRole('radio')).toHaveLength(2)
  await user.click(screen.getByRole('radio', { name: 'All events' }))
  await user.click(screen.getByRole('button', { name: 'Save' }))
  expect(onChoose).toHaveBeenCalledWith('all')
})
