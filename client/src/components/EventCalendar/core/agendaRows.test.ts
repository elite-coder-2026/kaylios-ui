import { expect, it } from 'vitest'
import type { CalendarEvent } from '../EventCalendar.types'
import { createAgendaRows } from './agendaRows'
import { createEntries } from './entries'
import { createExpander } from './recurrence'
import { CHICAGO, rangeOf, timedSpan } from './testEvents'

it('lists each day with events once, and longer events on each of their days in the range', () => {
  const events: CalendarEvent[] = [
    { id: 'late', title: 'late', ...timedSpan('2026-01-30 22:00', '2026-01-31 02:00') },
    { id: 'early', title: 'early', ...timedSpan('2026-01-30 08:00', '2026-01-30 09:00') },
    { id: 'trip', title: 'trip', kind: 'allDay', startDate: '2026-01-31', endDate: '2026-02-03' },
    { id: 'before', title: 'before', kind: 'allDay', startDate: '2025-12-30', endDate: '2026-01-02' },
  ]
  const range = rangeOf('2026-01-01', '2026-02-01')
  const rows = createAgendaRows(createEntries(createExpander()(events, range), CHICAGO, new Set()), range)
  expect(rows.map((row) => (row.type === 'day' ? row.date : row.entry.occurrence.source.id))).toEqual([
    '2026-01-01',
    'before',
    '2026-01-30',
    'early',
    'late',
    '2026-01-31',
    'late',
    'trip',
  ])
  expect(new Set(rows.map(({ id }) => id)).size).toBe(rows.length)
})
