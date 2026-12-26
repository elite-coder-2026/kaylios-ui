import { screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { createEntries } from '../../core/entries'
import { assignLanes, limitLanes } from '../../core/monthLanes'
import { createExpander } from '../../core/recurrence'
import { CHICAGO, rangeOf } from '../../core/testEvents'
import type { CalendarEvent } from '../../EventCalendar.types'
import { renderWithSettings } from '../renderWithSettings'
import { DayLanes } from './DayLanes'

const dates = ['2026-01-14', '2026-01-15', '2026-01-16']

it('draws an event in the column it starts in, over the days it covers, and counts the rest', async () => {
  const events = ['A', 'B', 'C'].map(
    (title): CalendarEvent => ({ id: title, title, kind: 'allDay', startDate: '2026-01-15', endDate: '2026-01-17' }),
  )
  const entries = createEntries(createExpander()(events, rangeOf('2026-01-14', '2026-01-17')), CHICAGO, new Set())
  const lanes = limitLanes(assignLanes(entries.map((entry) => ({ ...entry.dates, entry })), dates), dates.length, 2)
  const onShowMore = vi.fn<(date: string, anchor: HTMLElement) => void>()
  const user = renderWithSettings(
    <>
      {dates.map((date, column) => (
        <div key={date} data-testid={date}>
          <DayLanes
            lanes={lanes}
            dates={dates}
            column={column}
            maxLanes={2}
            area="day"
            view="month"
            openDate={null}
            showsTimed
            isEditable={() => false}
            onShowMore={onShowMore}
            renderEvent={undefined}
          />
        </div>
      ))}
    </>,
  )
  const bar = screen.getByRole('button', { name: /^A,/ })
  expect(screen.getByTestId('2026-01-15').contains(bar)).toBe(true)
  expect(bar.parentElement?.style.width).toBe('200%')
  expect(bar.dataset.cells).toBe('day:2026-01-15 day:2026-01-16')
  const more = screen.getByRole('button', { name: '2 more on Friday, January 16, 2026' })
  await user.click(more)
  expect(onShowMore).toHaveBeenCalledExactlyOnceWith('2026-01-16', more)
})
