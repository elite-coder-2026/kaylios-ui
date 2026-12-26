import { expect, it } from 'vitest'
import type { Attendee, CalendarEvent, Recurrence } from '../EventCalendar.types'
import { createFormats } from './formats'
import { describeRecurrence } from './describeRecurrence'
import { applyOperation } from './operations'
import { findScheduleConflicts } from './scheduleConflicts'
import { CHICAGO, instant, NEVER, timedSpan } from './testEvents'

const ana: Attendee = { id: 'ana', name: 'Ana', status: 'accepted' }
const daily: Recurrence = { frequency: 'daily', interval: 1, end: NEVER }
const at = (id: string, start: string, end: string, more: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id,
  title: id,
  resourceIds: ['room'],
  ...timedSpan(start, end),
  ...(more as object),
})
const titles = (events: CalendarEvent[], event: CalendarEvent, occurrenceKey: string | null = null) =>
  findScheduleConflicts({ events, eventId: event.id, occurrenceKey, span: event, timeZone: CHICAGO }).map(({ booking }) => booking.title)

it('finds events that share a room or a person, in order of time', () => {
  const subject = at('subject', '2026-01-15 09:00', '2026-01-15 12:00', { attendees: [ana] })
  const events = [
    subject,
    at('later', '2026-01-15 11:00', '2026-01-15 13:00'),
    at('person', '2026-01-15 10:00', '2026-01-15 11:00', { resourceIds: undefined, attendees: [ana] }),
    at('elsewhere', '2026-01-15 10:00', '2026-01-15 11:00', { resourceIds: ['other'] }),
    at('touching', '2026-01-15 12:00', '2026-01-15 13:00'),
  ]
  expect(titles(events, subject)).toEqual(['person', 'later'])
})

it('checks a whole series, for a year ahead', () => {
  const series = at('series', '2026-01-01 09:00', '2026-01-01 10:00', { recurrence: daily })
  const inYear = at('in a year', '2026-12-30 09:30', '2026-12-30 10:00')
  const beyond = at('beyond', '2027-01-15 09:30', '2027-01-15 10:00')
  expect(titles([series, inYear, beyond], series)).toEqual(['in a year'])
})

it('checks one occurrence, also against others of its series', () => {
  const key = instant('2026-01-15 09:00')
  const span = timedSpan('2026-01-16 09:30', '2026-01-16 10:30')
  const series = at('series', '2026-01-01 09:00', '2026-01-01 10:00', { recurrence: { ...daily, overrides: { [key]: { span } } } })
  const found = findScheduleConflicts({ events: [series], eventId: 'series', occurrenceKey: key, span, timeZone: CHICAGO })
  expect(found.map(({ booking }) => booking.occurrenceKey)).toEqual([instant('2026-01-16 09:00')])
})

it('sees people who were added to one occurrence only', () => {
  const key = instant('2026-01-15 09:00')
  const series = at('series', '2026-01-01 09:00', '2026-01-01 10:00', {
    resourceIds: undefined,
    recurrence: { ...daily, overrides: { [key]: { details: { attendees: [ana] } } } },
  })
  const subject = at('subject', '2026-01-15 09:00', '2026-01-15 10:00', { attendees: [ana] })
  expect(titles([series, subject], subject)).toEqual(['series'])
})

it('applies operations to a list of events', () => {
  const event = at('a', '2026-01-15 09:00', '2026-01-15 10:00')
  const target = { eventId: 'a', occurrenceKey: null, scope: null }
  const series: CalendarEvent = { ...event, recurrence: daily }
  const following = { eventId: 'a', occurrenceKey: instant('2026-01-20 09:00'), scope: 'following' } as const
  expect(applyOperation([event], { type: 'delete', title: '', target })).toEqual([])
  expect(applyOperation([], { type: 'delete', title: '', target })).toBeNull()
  const split = applyOperation([series], { type: 'update', title: '', newId: 'new', target: following, patch: { details: { title: 'b' } } })
  expect(split?.map(({ id, title }) => [id, title])).toEqual([['a', 'a'], ['new', 'b']])
})

it.each<[Recurrence, string]>([
  [daily, 'Every day'],
  [{ frequency: 'weekly', weekdays: [1, 5], interval: 2, end: { type: 'until', date: '2027-01-15' } }, 'Every 2 weeks on Monday, Friday, until Jan 15, 2027'],
  [{ frequency: 'monthly', on: { type: 'weekday', ordinal: 'last', weekday: 2 }, interval: 1, end: { type: 'count', count: 3 } }, 'Every month on the last Tuesday, 3 times'],
  [{ frequency: 'monthly', on: { type: 'dayOfMonth', day: 15 }, interval: 1, end: NEVER }, 'Every month on day 15'],
  [{ frequency: 'yearly', interval: 1, end: NEVER }, 'Every year'],
])('describes a rule', (rule, text) => {
  expect(describeRecurrence(rule, createFormats('en-US'))).toBe(text)
})
