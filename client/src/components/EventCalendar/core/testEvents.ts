import type {
  AllDayEvent,
  CalendarEvent,
  CalendarRange,
  Recurrence,
  RecurrenceEnd,
  TimedEvent,
} from '../EventCalendar.types'
import { createExpander } from './recurrence'
import type { RecurringEvent } from './recurrence'
import { instantToLocal, localToInstant, startOfDay, toIsoInstant } from './zonedTime'

export const CHICAGO = 'America/Chicago'
export const NEVER: RecurrenceEnd = { type: 'never' }

/** `2026-03-08 09:30` as an instant. */
export const instant = (text: string, timeZone = CHICAGO): string => {
  const [date = '', time = ''] = text.split(' ')
  const [hours = 0, minutes = 0] = time.split(':').map(Number)
  return toIsoInstant(localToInstant({ date, minutes: hours * 60 + minutes }, timeZone))
}

export const timedSpan = (start: string, end: string, timeZone = CHICAGO) => ({
  kind: 'timed' as const,
  start: instant(start, timeZone),
  end: instant(end, timeZone),
  timeZone,
})

export const timedSeries = (
  start: string,
  end: string,
  recurrence: Recurrence,
  timeZone = CHICAGO,
): TimedEvent & RecurringEvent => ({ id: 'series', title: 'Standup', ...timedSpan(start, end, timeZone), recurrence })

export const allDaySeries = (
  startDate: string,
  endDate: string,
  recurrence: Recurrence,
): AllDayEvent & RecurringEvent => ({ id: 'series', title: 'Trip', kind: 'allDay', startDate, endDate, recurrence })

export const rangeOf = (startDate: string, endDate: string, timeZone = CHICAGO): CalendarRange => ({
  startDate,
  endDate,
  start: toIsoInstant(startOfDay(startDate, timeZone)),
  end: toIsoInstant(startOfDay(endDate, timeZone)),
})

/** The start of a span as it reads on a clock in its own zone. */
export const describeStart = (event: CalendarEvent): string => {
  if (event.kind === 'allDay') return event.startDate
  const { date, minutes } = instantToLocal(Date.parse(event.start), event.timeZone)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date} ${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`
}

/** Every occurrence start in a range, in order. */
export const starts = (event: CalendarEvent, from: string, to: string): string[] =>
  createExpander()([event], rangeOf(from, to))
    .map((occurrence) => describeStart(occurrence.event))
    .sort()
