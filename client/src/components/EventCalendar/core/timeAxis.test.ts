import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../EventCalendar.types'
import { layoutDayColumn } from './dayColumn'
import { segmentsOfDay } from './daySegments'
import { createEntries } from './entries'
import { datesBetween } from './ranges'
import { createExpander } from './recurrence'
import { CHICAGO, rangeOf, timedSpan } from './testEvents'
import { axisMarks, createAxisDay, createTimeAxis, instantToAxis, timeToAxis } from './timeAxis'
import { findClockChange } from './zonedTime'

const at = (hours: number, minutes = 0): number => hours * 60 + minutes
const setup = (from: string, to: string, { timeZone = CHICAGO, dayStart = 0, dayEnd = 1440 } = {}) => {
  const dates = datesBetween(from, to)
  const axis = createTimeAxis({ dates, timeZone, dayStart, dayEnd })
  const day = (date: string) => createAxisDay(axis, date, timeZone)
  const position = (date: string, iso: string, edge: 'start' | 'end' = 'start') =>
    instantToAxis(axis, day(date), Date.parse(iso), edge, timeZone)
  return { axis, day, position, marks: axisMarks(axis, dates.map(day), timeZone) }
}

describe('findClockChange', () => {
  it.each([
    ['2026-03-08', CHICAGO, { from: at(2), to: at(3) }],
    ['2026-11-01', CHICAGO, { from: at(2), to: at(1) }],
    ['2026-10-04', 'Australia/Lord_Howe', { from: at(2), to: at(2, 30) }],
    ['2026-04-04', 'America/Santiago', { from: at(24), to: at(23) }],
  ])('finds the change on %s in %s', (date, zone, expected) => {
    expect(findClockChange(date, zone)).toMatchObject(expected)
  })

  it('finds nothing on an ordinary day, or when midnight itself is skipped', () => {
    expect(findClockChange('2026-03-09', CHICAGO)).toBeNull()
    expect(findClockChange('2026-09-06', 'America/Santiago')).toBeNull()
  })
})

describe('an ordinary week', () => {
  it('maps clock times directly', () => {
    const { axis, day, position, marks } = setup('2026-01-11', '2026-01-18')
    expect(axis.length).toBe(1440)
    expect(position('2026-01-15', '2026-01-15T15:30:00Z')).toBe(at(9, 30))
    expect(position('2026-01-15', '2026-01-16T06:00:00Z', 'end')).toBe(1440)
    expect(day('2026-01-15').missing).toEqual([])
    expect(marks).toHaveLength(24)
    expect(marks.every(({ instant }) => instant === null)).toBe(true)
  })
})

describe('a 23-hour day', () => {
  const { axis, day, position } = setup('2026-03-08', '2026-03-15')

  it('keeps 24 hours on the axis, and marks the missing one on that day only', () => {
    expect(axis.length).toBe(1440)
    expect(day('2026-03-08').missing).toEqual([{ start: at(2), end: at(3) }])
    expect(day('2026-03-09').missing).toEqual([])
  })

  it('jumps over the missing hour', () => {
    expect(position('2026-03-08', '2026-03-08T07:59:00Z')).toBe(at(1, 59))
    expect(position('2026-03-08', '2026-03-08T08:00:00Z')).toBe(at(3))
  })

  it('marks a missing midnight', () => {
    const { day: santiago } = setup('2026-09-06', '2026-09-07', { timeZone: 'America/Santiago' })
    expect(santiago('2026-09-06').missing).toEqual([{ start: 0, end: at(1) }])
  })
})

describe('a 25-hour day', () => {
  const { axis, day, position, marks } = setup('2026-11-01', '2026-11-08')

  it('adds an hour to the axis, which other days leave out', () => {
    expect(axis.length).toBe(at(25))
    expect(day('2026-11-01').missing).toEqual([])
    expect(day('2026-11-02').missing).toEqual([{ start: at(2), end: at(3) }])
  })

  it('gives both rounds of the hour their own place', () => {
    expect(position('2026-11-01', '2026-11-01T06:30:00Z')).toBe(at(1, 30))
    expect(position('2026-11-01', '2026-11-01T07:30:00Z')).toBe(at(2, 30))
    expect(position('2026-11-01', '2026-11-01T08:00:00Z')).toBe(at(3))
    expect(position('2026-11-01', '2026-11-02T06:00:00Z', 'end')).toBe(at(25))
  })

  it('keeps equal clock times on one line across the week', () => {
    expect(position('2026-11-01', '2026-11-01T15:00:00Z')).toBe(position('2026-11-02', '2026-11-02T15:00:00Z'))
  })

  it('puts events that end or start at the gap on their own side of it', () => {
    expect(position('2026-11-02', '2026-11-02T08:00:00Z', 'end')).toBe(at(2))
    expect(position('2026-11-02', '2026-11-02T08:00:00Z', 'start')).toBe(at(3))
  })

  it('has a mark for each round, with the instant that tells them apart', () => {
    const ones = marks.filter(({ minutes }) => minutes === at(1))
    expect(marks).toHaveLength(25)
    expect(ones).toEqual([
      { position: at(1), minutes: at(1), instant: Date.parse('2026-11-01T06:00:00Z') },
      { position: at(2), minutes: at(1), instant: Date.parse('2026-11-01T07:00:00Z') },
    ])
  })

  it('handles a half-hour repeat', () => {
    const lordHowe = setup('2026-04-05', '2026-04-06', { timeZone: 'Australia/Lord_Howe' })
    expect(lordHowe.axis.length).toBe(at(24, 30))
    expect(lordHowe.marks.filter(({ instant }) => instant !== null)).toMatchObject([{ position: at(2), minutes: at(1, 30) }])
  })

  it('handles an hour repeated before midnight', () => {
    const santiago = setup('2026-04-04', '2026-04-05', { timeZone: 'America/Santiago' })
    expect(santiago.position('2026-04-04', '2026-04-05T02:30:00Z')).toBe(at(23, 30))
    expect(santiago.position('2026-04-04', '2026-04-05T03:30:00Z')).toBe(at(24, 30))
    expect(santiago.position('2026-04-04', '2026-04-05T04:00:00Z', 'end')).toBe(at(25))
  })
})

describe('limited hours', () => {
  it('starts and ends the axis at the visible hours', () => {
    const { axis, position, marks } = setup('2026-11-01', '2026-11-08', { dayStart: at(8), dayEnd: at(18) })
    expect(axis).toMatchObject({ length: at(10), repeated: null })
    expect(position('2026-11-01', '2026-11-01T15:00:00Z')).toBe(at(1))
    expect(marks[0]).toEqual({ position: 0, minutes: at(8), instant: null })
    expect(timeToAxis(axis, at(6))).toBe(0)
    expect(timeToAxis(axis, at(23))).toBe(at(10))
  })
})

describe('day columns', () => {
  const timed = (id: string, start: string, end: string): CalendarEvent => ({ id, title: id, ...timedSpan(start, end) })
  const column = (events: CalendarEvent[], date: string, hours = {}) => {
    const { axis, day } = setup(date, date.slice(0, 8) + String(Number(date.slice(8)) + 1).padStart(2, '0'), hours)
    const entries = createEntries(createExpander()(events, rangeOf('2026-01-01', '2027-01-01')), CHICAGO, new Set())
    return layoutDayColumn(segmentsOfDay(entries, date, CHICAGO), axis, day(date), CHICAGO)
  }
  const describeColumn = (events: CalendarEvent[], date: string) =>
    column(events, date).placed.map(({ item, start, end }) => [start, end, item.segment.isStart, item.segment.isEnd])

  it('splits an event at each midnight, and only the true ends are ends', () => {
    const night = [timed('night', '2026-01-14 22:00', '2026-01-16 02:00')]
    expect(describeColumn(night, '2026-01-14')).toEqual([[at(22), at(24), true, false]])
    expect(describeColumn(night, '2026-01-15')).toEqual([[0, at(24), false, false]])
    expect(describeColumn(night, '2026-01-16')).toEqual([[0, at(2), false, true]])
    expect(describeColumn(night, '2026-01-17')).toEqual([])
  })

  it('does not continue an event that ends at midnight', () => {
    const late = [timed('late', '2026-01-14 22:00', '2026-01-15 00:00')]
    expect(describeColumn(late, '2026-01-14')).toEqual([[at(22), at(24), true, true]])
    expect(describeColumn(late, '2026-01-15')).toEqual([])
  })

  it('shows an event without length on the day it starts', () => {
    const point = [timed('point', '2026-01-15 00:00', '2026-01-15 00:00')]
    expect(describeColumn(point, '2026-01-14')).toEqual([])
    expect(describeColumn(point, '2026-01-15')).toEqual([[0, 30, true, true]])
  })

  it('draws an event through the repeated hour at its real length', () => {
    expect(describeColumn([timed('shift', '2026-11-01 00:30', '2026-11-01 03:00')], '2026-11-01')).toEqual([
      [at(0, 30), at(4), true, true],
    ])
  })

  it('counts events outside the visible hours, and clips those that reach in', () => {
    const { placed, earlierCount, laterCount } = column(
      [
        timed('early', '2026-01-15 05:00', '2026-01-15 08:00'),
        timed('into', '2026-01-15 07:00', '2026-01-15 09:00'),
        timed('late', '2026-01-15 18:00', '2026-01-15 19:00'),
      ],
      '2026-01-15',
      { dayStart: at(8), dayEnd: at(18) },
    )
    expect({ earlierCount, laterCount }).toEqual({ earlierCount: 1, laterCount: 1 })
    expect(placed.map(({ item, start, end }) => [item.segment.entry.occurrence.event.id, start, end])).toEqual([['into', 0, 60]])
  })
})
