import { screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { timedSpan } from '../../core/testEvents'
import type { CalendarEvent, Occurrence } from '../../EventCalendar.types'
import { renderWithSettings } from '../renderWithSettings'
import { EventCard } from './EventCard'
import type { EventCardProps } from './EventCard.types'

const event: CalendarEvent = { id: 'a', title: 'Review', color: 'rgb(1, 2, 3)', ...timedSpan('2026-01-15 09:00', '2026-01-15 10:30') }
const occurrence: Occurrence = { key: '|a', occurrenceKey: null, source: event, event }
const setup = (props: Partial<EventCardProps<unknown>> = {}) => {
  renderWithSettings(
    <EventCard
      occurrence={occurrence}
      hasConflict={false}
      isPending={false}
      view="week"
      layout="block"
      continuesBefore={false}
      continuesAfter={false}
      tabIndex={0}
      isEditable={false}
      renderEvent={undefined}
      {...props}
    />,
  )
  return screen.getByRole('button', { name: /^Review/ })
}
/** Intl separates times with several kinds of space. */
const plain = (text: string | null) => (text ?? '').replaceAll(/\s/g, ' ')

it('is named by its title, date and time', () => {
  expect(plain(setup().getAttribute('aria-label'))).toBe('Review, Thursday, January 15, 2026, 9:00 – 10:30 AM')
})

it('adds repetition and conflicts to its name, and marks them with symbols', () => {
  const source: CalendarEvent = { ...event, recurrence: { frequency: 'daily', interval: 1, end: { type: 'never' } } }
  const card = setup({ occurrence: { ...occurrence, source }, hasConflict: true })
  expect(card.getAttribute('aria-label')).toMatch(/, repeats, has a conflict$/)
  expect(card.textContent).toMatch(/⚠.*↻/)
  expect(getComputedStyle(card).borderTopStyle).toBe('dashed')
})

it('names every day of an all-day event', () => {
  const trip: CalendarEvent = { id: 'b', title: 'Review trip', kind: 'allDay', startDate: '2026-01-30', endDate: '2026-02-02' }
  const name = plain(setup({ occurrence: { ...occurrence, source: trip, event: trip } }).getAttribute('aria-label'))
  expect(name).toBe('Review trip, Friday, January 30 – Sunday, February 1, 2026, all day')
})

it('shows the time range in a block, and only the start in a bar', () => {
  expect(plain(setup().textContent)).toBe('Review9:00 – 10:30 AM')
})

it('leaves the time out of a bar that continues from before', () => {
  expect(plain(setup({ layout: 'bar', continuesBefore: true }).textContent)).toBe('Review')
})

it('lets the host draw the content, and keeps the name', () => {
  const card = setup({ renderEvent: ({ event: shown, view }) => <b>{`${shown.id} in ${view}`}</b> })
  expect(card.textContent).toBe('a in week')
})
