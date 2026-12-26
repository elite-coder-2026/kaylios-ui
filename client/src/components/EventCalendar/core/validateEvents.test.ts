import { describe, expect, it } from 'vitest'
import type { AllDayEvent, CalendarEvent, Recurrence, TimedEvent } from '../EventCalendar.types'
import { validateEvents } from './validateEvents'

const timed = (changes: Partial<TimedEvent> = {}): TimedEvent => ({
  id: 'timed',
  title: 'Standup',
  kind: 'timed',
  start: '2026-01-15T15:00:00Z',
  end: '2026-01-15T15:30:00Z',
  timeZone: 'America/Chicago',
  ...changes,
})
const allDay = (changes: Partial<AllDayEvent> = {}): AllDayEvent => ({
  id: 'all-day',
  title: 'Holiday',
  kind: 'allDay',
  startDate: '2026-01-15',
  endDate: '2026-01-16',
  ...changes,
})

describe('validateEvents', () => {
  it('keeps valid events in order and by reference', () => {
    const events: CalendarEvent[] = [timed(), allDay()]
    const result = validateEvents(events)
    expect(result.problems).toEqual([])
    expect(result.events[0]).toBe(events[0])
    expect(result.events[1]).toBe(events[1])
  })

  it('accepts a timed event with no length', () => {
    expect(validateEvents([timed({ end: '2026-01-15T15:00:00Z' })]).problems).toEqual([])
  })

  it.each<[string, CalendarEvent, string]>([
    ['a timed end before its start', timed({ end: '2026-01-15T14:00:00Z' }), 'invalid-order'],
    ['an all-day end before its start', allDay({ endDate: '2026-01-14' }), 'invalid-order'],
    ['an all-day end equal to its start', allDay({ endDate: '2026-01-15' }), 'invalid-order'],
    ['an unknown time zone', timed({ timeZone: 'Mars/Olympus' }), 'invalid-time-zone'],
    ['a time without an offset', timed({ start: '2026-01-15T15:00:00' }), 'invalid-date'],
    ['a date that does not exist', allDay({ startDate: '2026-02-30' }), 'invalid-date'],
  ])('skips %s', (_name, event, code) => {
    const other = timed({ id: 'other' })
    const result = validateEvents([event, other])
    expect(result.events).toEqual([other])
    expect(result.problems).toEqual([{ eventId: event.id, code, message: expect.any(String) }])
  })

  it('compares instants rather than their text', () => {
    const event = timed({ start: '2026-01-15T10:00:00-05:00', end: '2026-01-15T15:30:00Z' })
    expect(validateEvents([event]).events).toEqual([event])
  })

  it('keeps the first valid event that uses an id', () => {
    const broken = timed({ id: 'same', timeZone: 'nowhere' })
    const first = timed({ id: 'same', title: 'First' })
    const second = allDay({ id: 'same', title: 'Second' })
    const result = validateEvents([broken, first, second])
    expect(result.events).toEqual([first])
    expect(result.problems.map(({ code }) => code)).toEqual(['invalid-time-zone', 'duplicate-id'])
  })

  const rule: Recurrence = { frequency: 'daily', interval: 1, end: { type: 'never' } }

  it.each<[string, Recurrence, string]>([
    ['an interval of 0', { ...rule, interval: 0 }, 'invalid-recurrence'],
    ['a fractional interval', { ...rule, interval: 1.5 }, 'invalid-recurrence'],
    ['a count of 0', { ...rule, end: { type: 'count', count: 0 } }, 'invalid-recurrence'],
    ['an unreal until date', { ...rule, end: { type: 'until', date: '2026-02-30' } }, 'invalid-recurrence'],
    ['no weekdays', { ...rule, frequency: 'weekly', weekdays: [] }, 'invalid-recurrence'],
    ['day 32', { ...rule, frequency: 'monthly', on: { type: 'dayOfMonth', day: 32 } }, 'invalid-recurrence'],
    [
      'an override in an unknown zone',
      { ...rule, overrides: { key: { span: { kind: 'timed', start: '2026-01-15T15:00:00Z', end: '2026-01-15T15:30:00Z', timeZone: 'nowhere' } } } },
      'invalid-time-zone',
    ],
  ])('skips a recurrence with %s', (_name, recurrence, code) => {
    const result = validateEvents([timed({ recurrence })])
    expect(result.events).toEqual([])
    expect(result.problems).toMatchObject([{ code }])
  })

  it('accepts a valid recurrence', () => {
    const recurrence: Recurrence = { ...rule, frequency: 'monthly', on: { type: 'weekday', ordinal: 'last', weekday: 0 } }
    expect(validateEvents([timed({ recurrence })]).problems).toEqual([])
  })
})
