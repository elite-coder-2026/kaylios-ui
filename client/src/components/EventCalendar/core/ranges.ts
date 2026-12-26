import { addDays, addMonths, monthOf, nightsBetween, startOfWeek } from '../../date-range-picker/calendarModel'
import type { CalendarDate, CalendarRange, CalendarView, Weekday } from '../EventCalendar.types'
import { startOfDay, toIsoInstant } from './zonedTime'

/** Half-open: `end` is not included. Works for instants and for calendar dates. */
export interface Span<T extends number | string> {
  start: T
  end: T
}

/**
 * Spans that only touch do not overlap. An empty span counts as a point, so a zero-length event at
 * the first instant of a day still belongs to that day.
 */
export const spansOverlap = <T extends number | string>(a: Span<T>, b: Span<T>): boolean => {
  const startsInside = (inner: Span<T>, outer: Span<T>): boolean =>
    inner.start === outer.start || (inner.start > outer.start && inner.start < outer.end)
  return startsInside(a, b) || startsInside(b, a)
}

export const datesBetween = (startDate: CalendarDate, endDate: CalendarDate): CalendarDate[] =>
  Array.from({ length: Math.max(0, nightsBetween(startDate, endDate)) }, (_, index) =>
    addDays(startDate, index),
  )

interface VisibleRangeOptions {
  view: CalendarView
  date: CalendarDate
  weekStartsOn: Weekday
  timeZone: string
}

const visibleDates = ({
  view,
  date,
  weekStartsOn,
}: Omit<VisibleRangeOptions, 'timeZone'>): Pick<CalendarRange, 'startDate' | 'endDate'> => {
  switch (view) {
    case 'month': {
      const lastOfMonth = addDays(addMonths(monthOf(date), 1), -1)
      return {
        startDate: startOfWeek(monthOf(date), weekStartsOn),
        endDate: addDays(startOfWeek(lastOfMonth, weekStartsOn), 7),
      }
    }
    case 'week': {
      const startDate = startOfWeek(date, weekStartsOn)
      return { startDate, endDate: addDays(startDate, 7) }
    }
    case 'agenda':
      return { startDate: monthOf(date), endDate: addMonths(monthOf(date), 1) }
    case 'day':
    case 'resource':
      return { startDate: date, endDate: addDays(date, 1) }
  }
}

/** Month view covers whole weeks, including the days of neighboring months that fill them. */
export const visibleRange = ({ timeZone, ...options }: VisibleRangeOptions): CalendarRange => {
  const { startDate, endDate } = visibleDates(options)
  return {
    startDate,
    endDate,
    start: toIsoInstant(startOfDay(startDate, timeZone)),
    end: toIsoInstant(startOfDay(endDate, timeZone)),
  }
}

/** The range that covers some dates in a time zone. */
export const rangeOfDates = ({ start, end }: Span<CalendarDate>, timeZone: string): CalendarRange => ({
  startDate: start,
  endDate: end,
  start: toIsoInstant(startOfDay(start, timeZone)),
  end: toIsoInstant(startOfDay(end, timeZone)),
})
