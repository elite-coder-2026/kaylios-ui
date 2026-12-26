import { addDays } from '../../date-range-picker/calendarModel'
import { describe, expect, it } from 'vitest'
import type { RecurrenceEnd, RecurrenceRule, Weekday } from '../EventCalendar.types'
import { finalDate, firstMatchingDate, isSeriesDate, seriesDates } from './recurrenceRule'
import { createRandom } from './testRandom'

const NEVER: RecurrenceEnd = { type: 'never' }
const list = (rule: RecurrenceRule, startDate: string, from: string, to: string): string[] =>
  seriesDates({ rule, startDate, finalDate: finalDate(rule, startDate) }, from, to)

const daily = (interval = 1, end: RecurrenceEnd = NEVER): RecurrenceRule => ({ frequency: 'daily', interval, end })
const weekly = (weekdays: Weekday[], interval = 1, end: RecurrenceEnd = NEVER): RecurrenceRule => ({
  frequency: 'weekly',
  weekdays,
  interval,
  end,
})
const onDay = (day: number, interval = 1, end: RecurrenceEnd = NEVER): RecurrenceRule => ({
  frequency: 'monthly',
  on: { type: 'dayOfMonth', day },
  interval,
  end,
})
const onWeekday = (ordinal: 1 | 2 | 3 | 4 | 5 | 'last', weekday: Weekday, end: RecurrenceEnd = NEVER): RecurrenceRule => ({
  frequency: 'monthly',
  on: { type: 'weekday', ordinal, weekday },
  interval: 1,
  end,
})
const yearly = (interval = 1, end: RecurrenceEnd = NEVER): RecurrenceRule => ({ frequency: 'yearly', interval, end })

describe('seriesDates', () => {
  it('repeats by days', () => {
    expect(list(daily(), '2026-02-27', '2026-02-01', '2026-03-03')).toEqual([
      '2026-02-27', '2026-02-28', '2026-03-01', '2026-03-02',
    ])
    expect(list(daily(3), '2026-01-01', '2026-01-05', '2026-01-14')).toEqual(['2026-01-07', '2026-01-10', '2026-01-13'])
  })

  it('repeats by weekdays, in order and without duplicates', () => {
    expect(list(weekly([5, 1, 1, 3]), '2026-01-06', '2026-01-01', '2026-01-14')).toEqual([
      '2026-01-07', '2026-01-09', '2026-01-12',
    ])
  })

  it('counts weeks from Monday when skipping weeks', () => {
    // 2026-01-07 is a Wednesday, and its week ends on Sunday 2026-01-11.
    expect(list(weekly([0, 1], 2), '2026-01-07', '2026-01-01', '2026-02-01')).toEqual([
      '2026-01-11', '2026-01-19', '2026-01-25',
    ])
  })

  it('skips months without a 31st', () => {
    expect(list(onDay(31), '2026-01-31', '2026-01-01', '2026-09-01')).toEqual([
      '2026-01-31', '2026-03-31', '2026-05-31', '2026-07-31', '2026-08-31',
    ])
  })

  it('repeats by month interval', () => {
    expect(list(onDay(15, 5), '2025-10-15', '2026-01-01', '2027-01-01')).toEqual(['2026-03-15', '2026-08-15'])
  })

  it('repeats on the nth or last weekday', () => {
    expect(list(onWeekday(2, 2), '2026-01-01', '2026-01-01', '2026-04-01')).toEqual([
      '2026-01-13', '2026-02-10', '2026-03-10',
    ])
    expect(list(onWeekday('last', 5), '2026-01-01', '2026-01-01', '2026-04-01')).toEqual([
      '2026-01-30', '2026-02-27', '2026-03-27',
    ])
    expect(list(onWeekday(5, 5), '2026-01-01', '2026-01-01', '2026-06-01')).toEqual(['2026-01-30', '2026-05-29'])
  })

  it('repeats by years, and on leap days only in leap years', () => {
    expect(list(yearly(2), '2026-07-04', '2026-01-01', '2031-01-01')).toEqual(['2026-07-04', '2028-07-04', '2030-07-04'])
    expect(list(yearly(), '2024-02-29', '2024-01-01', '2033-01-01')).toEqual(['2024-02-29', '2028-02-29', '2032-02-29'])
    expect(list(yearly(), '2096-02-29', '2096-01-01', '2105-01-01')).toEqual(['2096-02-29', '2104-02-29'])
  })

  it('includes the until date', () => {
    expect(list(daily(1, { type: 'until', date: '2026-01-03' }), '2026-01-01', '2026-01-01', '2026-02-01')).toEqual([
      '2026-01-01', '2026-01-02', '2026-01-03',
    ])
    expect(list(daily(1, { type: 'until', date: '2025-12-01' }), '2026-01-01', '2025-01-01', '2027-01-01')).toEqual([])
  })

  it('counts only days that exist', () => {
    expect(finalDate(onDay(31, 1, { type: 'count', count: 3 }), '2026-01-31')).toBe('2026-05-31')
    expect(finalDate(yearly(1, { type: 'count', count: 3 }), '2024-02-29')).toBe('2032-02-29')
  })

  it('stops for a rule that never matches', () => {
    const rule = onDay(31, 12, { type: 'count', count: 2 })
    expect(firstMatchingDate(rule, '2026-02-01')).toBeNull()
    expect(list(rule, '2026-02-01', '2026-01-01', '2100-01-01')).toEqual([])
  })

  it('reaches a far range of an endless series without visiting the years between', () => {
    const start = performance.now()
    expect(list(daily(), '0001-01-01', '9000-01-01', '9000-01-03')).toHaveLength(2)
    expect(performance.now() - start).toBeLessThan(1000)
  })

  it('survives extreme rules', () => {
    expect(list(daily(9999, { type: 'count', count: Number.MAX_SAFE_INTEGER }), '2026-01-01', '2026-01-01', '2026-01-02')).toEqual(['2026-01-01'])
    expect(list(weekly([1], 9999, { type: 'count', count: Number.MAX_SAFE_INTEGER }), '2026-01-05', '2026-01-05', '2026-01-06')).toEqual(['2026-01-05'])
    expect(list(yearly(9999), '2026-01-01', '2026-01-01', '9999-12-31')).toEqual(['2026-01-01'])
  })
})

/** A second, direct reading of the rules: test every day, one by one. */
const matchesDay = (rule: RecurrenceRule, startDate: string, date: string): boolean => {
  const start = new Date(startDate)
  const day = new Date(date)
  const days = (day.getTime() - start.getTime()) / 86_400_000
  const months = (day.getUTCFullYear() - start.getUTCFullYear()) * 12 + day.getUTCMonth() - start.getUTCMonth()
  switch (rule.frequency) {
    case 'daily':
      return days % rule.interval === 0
    case 'weekly': {
      const weeks = Math.floor((days + ((start.getUTCDay() + 6) % 7)) / 7)
      return weeks % rule.interval === 0 && rule.weekdays.some((weekday) => weekday === day.getUTCDay())
    }
    case 'monthly': {
      if (months % rule.interval !== 0) return false
      const { on } = rule
      if (on.type === 'dayOfMonth') return day.getUTCDate() === on.day
      if (day.getUTCDay() !== on.weekday) return false
      const isLast = new Date(addDays(date, 7)).getUTCMonth() !== day.getUTCMonth()
      return on.ordinal === 'last' ? isLast : Math.ceil(day.getUTCDate() / 7) === on.ordinal
    }
    case 'yearly':
      return months % (12 * rule.interval) === 0 && day.getUTCDate() === start.getUTCDate()
  }
}

describe('against a day-by-day check', () => {
  const random = createRandom(23)
  const pickRule = (): RecurrenceRule => {
    const interval = 1 + random(4)
    const weekday = ([0, 1, 2, 3, 4, 5, 6] as const)[random(7)] ?? 0
    const ordinal = ([1, 2, 3, 4, 5, 'last'] as const)[random(6)] ?? 1
    const second = ([0, 1, 2, 3, 4, 5, 6] as const)[random(7)] ?? 0
    const end: RecurrenceEnd = NEVER
    return (
      [
        daily(interval),
        weekly([weekday, second], interval),
        onDay(1 + random(31), interval),
        { ...onWeekday(ordinal, weekday), interval, end },
        yearly(interval),
      ][random(5)] ?? daily()
    )
  }

  it('lists the same dates for every kind of rule and end', () => {
    for (let round = 0; round < 300; round += 1) {
      const rule = pickRule()
      const startDate = addDays('2023-01-01', random(1500))
      const expected: string[] = []
      for (let offset = 0; offset < 3000; offset += 1) {
        const date = addDays(startDate, offset)
        if (matchesDay(rule, startDate, date)) expected.push(date)
      }
      const horizon = addDays(startDate, 3000)
      expect(list(rule, startDate, '2000-01-01', horizon), JSON.stringify({ rule, startDate })).toEqual(expected)

      const from = addDays(startDate, random(1500))
      const to = addDays(from, 1 + random(400))
      expect(list(rule, startDate, from, to)).toEqual(expected.filter((date) => date >= from && date < to))

      const count = 1 + random(Math.max(1, expected.length - 1))
      if (expected.length > 0) {
        const counted: RecurrenceRule = { ...rule, end: { type: 'count', count } }
        expect(list(counted, startDate, '2000-01-01', horizon)).toEqual(expected.slice(0, count))
        const last = expected[count - 1] ?? ''
        const series = { rule: counted, startDate, finalDate: finalDate(counted, startDate) }
        expect(isSeriesDate(series, last)).toBe(true)
        expect(isSeriesDate(series, addDays(last, 1))).toBe(false)
      }
    }
  })
})
