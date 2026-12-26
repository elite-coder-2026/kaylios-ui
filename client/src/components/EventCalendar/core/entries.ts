import type { CalendarDate, EventId, Occurrence } from '../EventCalendar.types'
import { findConflicts } from './conflicts'
import { eventDates, eventInstants } from './eventSpans'
import type { Span } from './ranges'
import type { EpochMs } from './zonedTime'

/** An occurrence with everything the views need to place it. */
export interface CalendarEntry<TMeta = unknown> {
  occurrence: Occurrence<TMeta>
  instants: Span<EpochMs>
  dates: Span<CalendarDate>
  hasConflict: boolean
  isPending: boolean
}

const compareText = (a: string, b: string): number => (a === b ? 0 : a < b ? -1 : 1)

/** By first date, with all-day events before timed ones, then by time, then longest first. */
const compareEntries = (a: CalendarEntry, b: CalendarEntry): number =>
  compareText(a.dates.start, b.dates.start) ||
  compareText(a.occurrence.event.kind, b.occurrence.event.kind) ||
  a.instants.start - b.instants.start ||
  b.instants.end - a.instants.end ||
  compareText(a.occurrence.key, b.occurrence.key)

export const createEntries = <TMeta>(
  occurrences: readonly Occurrence<TMeta>[],
  timeZone: string,
  /** The ids of events that are being saved. */
  pendingIds: ReadonlySet<EventId>,
): CalendarEntry<TMeta>[] => {
  const placed = occurrences.map((occurrence) => ({
    occurrence,
    instants: eventInstants(occurrence.event, timeZone),
    dates: eventDates(occurrence.event, timeZone),
  }))
  const conflicts = findConflicts(
    placed.map(({ occurrence: { key, event }, instants }) => ({
      key,
      ...instants,
      resourceIds: event.resourceIds,
      attendees: event.attendees,
    })),
  )
  return placed
    .map((entry) => ({
      ...entry,
      hasConflict: conflicts.has(entry.occurrence.key),
      isPending: pendingIds.has(entry.occurrence.source.id),
    }))
    .sort(compareEntries)
}
