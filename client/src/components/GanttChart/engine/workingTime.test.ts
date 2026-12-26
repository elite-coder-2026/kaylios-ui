import { DateTime } from 'luxon'
import { describe, expect, it } from 'vitest'
import { createRandom } from '../../EventCalendar/core/testRandom'
import type { CompiledCalendar } from './calendar.ts'
import { MINUTE_MS, toIsoInstant } from './instant.ts'
import { at, compiled, everyDay, officeCalendar, OFFICE_HOURS } from './testCalendars.ts'
import { inCase } from './testCase.ts'
import type { WorkCalendar, WorkInterval } from './types.ts'
import {
  addWorkingMinutes,
  nextWorkingMinute,
  previousWorkingEnd,
  subtractWorkingMinutes,
  workingMinutesBetween,
} from './workingTime.ts'

const DAY = 480
const office = compiled(officeCalendar())

const add = (calendar: CompiledCalendar, start: string, minutes: number): string =>
  toIsoInstant(addWorkingMinutes(calendar, at(start), minutes))
const subtract = (calendar: CompiledCalendar, end: string, minutes: number): string =>
  toIsoInstant(subtractWorkingMinutes(calendar, at(end), minutes))
const between = (calendar: CompiledCalendar, from: string, to: string): number =>
  workingMinutesBetween(calendar, at(from), at(to))

// 2026-03-02 is a Monday.
describe('working hours', () => {
  it('ends at the close of a day, not at the opening of the next', () => {
    expect(add(office, '2026-03-06T09:00:00Z', DAY)).toBe('2026-03-06T17:00:00.000Z')
    expect(add(office, '2026-03-06T09:00:00Z', DAY + 1)).toBe('2026-03-09T09:01:00.000Z')
  })

  it('starts at the opening of a day, not at the close of the one before', () => {
    expect(subtract(office, '2026-03-09T17:00:00Z', DAY)).toBe('2026-03-09T09:00:00.000Z')
    expect(subtract(office, '2026-03-09T17:00:00Z', DAY + 1)).toBe('2026-03-06T16:59:00.000Z')
  })

  it.each([
    ['the close on Friday', '2026-03-06T17:00:00Z', '2026-03-09T09:00:00.000Z', '2026-03-06T17:00:00.000Z'],
    ['the weekend', '2026-03-07T12:00:00Z', '2026-03-09T09:00:00.000Z', '2026-03-06T17:00:00.000Z'],
    ['the opening on Monday', '2026-03-09T09:00:00Z', '2026-03-09T09:00:00.000Z', '2026-03-06T17:00:00.000Z'],
    ['the middle of a day', '2026-03-09T11:30:00Z', '2026-03-09T11:30:00.000Z', '2026-03-09T11:30:00.000Z'],
  ])('finds the next start and previous end from %s', (_name, instant, start, end) => {
    expect(toIsoInstant(nextWorkingMinute(office, at(instant)))).toBe(start)
    expect(toIsoInstant(previousWorkingEnd(office, at(instant)))).toBe(end)
  })

  it('counts from the next opening when it starts outside working time', () => {
    expect(add(office, '2026-03-07T12:00:00Z', 60)).toBe('2026-03-09T10:00:00.000Z')
    expect(subtract(office, '2026-03-07T12:00:00Z', 60)).toBe('2026-03-06T16:00:00.000Z')
  })

  it('leaves the instant alone when adding nothing', () => {
    expect(add(office, '2026-03-07T12:00:00Z', 0)).toBe('2026-03-07T12:00:00.000Z')
  })

  it('treats a negative amount as the opposite operation', () => {
    expect(add(office, '2026-03-09T10:00:00Z', -120)).toBe(subtract(office, '2026-03-09T10:00:00Z', 120))
    expect(subtract(office, '2026-03-06T16:00:00Z', -120)).toBe(add(office, '2026-03-06T16:00:00Z', 120))
  })

  it('measures in both directions', () => {
    expect(between(office, '2026-03-06T16:00:00Z', '2026-03-09T10:00:00Z')).toBe(120)
    expect(between(office, '2026-03-09T10:00:00Z', '2026-03-06T16:00:00Z')).toBe(-120)
    expect(between(office, '2026-03-06T17:00:00Z', '2026-03-09T09:00:00Z')).toBe(0)
  })

  it('handles spans of many years', () => {
    // 2024 to 2033 has 2,609 weekdays.
    const weekdays = Array.from({ length: 3653 }, (_, day) => new Date(Date.UTC(2024, 0, 1 + day)).getUTCDay())
      .filter((weekday) => weekday !== 0 && weekday !== 6).length
    expect(between(office, '2024-01-01T00:00:00Z', '2034-01-01T00:00:00Z')).toBe(weekdays * DAY)
    expect(add(office, '2024-01-01T09:00:00Z', weekdays * DAY)).toBe('2033-12-30T17:00:00.000Z')
    expect(subtract(office, '2033-12-30T17:00:00Z', weekdays * DAY)).toBe('2024-01-01T09:00:00.000Z')
  })

  it('gives the same answers whatever was asked before', () => {
    const used = compiled(officeCalendar())
    add(used, '2050-01-03T09:00:00Z', DAY)
    subtract(used, '1990-01-03T09:00:00Z', DAY)
    expect(add(used, '2026-03-06T09:00:00Z', DAY + 1)).toBe('2026-03-09T09:01:00.000Z')
  })
})

describe('holidays and split shifts', () => {
  it('skips holidays and uses special working days', () => {
    const calendar = compiled(
      officeCalendar({
        exceptions: [
          { date: '2026-03-03', intervals: [] },
          { date: '2026-03-07', intervals: [{ start: '10:00', end: '12:00' }] },
        ],
      }),
    )
    expect(add(calendar, '2026-03-02T09:00:00Z', DAY + 60)).toBe('2026-03-04T10:00:00.000Z')
    expect(add(calendar, '2026-03-06T09:00:00Z', DAY + 180)).toBe('2026-03-09T10:00:00.000Z')
    expect(between(calendar, '2026-03-02T00:00:00Z', '2026-03-09T00:00:00Z')).toBe(4 * DAY + 120)
  })

  const split = compiled(
    officeCalendar({ week: everyDay([{ start: '13:00', end: '17:00' }, { start: '08:00', end: '12:00' }]) }),
  )

  it('pauses over the break of a split shift, whatever order it is given in', () => {
    expect(add(split, '2026-03-02T08:00:00Z', 240)).toBe('2026-03-02T12:00:00.000Z')
    expect(add(split, '2026-03-02T08:00:00Z', 241)).toBe('2026-03-02T13:01:00.000Z')
    expect(toIsoInstant(nextWorkingMinute(split, at('2026-03-02T12:00:00Z')))).toBe('2026-03-02T13:00:00.000Z')
  })

  it('runs through midnight when a night shift is split in two', () => {
    const night = compiled(
      officeCalendar({ week: everyDay([{ start: '00:00', end: '06:00' }, { start: '22:00', end: '24:00' }]) }),
    )
    expect(add(night, '2026-03-02T22:00:00Z', DAY)).toBe('2026-03-03T06:00:00.000Z')
    expect(toIsoInstant(nextWorkingMinute(night, at('2026-03-03T00:00:00Z')))).toBe('2026-03-03T00:00:00.000Z')
    expect(toIsoInstant(previousWorkingEnd(night, at('2026-03-03T00:00:00Z')))).toBe('2026-03-03T00:00:00.000Z')
  })
})

describe('time zones', () => {
  const daily = (timeZone: string, start: string, end: string): CompiledCalendar =>
    compiled(officeCalendar({ timeZone, week: everyDay([{ start, end }]) }))

  it('keeps local hours across both clock changes', () => {
    const chicago = daily('America/Chicago', '09:00', '17:00')
    expect(add(chicago, '2026-03-07T15:00:00Z', DAY + 1)).toBe('2026-03-08T14:01:00.000Z')
    expect(add(chicago, '2026-10-31T14:00:00Z', DAY + 1)).toBe('2026-11-01T15:01:00.000Z')
  })

  it('makes a shift shorter or longer by the hour that is skipped or repeated', () => {
    const chicago = daily('America/Chicago', '00:00', '04:00')
    expect(between(chicago, '2026-03-08T00:00:00-06:00', '2026-03-09T00:00:00-05:00')).toBe(180)
    expect(between(chicago, '2026-11-01T00:00:00-05:00', '2026-11-02T00:00:00-06:00')).toBe(300)
    expect(add(chicago, '2026-03-08T01:30:00-06:00', 60)).toBe(new Date('2026-03-08T03:30:00-05:00').toISOString())
  })

  it('drops working time inside a skipped hour without touching the next interval', () => {
    const chicago = compiled(
      officeCalendar({
        timeZone: 'America/Chicago',
        week: everyDay([{ start: '02:00', end: '02:30' }, { start: '03:00', end: '04:00' }]),
      }),
    )
    expect(between(chicago, '2026-03-08T00:00:00-06:00', '2026-03-09T00:00:00-05:00')).toBe(60)
    expect(between(chicago, '2026-03-09T00:00:00-05:00', '2026-03-10T00:00:00-05:00')).toBe(90)
  })

  it('starts at the first of two repeated times', () => {
    const chicago = daily('America/Chicago', '01:30', '03:00')
    expect(toIsoInstant(nextWorkingMinute(chicago, at('2026-11-01T00:00:00-05:00')))).toBe('2026-11-01T06:30:00.000Z')
  })

  it('handles a half-hour clock change', () => {
    const lordHowe = daily('Australia/Lord_Howe', '00:00', '06:00')
    expect(between(lordHowe, '2026-10-03T13:30:00Z', '2026-10-04T12:00:00Z')).toBe(330)
    expect(between(lordHowe, '2026-04-04T13:00:00Z', '2026-04-05T12:00:00Z')).toBe(390)
  })

  it('handles a half-hour offset', () => {
    const kolkata = daily('Asia/Kolkata', '09:00', '17:00')
    expect(add(kolkata, '2026-03-02T03:30:00Z', DAY)).toBe('2026-03-02T11:30:00.000Z')
  })

  it('handles a date that a zone skipped entirely', () => {
    const apia = daily('Pacific/Apia', '09:00', '17:00')
    // Samoa went from December 29 straight to December 31, 2011.
    expect(add(apia, '2011-12-29T09:00:00-10:00', DAY + 60)).toBe(new Date('2011-12-31T10:00:00+14:00').toISOString())
  })
})

describe('limits', () => {
  const start = at('2026-03-02T09:00:00Z')

  it('stops with an error instead of searching forever', () => {
    expect(() => addWorkingMinutes(office, start, 1e12)).toThrow(RangeError)
    expect(() => subtractWorkingMinutes(office, start, 1e12)).toThrow(RangeError)
    expect(() => addWorkingMinutes(office, start, Number.POSITIVE_INFINITY)).toThrow(RangeError)
    expect(() => addWorkingMinutes(office, start, Number.NaN)).toThrow(RangeError)
    expect(() => nextWorkingMinute(office, Number.NaN)).toThrow(RangeError)
    expect(() => nextWorkingMinute(office, at('2200-01-01T00:00:00Z'))).toThrow(RangeError)
  })

  it('still works after such an error', () => {
    expect(() => addWorkingMinutes(office, start, 1e12)).toThrow(RangeError)
    expect(add(office, '2026-03-06T09:00:00Z', DAY)).toBe('2026-03-06T17:00:00.000Z')
  })
})

describe('random calendars', () => {
  const STEP = 15
  const WINDOW_DAYS = 24
  const random = createRandom(20_260_302)

  /** Quarter hours, but never inside the hour that may be repeated: which one is meant is tested above. */
  const randomIntervals = (): WorkInterval[] => {
    const times = new Set<number>()
    while (times.size < 2 + 2 * random(2)) {
      const minutes = random(97) * STEP
      if (minutes <= 60 || minutes >= 120) times.add(minutes)
    }
    const text = (minutes: number): string =>
      `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
    const sorted = [...times].sort((a, b) => a - b)
    return sorted.flatMap((time, index) => {
      const end = sorted[index + 1]
      return index % 2 === 0 && end !== undefined ? [{ start: text(time), end: text(end) }] : []
    })
  }

  const windows: [string, string][] = [
    ['America/Chicago', '2026-02-25T00:00:00Z'],
    ['America/Chicago', '2026-10-20T00:00:00Z'],
    ['Australia/Lord_Howe', '2026-03-25T00:00:00Z'],
    ['Australia/Lord_Howe', '2026-09-25T00:00:00Z'],
    ['Asia/Kolkata', '2026-03-01T00:00:00Z'],
  ]

  /** Whether each quarter hour is working time, found by asking what the clock on the wall says. */
  const slowAnswer = ({ timeZone, week, exceptions }: WorkCalendar, from: number): boolean[] => {
    const special = new Map(exceptions.map(({ date, intervals }) => [date, intervals]))
    const normal = new Map(Object.entries(week))
    return Array.from({ length: (WINDOW_DAYS * 1440) / STEP }, (_, index) => {
      const local = DateTime.fromMillis(from + index * STEP * MINUTE_MS, { zone: timeZone })
      const time = local.toFormat('HH:mm')
      const intervals = special.get(local.toFormat('yyyy-MM-dd')) ?? normal.get(String(local.weekday)) ?? []
      return intervals.some(({ start, end }) => start <= time && time < end)
    })
  }

  it('agrees with a slow count, and subtracting undoes adding', () => {
    let compared = 0
    for (let round = 0; round < 60; round += 1) {
      inCase(`seed 20260302, round ${round}`, () => {
        const [timeZone, windowStart] = windows[round % windows.length] ?? ['UTC', '2026-01-01T00:00:00Z']
        const from = at(windowStart)
        const day = (): WorkInterval[] => (random(4) === 0 ? [] : randomIntervals())
        const input: WorkCalendar = {
          timeZone,
          week: { 1: OFFICE_HOURS, 2: day(), 3: day(), 4: day(), 5: day(), 6: day(), 7: randomIntervals() },
          exceptions: [3, 9, 14].map((offset) => ({
            date: new Date(from + offset * 1440 * MINUTE_MS).toISOString().slice(0, 10),
            intervals: day(),
          })),
        }
        const calendar = compiled(input)
        const isWorking = slowAnswer(input, from)
        const instantOf = (index: number): number => from + index * STEP * MINUTE_MS

        for (let attempt = 0; attempt < 10; attempt += 1) {
          const startIndex = random(isWorking.length / 2)
          const workingAfter = isWorking.flatMap((working, index) => (working && index >= startIndex ? [index] : []))
          const steps = 1 + random(workingAfter.length)
          const minutes = steps * STEP
          const firstStep = workingAfter[0] ?? 0
          const lastStep = workingAfter[steps - 1] ?? 0
          const start = nextWorkingMinute(calendar, instantOf(startIndex))
          const end = addWorkingMinutes(calendar, instantOf(startIndex), minutes)

          expect(toIsoInstant(start)).toBe(toIsoInstant(instantOf(firstStep)))
          expect(toIsoInstant(end)).toBe(toIsoInstant(instantOf(lastStep + 1)))
          expect(subtractWorkingMinutes(calendar, end, minutes)).toBe(start)
          expect(addWorkingMinutes(calendar, start, minutes)).toBe(end)
          expect(workingMinutesBetween(calendar, start, end)).toBe(minutes)
          compared += 1
        }
      })
    }
    expect(compared).toBe(600)
  })
})
