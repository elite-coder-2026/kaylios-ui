import { screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { ScheduleConflict } from '../../core/scheduleConflicts'
import { timedSpan } from '../../core/testEvents'
import { renderWithSettings } from '../renderWithSettings'
import { ConflictList } from './ConflictList'

const span = timedSpan('2026-01-15 09:00', '2026-01-15 10:00')
const conflict = (id: string): ScheduleConflict => ({
  booking: {
    key: id,
    eventId: id,
    occurrenceKey: null,
    title: id,
    span,
    start: Date.parse(span.start),
    end: Date.parse(span.end),
    attendees: [{ id: 'ana', name: 'Ana', status: 'accepted' }],
  },
  resourceIds: ['r1'],
  attendeeIds: ['ana'],
})
const setup = (count: number) =>
  renderWithSettings(
    <ConflictList
      conflicts={Array.from({ length: count }, (_, index) => conflict(`Event ${index}`))}
      resources={[{ id: 'r1', name: 'Room 1' }]}
    />,
  )

it('is absent without conflicts', () => {
  setup(0)
  expect(screen.queryByRole('region')).toBeNull()
})

it('names what is shared, and counts what does not fit', () => {
  setup(7)
  const items = screen.getAllByRole('listitem').map(({ textContent }) => textContent)
  expect(items).toHaveLength(6)
  expect(items[0]).toMatch(/^Event 0, Thursday, January 15, 2026.*\((Room 1, Ana|Ana, Room 1)\)$/)
  expect(items[5]).toBe('and 2 more')
})
