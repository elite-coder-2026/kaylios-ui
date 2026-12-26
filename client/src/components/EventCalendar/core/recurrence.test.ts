import { describe, expect, it } from 'vitest'
import type { CalendarEvent, Recurrence } from '../EventCalendar.types'
import { createExpander } from './recurrence'
import { allDaySeries, instant, NEVER, rangeOf, starts, timedSeries, timedSpan } from './testEvents'

const daily: Recurrence = { frequency: 'daily', interval: 1, end: NEVER }
const expand = (event: CalendarEvent, from: string, to: string) => createExpander()([event], rangeOf(from, to))

describe('daylight saving', () => {
  it('keeps a 9:00 meeting at 9:00 across both changes', () => {
    const event = timedSeries('2026-01-01 09:00', '2026-01-01 10:00', daily)
    expect(starts(event, '2026-03-07', '2026-03-10')).toEqual(['2026-03-07 09:00', '2026-03-08 09:00', '2026-03-09 09:00'])
    expect(starts(event, '2026-10-31', '2026-11-03')).toEqual(['2026-10-31 09:00', '2026-11-01 09:00', '2026-11-02 09:00'])
    expect(expand(event, '2026-03-07', '2026-03-09').map((item) => item.occurrenceKey)).toEqual([
      '2026-03-07T15:00:00.000Z',
      '2026-03-08T14:00:00.000Z',
    ])
  })

  it('moves a skipped time forward for that day only', () => {
    const event = timedSeries('2026-03-01 02:30', '2026-03-01 03:00', daily)
    expect(starts(event, '2026-03-07', '2026-03-10')).toEqual(['2026-03-07 02:30', '2026-03-08 03:30', '2026-03-09 02:30'])
  })

  it('uses the first of two equal times', () => {
    const event = timedSeries('2026-10-30 01:30', '2026-10-30 02:00', daily)
    expect(expand(event, '2026-11-01', '2026-11-02').map((item) => item.occurrenceKey)).toEqual(['2026-11-01T06:30:00.000Z'])
  })

  it('keeps the exact start when the event begins at the second of two equal times', () => {
    const event = { ...timedSeries('2026-11-01 01:30', '2026-11-01 02:00', daily), start: '2026-11-01T07:30:00.000Z', end: '2026-11-01T08:00:00.000Z' }
    expect(expand(event, '2026-11-01', '2026-11-02').map((item) => item.occurrenceKey)).toEqual(['2026-11-01T07:30:00.000Z'])
  })

  it('keeps the elapsed duration of an overnight event', () => {
    const [shift] = expand(timedSeries('2026-03-01 22:00', '2026-03-02 06:00', daily), '2026-03-08', '2026-03-09')
    expect(shift?.event).toMatchObject({ start: instant('2026-03-07 22:00'), end: instant('2026-03-08 07:00') })
  })

  it('repeats in the zone of the event, not the shown one', () => {
    const event = timedSeries('2026-03-01 09:00', '2026-03-01 10:00', daily, 'Europe/Berlin')
    // Chicago changes its clocks on March 8, Berlin on March 29.
    expect(starts(event, '2026-03-08', '2026-03-10')).toEqual(['2026-03-08 09:00', '2026-03-09 09:00'])
  })
})

describe('ranges', () => {
  it('includes an occurrence that began before the range', () => {
    const trip = allDaySeries('2026-01-01', '2026-01-11', { frequency: 'monthly', on: { type: 'dayOfMonth', day: 1 }, interval: 1, end: NEVER })
    expect(starts(trip, '2026-02-10', '2026-02-11')).toEqual(['2026-02-01'])
    expect(starts(trip, '2026-02-11', '2026-02-12')).toEqual([])
  })

  it('finds an occurrence whose date differs between the two zones', () => {
    const event = timedSeries('2026-01-01 08:00', '2026-01-01 09:00', daily, 'Pacific/Kiritimati')
    const found = expand(event, '2026-01-10', '2026-01-11')
    expect(found).toHaveLength(1)
    expect(found[0]?.occurrenceKey).toBe('2026-01-10T18:00:00.000Z')
  })

  it('reads the until date in the zone of the event', () => {
    const event = timedSeries('2026-01-01 23:00', '2026-01-01 23:30', { ...daily, end: { type: 'until', date: '2026-01-02' } })
    expect(starts(event, '2026-01-01', '2026-01-10')).toEqual(['2026-01-01 23:00', '2026-01-02 23:00'])
  })

  it('keeps single events, and leaves out those outside the range', () => {
    const single: CalendarEvent = { id: 'one', title: 'One', ...timedSpan('2026-01-05 09:00', '2026-01-05 10:00') }
    expect(expand(single, '2026-01-05', '2026-01-06')).toMatchObject([{ occurrenceKey: null, source: single, event: single }])
    expect(expand(single, '2026-01-06', '2026-01-07')).toEqual([])
  })
})

describe('exclusions and overrides', () => {
  const span = ['2026-01-01 09:00', '2026-01-01 10:00'] as const
  const key = (day: number): string => instant(`2026-01-0${day} 09:00`)

  it('leaves out excluded occurrences, however the instant is written, and still counts them', () => {
    const event = timedSeries(...span, { ...daily, end: { type: 'count', count: 3 }, excluded: ['2026-01-02T09:00:00-06:00'] })
    expect(starts(event, '2026-01-01', '2026-02-01')).toEqual(['2026-01-01 09:00', '2026-01-03 09:00'])
  })

  it('applies changed details, and clears a field set to undefined', () => {
    const event = {
      ...timedSeries(...span, { ...daily, overrides: { [key(2)]: { details: { title: 'Retro', location: undefined } } } }),
      location: 'Room 1',
    }
    const [first, second] = expand(event, '2026-01-01', '2026-01-03')
    expect(first?.event).toMatchObject({ title: 'Standup', location: 'Room 1' })
    expect(second?.event).toMatchObject({ title: 'Retro', location: undefined })
    expect(second?.event.recurrence).toBeUndefined()
  })

  it('shows a moved occurrence where it is now, under its original key', () => {
    const event = timedSeries(...span, { ...daily, overrides: { [key(2)]: { span: timedSpan('2026-03-20 14:00', '2026-03-20 15:00') } } })
    expect(starts(event, '2026-01-01', '2026-01-04')).toEqual(['2026-01-01 09:00', '2026-01-03 09:00'])
    const moved = expand(event, '2026-03-20', '2026-03-21').filter((item) => item.occurrenceKey === key(2))
    expect(moved.map((item) => item.event)).toMatchObject([{ start: instant('2026-03-20 14:00') }])
  })

  it('can turn one occurrence into an all-day event', () => {
    const event = timedSeries(...span, { ...daily, overrides: { [key(2)]: { span: { kind: 'allDay', startDate: '2026-01-02', endDate: '2026-01-03' } } } })
    expect(starts(event, '2026-01-01', '2026-01-04')).toEqual(['2026-01-01 09:00', '2026-01-02', '2026-01-03 09:00'])
    expect(expand(event, '2026-01-02', '2026-01-03')[0]?.event).not.toHaveProperty('timeZone')
  })

  it('lets an exclusion win, and ignores keys that match nothing', () => {
    const moved = { span: timedSpan('2026-01-05 12:00', '2026-01-05 13:00') }
    const event = timedSeries(...span, {
      ...daily,
      excluded: [key(2), 'nonsense'],
      overrides: { [key(2)]: moved, [instant('2026-01-03 09:01')]: moved, [instant('2025-12-31 09:00')]: moved },
    })
    expect(starts(event, '2026-01-01', '2026-01-06')).not.toContain('2026-01-05 12:00')
  })
})

describe('memoization', () => {
  const range = rangeOf('2026-01-01', '2026-01-08')
  const event = timedSeries('2026-01-01 09:00', '2026-01-01 10:00', daily)

  it('returns the same occurrences for the same event and range', () => {
    const expandEvents = createExpander()
    const single: CalendarEvent = { id: 'one', title: 'One', ...timedSpan('2026-01-05 09:00', '2026-01-05 10:00') }
    const first = expandEvents([event, single], range)
    const other = { ...event, id: 'other' }
    const second = expandEvents([other, event, single], { ...range })
    expect(first).toHaveLength(8)
    for (const occurrence of first) expect(second.includes(occurrence)).toBe(true)
    expect(new Set(second.map(({ key }) => key)).size).toBe(15)
  })

  it('expands again for a changed event or another range', () => {
    const expandEvents = createExpander()
    const [first] = expandEvents([event], range)
    expect(expandEvents([{ ...event, title: 'New' }], range)[0]?.event.title).toBe('New')
    expect(expandEvents([event], rangeOf('2026-01-01', '2026-01-02'))[0]).not.toBe(first)
  })
})
