import type { CalendarDate, CalendarRange, CalendarView, EventSpan, Weekday } from '../EventCalendar.types'
import { addDays } from '../../date-range-picker/calendarModel'
import { MINUTE_MS } from './zonedTime'
import type { EpochMs } from './zonedTime'

export interface CalendarFormats {
  /** The heading for what is on screen. */
  title: (view: CalendarView, date: CalendarDate, range: CalendarRange) => string
  /** A wall-clock time, given as minutes after 00:00. */
  time: (minutes: number) => string
  /** A whole hour for the time axis, without minutes where the locale allows it. */
  hour: (minutes: number) => string
  /** A short weekday and day, for column headings. */
  dayName: (date: CalendarDate) => string
  /** A date such as "Jan 15, 2026". */
  date: (date: CalendarDate) => string
  /** The full name of a weekday. */
  weekday: (weekday: Weekday) => string
}

export const createFormats = (locale: string | undefined): CalendarFormats => {
  // Dates and wall-clock times have no zone, so they are formatted as if they were in UTC.
  const formatter = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, calendar: 'gregory', timeZone: 'UTC' })
  const month = formatter({ year: 'numeric', month: 'long' })
  const week = formatter({ year: 'numeric', month: 'short', day: 'numeric' })
  const day = formatter({ weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
  const time = formatter({ hour: 'numeric', minute: '2-digit' })
  const hour = formatter({ hour: 'numeric' })
  const dayName = formatter({ weekday: 'short', day: 'numeric' })
  const weekdayName = formatter({ weekday: 'long' })
  const usesHalfDays = hour.resolvedOptions().hour12 === true
  return {
    title: (view, date, range) => {
      switch (view) {
        case 'month':
        case 'agenda':
          return month.format(new Date(date))
        case 'week':
          return week.formatRange(new Date(range.startDate), new Date(addDays(range.endDate, -1)))
        case 'day':
        case 'resource':
          return day.format(new Date(date))
      }
    },
    time: (minutes) => time.format(new Date(minutes * MINUTE_MS)),
    // A bare "14" does not read as a time, so 24-hour locales keep the minutes.
    hour: (minutes) => (usesHalfDays ? hour : time).format(new Date(minutes * MINUTE_MS)),
    dayName: (date) => dayName.format(new Date(date)),
    date: (date) => week.format(new Date(date)),
    // January 1, 2023 was a Sunday.
    weekday: (weekday) => weekdayName.format(Date.UTC(2023, 0, 1 + weekday)),
  }
}

export interface EventFormats {
  /** The full date and time, for accessible names. */
  full: (span: EventSpan) => string
  startTime: (instant: EpochMs) => string
  timeRange: (start: EpochMs, end: EpochMs) => string
  /** A time with its zone, such as "1:00 AM CST". Tells the two rounds of a repeated hour apart. */
  zonedTime: (instant: EpochMs) => string
}

export const createEventFormats = (locale: string | undefined, timeZone: string): EventFormats => {
  const date = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' } as const
  const time = { hour: 'numeric', minute: '2-digit' } as const
  const formatter = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, calendar: 'gregory' })
  // All-day dates have no zone, so they are formatted as if they were in UTC.
  const days = formatter({ ...date, timeZone: 'UTC' })
  const dayAndTime = formatter({ ...date, ...time, timeZone })
  const clock = formatter({ ...time, timeZone })
  const zoned = formatter({ ...time, timeZone, timeZoneName: 'short' })
  return {
    full: (span) =>
      span.kind === 'allDay'
        ? `${days.formatRange(new Date(span.startDate), new Date(addDays(span.endDate, -1)))}, all day`
        : dayAndTime.formatRange(Date.parse(span.start), Date.parse(span.end)),
    startTime: (instant) => clock.format(instant),
    timeRange: (start, end) => clock.formatRange(start, end),
    zonedTime: (instant) => zoned.format(instant),
  }
}
