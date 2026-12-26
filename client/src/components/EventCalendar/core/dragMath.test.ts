import { describe, expect, it } from 'vitest'
import type { EventSpan } from '../EventCalendar.types'
import {
  autoScrollStep,
  createSpan,
  createTimeScale,
  isSameSpan,
  moveSpan,
  nudgeEnd,
  nudgeStart,
  resizeSpan,
  shiftDays,
} from './dragMath'
import type { DragLimits, GridPoint } from './dragMath'
import { datesBetween } from './ranges'
import { CHICAGO, timedSpan } from './testEvents'
import { createAxisDay, createTimeAxis } from './timeAxis'

const at = (hours: number, minutes = 0): number => hours * 60 + minutes
const limits: DragLimits = { timeZone: CHICAGO, slotMinutes: 15, minMinutes: 15, maxMinutes: Number.POSITIVE_INFINITY }
const scaleOf = (from: string, to: string, dayStart = 0, dayEnd = 1440) => {
  const dates = datesBetween(from, to)
  const axis = createTimeAxis({ dates, timeZone: CHICAGO, dayStart, dayEnd })
  return createTimeScale(axis, dates.map((date) => createAxisDay(axis, date, CHICAGO)), CHICAGO, 15)
}
const january = scaleOf('2026-01-11', '2026-01-18')
const time = (day: number, position: number, month = '01'): GridPoint => ({
  area: 'time',
  date: `2026-${month}-${String(day).padStart(2, '0')}`,
  position,
})
const day = (date: number): GridPoint => ({ area: 'date', date: `2026-01-${date}` })
const allDay = (startDate: string, endDate: string): EventSpan => ({ kind: 'allDay', startDate, endDate })
const meeting = timedSpan('2026-01-15 09:00', '2026-01-15 10:00')

describe('time scale', () => {
  it.each([
    ['2026-01-11', '2026-01-18'],
    ['2026-03-08', '2026-03-15'],
    ['2026-11-01', '2026-11-08'],
  ])('reads back every instant of the week from %s', (from, to) => {
    const scale = scaleOf(from, to)
    for (const date of datesBetween(from, to)) {
      let previous = Number.NEGATIVE_INFINITY
      for (let position = 0; position < scale.length; position += 15) {
        const instant = scale.instantAt(date, position)
        expect(instant).toBeGreaterThanOrEqual(previous)
        previous = instant
        expect(scale.instantAt(date, scale.positionOf(date, instant))).toBe(instant)
      }
    }
  })
})

describe('moving', () => {
  it('snaps the start and keeps the duration', () => {
    expect(moveSpan(meeting, time(15, at(9, 20)), time(16, at(11, 26)), january, limits)).toEqual(
      timedSpan('2026-01-16 11:00', '2026-01-16 12:00'),
    )
  })

  it('snaps an uneven start, unless it only moves sideways', () => {
    const uneven = timedSpan('2026-01-15 09:07', '2026-01-15 09:50')
    expect(moveSpan(uneven, time(15, at(9, 10)), time(15, at(10, 10)), january, limits)).toEqual(timedSpan('2026-01-15 10:00', '2026-01-15 10:43'))
    expect(moveSpan(uneven, time(15, at(9, 10)), time(13, at(9, 14)), january, limits)).toEqual(timedSpan('2026-01-13 09:07', '2026-01-13 09:50'))
  })

  it('moves an event that is held by its second day', () => {
    const night = timedSpan('2026-01-14 22:00', '2026-01-15 03:00')
    expect(moveSpan(night, time(15, at(1)), time(16, at(2)), january, limits)).toEqual(timedSpan('2026-01-15 23:00', '2026-01-16 04:00'))
  })

  it('keeps the elapsed duration across a clock change', () => {
    const spring = scaleOf('2026-03-08', '2026-03-15')
    const long = timedSpan('2026-03-09 00:00', '2026-03-09 04:00')
    expect(moveSpan(long, time(9, 0, '03'), time(8, at(1), '03'), spring, limits)).toEqual(timedSpan('2026-03-08 01:00', '2026-03-08 06:00'))
  })

  it('can reach the second round of a repeated hour', () => {
    const autumn = scaleOf('2026-11-01', '2026-11-08')
    const event = timedSpan('2026-11-01 05:00', '2026-11-01 05:30')
    // Five o'clock is six hours down this axis, and the second 1:00 is two.
    expect(moveSpan(event, time(1, at(6), '11'), time(1, at(2), '11'), autumn, limits)).toMatchObject({
      start: '2026-11-01T07:00:00.000Z',
    })
  })

  it('moves timed events by days in month view, at the same clock time', () => {
    const event = timedSpan('2026-03-07 09:00', '2026-03-07 10:00')
    expect(shiftDays(event, 1, limits)).toEqual(timedSpan('2026-03-08 09:00', '2026-03-08 10:00'))
    expect(moveSpan(meeting, day(15), day(20), null, limits)).toEqual(timedSpan('2026-01-20 09:00', '2026-01-20 10:00'))
  })

  it('keeps the number of days of an all-day event', () => {
    expect(moveSpan(allDay('2026-01-12', '2026-01-15'), day(13), day(20), january, limits)).toEqual(allDay('2026-01-19', '2026-01-22'))
  })

  it('converts between all-day and one hour', () => {
    expect(moveSpan(allDay('2026-01-12', '2026-01-15'), day(13), time(16, at(9, 20)), january, limits)).toEqual(timedSpan('2026-01-16 09:15', '2026-01-16 10:15'))
    expect(moveSpan(meeting, time(15, at(9)), day(17), january, limits)).toEqual(allDay('2026-01-17', '2026-01-18'))
  })
})

describe('resizing', () => {
  it('moves only the held edge, and snaps it', () => {
    expect(resizeSpan(meeting, 'end', time(15, at(11, 22)), january, limits)).toEqual(timedSpan('2026-01-15 09:00', '2026-01-15 11:15'))
    expect(resizeSpan(meeting, 'start', time(14, at(23)), january, limits)).toEqual(timedSpan('2026-01-14 23:00', '2026-01-15 10:00'))
  })

  it('stops at the shortest and longest duration', () => {
    const narrow = { ...limits, minMinutes: 30, maxMinutes: 120 }
    expect(resizeSpan(meeting, 'end', time(15, at(6)), january, narrow)).toEqual(timedSpan('2026-01-15 09:00', '2026-01-15 09:30'))
    expect(resizeSpan(meeting, 'end', time(15, at(20)), january, narrow)).toEqual(timedSpan('2026-01-15 09:00', '2026-01-15 11:00'))
    expect(resizeSpan(meeting, 'start', time(15, at(12)), january, narrow)).toEqual(timedSpan('2026-01-15 09:30', '2026-01-15 10:00'))
  })

  it('keeps at least one day of an all-day event', () => {
    const trip = allDay('2026-01-12', '2026-01-15')
    expect(resizeSpan(trip, 'end', day(18), null, limits)).toEqual(allDay('2026-01-12', '2026-01-19'))
    expect(resizeSpan(trip, 'end', day(10), null, limits)).toEqual(allDay('2026-01-12', '2026-01-13'))
    expect(resizeSpan(trip, 'start', day(20), null, limits)).toEqual(allDay('2026-01-14', '2026-01-15'))
  })
})

describe('creating', () => {
  it('covers every touched slot, in both directions', () => {
    const expected = timedSpan('2026-01-15 09:00', '2026-01-15 10:15')
    expect(createSpan(time(15, at(9, 5)), time(15, at(10, 1)), january, limits)).toEqual(expected)
    expect(createSpan(time(15, at(10, 1)), time(15, at(9, 5)), january, limits)).toEqual(expected)
  })

  it('can end at midnight', () => {
    expect(createSpan(time(15, at(23)), time(15, at(24)), january, limits)).toEqual(timedSpan('2026-01-15 23:00', '2026-01-16 00:00'))
  })

  it('covers whole days in month view', () => {
    expect(createSpan(day(17), day(15), null, limits)).toEqual(allDay('2026-01-15', '2026-01-18'))
  })
})

it('creates a whole slot inside a skipped hour, after the gap', () => {
  const spring = scaleOf('2026-03-08', '2026-03-15')
  expect(createSpan(time(8, at(2, 40), '03'), time(8, at(2, 40), '03'), spring, limits)).toEqual(
    timedSpan('2026-03-08 03:00', '2026-03-08 03:15'),
  )
})

describe('keyboard steps', () => {
  it('moves to the next slot line', () => {
    const uneven = timedSpan('2026-01-15 09:07', '2026-01-15 09:50')
    expect(nudgeStart(uneven, 1, limits)).toEqual(timedSpan('2026-01-15 09:15', '2026-01-15 09:58'))
    expect(nudgeStart(uneven, -1, limits)).toEqual(timedSpan('2026-01-15 09:00', '2026-01-15 09:43'))
  })

  it('resizes the end within its limits', () => {
    expect(nudgeEnd(meeting, 1, limits)).toEqual(timedSpan('2026-01-15 09:00', '2026-01-15 10:15'))
    const shortest = timedSpan('2026-01-15 09:00', '2026-01-15 09:15')
    expect(nudgeEnd(shortest, -1, limits)).toEqual(shortest)
    const oneDay = allDay('2026-01-12', '2026-01-13')
    expect(nudgeEnd(oneDay, 1, limits)).toEqual(allDay('2026-01-12', '2026-01-14'))
    expect(nudgeEnd(oneDay, -1, limits)).toBe(oneDay)
  })
})

it('compares spans by time, not by text', () => {
  expect(isSameSpan(meeting, { ...meeting, start: '2026-01-15T09:00:00-06:00' })).toBe(true)
  expect(isSameSpan(meeting, allDay('2026-01-15', '2026-01-16'))).toBe(false)
})

it('scrolls faster closer to an edge, and not in the middle', () => {
  expect(autoScrollStep(300, 0, 600)).toBe(0)
  expect(autoScrollStep(40, 0, 600)).toBeGreaterThan(autoScrollStep(5, 0, 600))
  expect(autoScrollStep(599, 0, 600)).toBe(16)
  expect(autoScrollStep(-500, 0, 600)).toBe(-16)
})
