import { screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { createEntries } from '../../core/entries'
import { createExpander } from '../../core/recurrence'
import { CHICAGO, rangeOf } from '../../core/testEvents'
import type { CalendarEvent } from '../../EventCalendar.types'
import { renderWithSettings } from '../renderWithSettings'
import { DayPopover } from './DayPopover'

it('lists every event of the day, and closes with Escape', async () => {
  const events = ['Trip', 'Fair'].map(
    (title): CalendarEvent => ({ id: title, title, kind: 'allDay', startDate: '2026-01-14', endDate: '2026-01-17' }),
  )
  const onClose = vi.fn<() => void>()
  const user = renderWithSettings(
    <DayPopover
      date="2026-01-15"
      resourceName="Room 1"
      anchor={document.body}
      entries={createEntries(createExpander()(events, rangeOf('2026-01-15', '2026-01-16')), CHICAGO, new Set())}
      view="resource"
      onClose={onClose}
      renderEvent={undefined}
    />,
  )
  const popover = screen.getByRole('dialog', { name: 'Events on Thursday, January 15, 2026, Room 1' })
  const cards = within(popover).getAllByRole('button')
  expect(cards.map(({ textContent }) => textContent)).toEqual(['Fair', 'Trip'])
  // They go on before and after this day, so neither end can be resized here.
  expect(popover.querySelector('[data-edge]')).toBeNull()
  cards[0]?.focus()
  await user.keyboard('{Escape}')
  expect(onClose).toHaveBeenCalledOnce()
})
