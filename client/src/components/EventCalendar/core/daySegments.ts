import type { CalendarDate } from '../EventCalendar.types'
import type { CalendarEntry } from './entries'
import { spansOverlap } from './ranges'
import { dayBounds } from './zonedTime'
import type { EpochMs } from './zonedTime'

/** The part of a timed event that falls on one day. */
export interface DaySegment<TMeta = unknown> {
  entry: CalendarEntry<TMeta>
  start: EpochMs
  end: EpochMs
  /** Whether this segment holds the event's true start and end. Only those can be resized. */
  isStart: boolean
  isEnd: boolean
}

export const segmentsOfDay = <TMeta>(
  entries: readonly CalendarEntry<TMeta>[],
  date: CalendarDate,
  timeZone: string,
): DaySegment<TMeta>[] => {
  const day = dayBounds(date, timeZone)
  return entries
    .filter(({ occurrence, instants }) => occurrence.event.kind === 'timed' && spansOverlap(instants, day))
    .map((entry) => ({
      entry,
      start: Math.max(entry.instants.start, day.start),
      end: Math.min(entry.instants.end, day.end),
      isStart: entry.instants.start >= day.start,
      isEnd: entry.instants.end <= day.end,
    }))
}
