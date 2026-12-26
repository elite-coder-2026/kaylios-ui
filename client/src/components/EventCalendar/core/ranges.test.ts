import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CalendarView, Weekday } from '../EventCalendar.types'
import { datesBetween, spansOverlap, visibleRange } from './ranges'

const range = (view: CalendarView, date: string, weekStartsOn: Weekday = 0, timeZone = 'UTC') =>
  visibleRange({ view, date, weekStartsOn, timeZone })
const dates = (view: CalendarView, date: string, weekStartsOn?: Weekday) => {
  const { startDate, endDate } = range(view, date, weekStartsOn)
  return [startDate, endDate]
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('spansOverlap', () => {
  it.each([
    ['disjoint', [1, 2], [3, 4], false],
    ['touching', [1, 2], [2, 3], false],
    ['partly overlapping', [1, 3], [2, 4], true],
    ['nested', [1, 5], [2, 3], true],
    ['identical', [1, 2], [1, 2], true],
    ['a point inside', [2, 2], [1, 3], true],
    ['a point at the start', [1, 1], [1, 3], true],
    ['a point at the end', [3, 3], [1, 3], false],
    ['two equal points', [1, 1], [1, 1], true],
    ['two different points', [1, 1], [2, 2], false],
  ] as const)('%s', (_name, [aStart, aEnd], [bStart, bEnd], expected) => {
    const a = { start: aStart, end: aEnd }
    const b = { start: bStart, end: bEnd }
    expect(spansOverlap<number>(a, b)).toBe(expected)
    expect(spansOverlap<number>(b, a)).toBe(expected)
  })

  it('compares calendar dates', () => {
    const trip = { start: '2026-01-30', end: '2026-02-02' }
    expect(spansOverlap(trip, { start: '2026-02-01', end: '2026-02-02' })).toBe(true)
    expect(spansOverlap(trip, { start: '2026-02-02', end: '2026-02-03' })).toBe(false)
  })
})

describe('datesBetween', () => {
  it('lists dates across a leap day, without the end', () => {
    expect(datesBetween('2028-02-28', '2028-03-01')).toEqual(['2028-02-28', '2028-02-29'])
  })

  it('is empty when the end is not after the start', () => {
    expect(datesBetween('2026-01-02', '2026-01-02')).toEqual([])
    expect(datesBetween('2026-01-02', '2026-01-01')).toEqual([])
  })
})

describe('visibleRange', () => {
  it('fills whole weeks around a month', () => {
    expect(dates('month', '2026-01-15', 0)).toEqual(['2025-12-28', '2026-02-01'])
    expect(dates('month', '2026-01-15', 1)).toEqual(['2025-12-29', '2026-02-02'])
    expect(dates('month', '2026-01-15', 6)).toEqual(['2025-12-27', '2026-02-07'])
  })

  it('adds no weeks when a month fits exactly', () => {
    expect(dates('month', '2026-02-28', 0)).toEqual(['2026-02-01', '2026-03-01'])
  })

  it('shows a week across a year boundary', () => {
    expect(dates('week', '2026-01-01', 0)).toEqual(['2025-12-28', '2026-01-04'])
    expect(dates('week', '2026-01-01', 1)).toEqual(['2025-12-29', '2026-01-05'])
  })

  it('shows one day in day and resource views', () => {
    expect(dates('day', '2026-12-31')).toEqual(['2026-12-31', '2027-01-01'])
    expect(dates('resource', '2026-12-31')).toEqual(['2026-12-31', '2027-01-01'])
  })

  it('shows the calendar month in agenda view', () => {
    expect(dates('agenda', '2028-02-29')).toEqual(['2028-02-01', '2028-03-01'])
  })

  it('uses the offset in force on each side of a clock change', () => {
    expect(range('week', '2026-03-10', 0, 'America/Chicago')).toMatchObject({
      start: '2026-03-08T06:00:00.000Z',
      end: '2026-03-15T05:00:00.000Z',
    })
    expect(range('week', '2026-11-03', 0, 'America/Chicago')).toMatchObject({
      start: '2026-11-01T05:00:00.000Z',
      end: '2026-11-08T06:00:00.000Z',
    })
  })
})

describe('all-day dates', () => {
  const holiday = { start: '2026-03-08', end: '2026-03-09' }
  const shownOn = (date: string, timeZone: string): boolean => {
    const { startDate, endDate } = range('day', date, 0, timeZone)
    return spansOverlap(holiday, { start: startDate, end: endDate })
  }

  it('stay on the same date in every calendar time zone', () => {
    const zones = Intl.supportedValuesOf('timeZone')
    expect(zones.length).toBeGreaterThan(300)
    const failures = zones.filter(
      (zone) =>
        !shownOn('2026-03-08', zone) || shownOn('2026-03-07', zone) || shownOn('2026-03-09', zone),
    )
    expect(failures).toEqual([])
  })

  it.each([
    ['Pacific/Kiritimati', -840],
    ['Pacific/Pago_Pago', 660],
    ['America/Chicago', 360],
  ])('stay on the same date when the browser is in %s', (zone, januaryOffset) => {
    vi.stubEnv('TZ', zone)
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(januaryOffset)
    expect(shownOn('2026-03-08', 'UTC')).toBe(true)
    expect(shownOn('2026-03-07', 'UTC')).toBe(false)
    expect(datesBetween('2026-03-07', '2026-03-10')).toEqual(['2026-03-07', '2026-03-08', '2026-03-09'])
  })
})
