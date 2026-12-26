import { screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import type { CalendarView } from '../../EventCalendar.types'
import { renderWithSettings } from '../renderWithSettings'
import { Toolbar } from './Toolbar'

const setup = (view: CalendarView, availableViews: readonly CalendarView[]) => {
  const handlers = {
    onViewChange: vi.fn<(view: CalendarView) => void>(),
    onDateChange: vi.fn<(date: string) => void>(),
    onCreate: null,
    onToday: vi.fn<() => void>(),
    onNext: vi.fn<() => void>(),
    onPrevious: vi.fn<() => void>(),
  }
  const user = renderWithSettings(
    <Toolbar title="Heading" view={view} availableViews={availableViews} date="2026-01-10" {...handlers} />,
  )
  return { user, handlers }
}

it('reports each action', async () => {
  const { user, handlers } = setup('week', ['month', 'week'])
  await user.click(screen.getByRole('button', { name: 'Today' }))
  await user.click(screen.getByRole('button', { name: 'Next week' }))
  await user.click(screen.getByRole('button', { name: 'Previous week' }))
  await user.click(screen.getByRole('combobox', { name: 'View Week' }))
  await user.click(screen.getByRole('option', { name: 'Month' }))
  expect(handlers.onToday).toHaveBeenCalledOnce()
  expect(handlers.onNext).toHaveBeenCalledOnce()
  expect(handlers.onPrevious).toHaveBeenCalledOnce()
  expect(handlers.onViewChange).toHaveBeenCalledExactlyOnceWith('month')
  expect(screen.getByRole('heading', { name: 'Heading' })).toBeTruthy()
})

it('hides the view switcher when there is nothing to switch to', () => {
  setup('day', ['day'])
  expect(screen.queryByRole('combobox', { name: /^View/ })).toBeNull()
  expect(screen.getByRole('button', { name: 'Next day' })).toBeTruthy()
})
