import { describe, expect, it } from 'vitest'
import { compileCalendar } from './calendar.ts'
import { at, compiled, everyDay, officeCalendar, OFFICE_HOURS } from './testCalendars.ts'
import type { WorkCalendar } from './types.ts'

const monday = (start: string, end: string): Partial<WorkCalendar> => ({
  week: { ...officeCalendar().week, 1: [{ start, end }] },
})

describe('compileCalendar', () => {
  it.each<[string, Partial<WorkCalendar>, RegExp]>([
    ['no working time', { week: everyDay([]) }, /no working time/],
    [
      'working time only in exceptions',
      { week: everyDay([]), exceptions: [{ date: '2026-03-02', intervals: OFFICE_HOURS }] },
      /no working time/,
    ],
    ['an unknown time zone', { timeZone: 'Mars/Olympus' }, /not a known time zone/],
    ['text that is not a time', monday('9am', '17:00'), /Monday: "9am"/],
    ['an impossible time', monday('09:00', '24:30'), /not a pair of HH:mm/],
    ['an end before the start', monday('22:00', '06:00'), /Split a shift/],
    ['an interval without length', monday('09:00', '09:00'), /does not end after/],
    [
      'overlapping intervals',
      { week: everyDay([{ start: '12:00', end: '17:00' }, { start: '09:00', end: '12:30' }]) },
      /overlap/,
    ],
    ['an impossible exception date', { exceptions: [{ date: '2026-02-30', intervals: [] }] }, /2026-02-30/],
    [
      'two exceptions for one date',
      { exceptions: [{ date: '2026-03-02', intervals: [] }, { date: '2026-03-02', intervals: OFFICE_HOURS }] },
      /more than one exception/,
    ],
  ])('rejects %s', (_name, changes, message) => {
    const result = compileCalendar(officeCalendar(changes))
    expect(result.ok).toBe(false)
    expect(result.ok ? '' : result.problems.join(' ')).toMatch(message)
  })

  it('reports every problem at once', () => {
    const result = compileCalendar(officeCalendar({ timeZone: 'Nowhere', ...monday('x', 'y') }))
    expect(result.ok ? [] : result.problems).toHaveLength(2)
  })

  it('takes the longest day of the week as the standard day', () => {
    const result = compileCalendar(
      officeCalendar({
        week: { ...officeCalendar().week, 3: [{ start: '08:00', end: '12:00' }, { start: '13:00', end: '19:00' }] },
        exceptions: [{ date: '2026-03-02', intervals: [{ start: '00:00', end: '24:00' }] }],
      }),
    )
    expect(result.ok && result.calendar.standardDayMinutes).toBe(600)
  })

  it('does not change its input', () => {
    const calendar = officeCalendar({ week: everyDay([{ start: '13:00', end: '17:00' }, { start: '08:00', end: '12:00' }]) })
    const copy = structuredClone(calendar)
    compileCalendar(calendar)
    expect(calendar).toEqual(copy)
  })
})

describe('workingSpans', () => {
  const read = (calendar: WorkCalendar, from: string, to: string) =>
    compiled(calendar)
      .workingSpans(at(from), at(to))
      .map((span) => [span.from, span.to].map((instant) => new Date(instant).toISOString().slice(5, 16)).join(' '))

  it('lists the working time that touches a span', () => {
    expect(read(officeCalendar(), '2026-03-06T12:00:00Z', '2026-03-10T09:00:00Z')).toEqual([
      '03-06T09:00 03-06T17:00',
      '03-09T09:00 03-09T17:00',
    ])
    expect(read(officeCalendar(), '2026-03-07T00:00:00Z', '2026-03-08T00:00:00Z')).toEqual([])
    expect(read(officeCalendar(), '2026-03-06T12:00:00Z', '2026-03-06T12:00:00Z')).toEqual([])
  })

  it('joins shifts that meet, also at midnight', () => {
    const nonStop = officeCalendar({ week: everyDay([{ start: '00:00', end: '12:00' }, { start: '12:00', end: '24:00' }]) })
    expect(read(nonStop, '2026-01-01T00:00:00Z', '2026-12-31T00:00:00Z')).toHaveLength(1)
  })

  it('agrees with the positions over several years, and stops at the last supported year', () => {
    const calendar = compiled(officeCalendar({ timeZone: 'America/Chicago' }))
    const [from, to] = [at('2024-01-01T00:00:00Z'), at('2027-01-01T00:00:00Z')]
    const total = calendar.workingSpans(from, to).reduce((sum, span) => sum + span.to - span.from, 0)
    expect(total).toBe(calendar.positionOf(to) - calendar.positionOf(from))
    expect(calendar.workingSpans(at('2199-12-30T00:00:00Z'), Number.POSITIVE_INFINITY)).toHaveLength(2)
  })
})
