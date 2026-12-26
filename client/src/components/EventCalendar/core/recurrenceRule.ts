import {
  addDays,
  addMonths,
  monthOf,
  nightsBetween,
  parseIso,
  startOfWeek,
} from '../../date-range-picker/calendarModel'
import type { CalendarDate, MonthlyRule, RecurrenceRule } from '../EventCalendar.types'

/**
 * Recurrence on calendar dates alone. Time of day and time zones are applied in `recurrence.ts`.
 * A rule is divided into periods of `interval` days, weeks, months or years, numbered from 0.
 */

/** Searches end before this date, which is also where date arithmetic stops. */
const LAST_DATE = '9999-12-31'
const MONDAY = 1
/** The Gregorian calendar repeats after 400 years, so a rule with no match by then has none. */
const CYCLE_PERIODS = 4800
const MAX_DAYS = 4_000_000

const weekdayOf = (date: CalendarDate): number => new Date(date).getUTCDay()
const monthNumber = (date: CalendarDate): number =>
  Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1
const yearStart = (date: CalendarDate): CalendarDate => `${date.slice(0, 4)}-01-01`

export const monthsBetween = (from: CalendarDate, to: CalendarDate): number =>
  monthNumber(to) - monthNumber(from)

/** The one date in a month that matches, or null when the month lacks it. */
export const dateInMonth = (month: CalendarDate, on: MonthlyRule): CalendarDate | null => {
  const withDay = (day: number): CalendarDate | null =>
    parseIso(`${month.slice(0, 8)}${String(day).padStart(2, '0')}`)
  if (on.type === 'dayOfMonth') return withDay(on.day)
  if (on.ordinal === 'last') {
    const last = addDays(addMonths(monthOf(month), 1), -1)
    return addDays(last, -((weekdayOf(last) - on.weekday + 7) % 7))
  }
  const lead = (on.weekday - weekdayOf(monthOf(month)) + 7) % 7
  return withDay(1 + lead + (on.ordinal - 1) * 7)
}

/** The same month and day in another year, or null for February 29 outside leap years. */
export const dateInYear = (year: CalendarDate, date: CalendarDate): CalendarDate | null =>
  parseIso(`${year.slice(0, 4)}${date.slice(4)}`)

const periodStart = (rule: RecurrenceRule, startDate: CalendarDate, index: number): CalendarDate => {
  const steps = index * rule.interval
  switch (rule.frequency) {
    case 'daily':
      return addDays(startDate, steps)
    case 'weekly':
      return addDays(startOfWeek(startDate, MONDAY), steps * 7)
    case 'monthly':
      return addMonths(monthOf(startDate), steps)
    case 'yearly':
      return addMonths(yearStart(startDate), steps * 12)
  }
}

const periodIndexOf = (rule: RecurrenceRule, startDate: CalendarDate, date: CalendarDate): number => {
  const unitsBetween = (): number => {
    switch (rule.frequency) {
      case 'daily':
        return nightsBetween(startDate, date)
      case 'weekly':
        return Math.floor(nightsBetween(startOfWeek(startDate, MONDAY), date) / 7)
      case 'monthly':
        return monthsBetween(startDate, date)
      case 'yearly':
        return Math.floor(monthsBetween(yearStart(startDate), date) / 12)
    }
  }
  return Math.max(0, Math.floor(unitsBetween() / rule.interval))
}

const datesInPeriod = (
  rule: RecurrenceRule,
  startDate: CalendarDate,
  period: CalendarDate,
): CalendarDate[] => {
  const candidates = (): (CalendarDate | null)[] => {
    switch (rule.frequency) {
      case 'daily':
        return [period]
      case 'weekly':
        return [...new Set(rule.weekdays.map((weekday) => (weekday - MONDAY + 7) % 7))]
          .sort((a, b) => a - b)
          .map((offset) => addDays(period, offset))
      case 'monthly':
        return [dateInMonth(period, rule.on)]
      case 'yearly':
        return [dateInYear(period, startDate)]
    }
  }
  return candidates().flatMap((date) => (date !== null && date >= startDate ? [date] : []))
}

/** Matching dates from `from` up to but not including `to`, ignoring the rule's end. */
const matchingDates = (
  rule: RecurrenceRule,
  startDate: CalendarDate,
  from: CalendarDate,
  to: CalendarDate,
): CalendarDate[] => {
  const limit = to < LAST_DATE ? to : LAST_DATE
  const dates: CalendarDate[] = []
  for (let index = periodIndexOf(rule, startDate, from); ; index += 1) {
    const period = periodStart(rule, startDate, index)
    if (period >= limit) return dates
    dates.push(...datesInPeriod(rule, startDate, period).filter((date) => date >= from && date < limit))
  }
}

/** The first matching date, ignoring the rule's end, or null for a rule that never matches. */
export const firstMatchingDate = (rule: RecurrenceRule, startDate: CalendarDate): CalendarDate | null => {
  for (let index = 0; index < CYCLE_PERIODS; index += 1) {
    const period = periodStart(rule, startDate, index)
    if (period >= LAST_DATE) return null
    const date = datesInPeriod(rule, startDate, period)[0]
    if (date !== undefined) return date
  }
  return null
}

const dateOfCount = (rule: RecurrenceRule, startDate: CalendarDate, count: number): CalendarDate => {
  if (rule.frequency === 'daily') {
    return addDays(startDate, Math.min((count - 1) * rule.interval, MAX_DAYS))
  }
  if (rule.frequency === 'weekly') {
    const first = datesInPeriod(rule, startDate, periodStart(rule, startDate, 0))
    const early = first[count - 1]
    if (early !== undefined) return early
    const perWeek = new Set(rule.weekdays).size
    const rest = count - first.length - 1
    const index = Math.min(1 + Math.floor(rest / perWeek), MAX_DAYS / 7 / rule.interval)
    const dates = datesInPeriod(rule, startDate, periodStart(rule, startDate, Math.floor(index)))
    return dates[rest % perWeek] ?? LAST_DATE
  }
  // Months and leap years may be skipped, so these are counted. There are few of them.
  let last = addDays(startDate, -1)
  let found = 0
  let empty = 0
  for (let index = 0; found < count && empty < CYCLE_PERIODS; index += 1) {
    const period = periodStart(rule, startDate, index)
    if (period >= LAST_DATE) return LAST_DATE
    const date = datesInPeriod(rule, startDate, period)[0]
    if (date === undefined) {
      empty += 1
    } else {
      last = date
      found += 1
      empty = 0
    }
  }
  return last
}

/** The date after which nothing occurs, or null for an endless rule. */
export const finalDate = (rule: RecurrenceRule, startDate: CalendarDate): CalendarDate | null => {
  switch (rule.end.type) {
    case 'never':
      return null
    case 'until':
      return rule.end.date
    case 'count':
      return dateOfCount(rule, startDate, rule.end.count)
  }
}

export interface DateSeries {
  rule: RecurrenceRule
  startDate: CalendarDate
  /** From `finalDate`, which is worth computing only once. */
  finalDate: CalendarDate | null
}

/** Occurrence dates from `from` up to but not including `to`. Visits only periods in between. */
export const seriesDates = (
  { rule, startDate, finalDate: final }: DateSeries,
  from: CalendarDate,
  to: CalendarDate,
): CalendarDate[] => {
  const afterFinal = final === null ? to : addDays(final, 1)
  return matchingDates(rule, startDate, from, to < afterFinal ? to : afterFinal)
}

export const isSeriesDate = (series: DateSeries, date: CalendarDate): boolean =>
  seriesDates(series, date, addDays(date, 1)).length > 0
