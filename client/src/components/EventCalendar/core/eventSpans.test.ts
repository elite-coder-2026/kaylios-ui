import { describe, expect, it } from 'vitest'
import type { AllDaySpan, TimedSpan } from '../EventCalendar.types'
import { eventDates, eventInstants } from './eventSpans'

const CHICAGO = 'America/Chicago'
const timed = (start: string, end: string): TimedSpan => ({ kind: 'timed', start, end, timeZone: 'UTC' })
const allDay: AllDaySpan = { kind: 'allDay', startDate: '2026-03-08', endDate: '2026-03-10' }

describe('eventDates', () => {
  it.each([
    ['within one day', '2026-01-15T15:00:00Z', '2026-01-15T16:00:00Z', '2026-01-15', '2026-01-16'],
    ['across midnight', '2026-01-16T04:00:00Z', '2026-01-16T08:00:00Z', '2026-01-15', '2026-01-17'],
    ['ending at midnight', '2026-01-16T04:00:00Z', '2026-01-16T06:00:00Z', '2026-01-15', '2026-01-16'],
    ['zero length at midnight', '2026-01-16T06:00:00Z', '2026-01-16T06:00:00Z', '2026-01-16', '2026-01-17'],
  ])('covers a timed event %s', (_name, start, end, first, next) => {
    expect(eventDates(timed(start, end), CHICAGO)).toEqual({ start: first, end: next })
  })

  it('follows the shown time zone for timed events only', () => {
    const event = timed('2026-01-15T23:00:00Z', '2026-01-15T23:30:00Z')
    expect(eventDates(event, 'Asia/Tokyo').start).toBe('2026-01-16')
    for (const zone of ['Asia/Tokyo', 'Pacific/Pago_Pago']) {
      expect(eventDates(allDay, zone)).toEqual({ start: '2026-03-08', end: '2026-03-10' })
    }
  })

  it('treats 01:00 as the day start where midnight is skipped', () => {
    const event = timed('2026-09-06T02:00:00Z', '2026-09-06T04:00:00Z')
    expect(eventDates(event, 'America/Santiago')).toEqual({ start: '2026-09-05', end: '2026-09-06' })
  })
})

describe('eventInstants', () => {
  it('fills the dates of an all-day event, including a 23-hour one', () => {
    expect(eventInstants(allDay, CHICAGO)).toEqual({
      start: Date.UTC(2026, 2, 8, 6),
      end: Date.UTC(2026, 2, 10, 5),
    })
  })
})
