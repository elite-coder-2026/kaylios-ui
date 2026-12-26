import { addDays } from '../../date-range-picker/calendarModel'
import type { Attendee, CalendarEvent, EventId, EventSpan, OccurrenceKey, ResourceId } from '../EventCalendar.types'
import { findConflicts } from './conflicts'
import type { Booking, Conflict } from './conflicts'
import { eventDates, eventInstants } from './eventSpans'
import { rangeOfDates } from './ranges'
import { createExpander } from './recurrence'

export interface ScheduledBooking extends Booking {
  eventId: EventId
  occurrenceKey: OccurrenceKey | null
  title: string
  span: EventSpan
}

export type ScheduleConflict = Conflict<ScheduledBooking>

/** How far ahead a series is checked. An endless one cannot be checked in full. */
const HORIZON_DAYS = 366

interface Participants {
  resourceIds?: ResourceId[]
  attendees?: Attendee[]
}

const participantsOf = (event: CalendarEvent): string[] => {
  const overrides = Object.values(event.recurrence?.overrides ?? {}).map(({ details }) => details ?? {})
  return [event, ...overrides].flatMap(({ resourceIds, attendees }: Participants) => [
    ...(resourceIds ?? []).map((id) => `resource:${id}`),
    ...(attendees ?? []).map(({ id }) => `attendee:${id}`),
  ])
}

interface Options {
  /** All events, with the one in question as it would be. */
  events: readonly CalendarEvent[]
  eventId: EventId
  /** Checks one occurrence. Null checks the event, or a whole series for a year ahead. */
  occurrenceKey: OccurrenceKey | null
  /** Where the event or occurrence is, or where the series is checked from. */
  span: EventSpan
  timeZone: string
}

/** The events that need the same resource or person at the same time, in order of time. */
export const findScheduleConflicts = ({ events, eventId, occurrenceKey, span, timeZone }: Options): ScheduleConflict[] => {
  const subject = events.find(({ id }) => id === eventId)
  if (!subject) return []
  const wanted = new Set(participantsOf(subject))
  if (wanted.size === 0) return []
  const dates = eventDates(span, timeZone)
  const isSeries = subject.recurrence !== undefined && occurrenceKey === null
  const range = rangeOfDates(isSeries ? { ...dates, end: addDays(dates.start, HORIZON_DAYS) } : dates, timeZone)
  const relevant = events.filter((event) => event === subject || participantsOf(event).some((id) => wanted.has(id)))
  const bookings = createExpander()(relevant, range).map(
    ({ key, occurrenceKey: ownKey, event }): ScheduledBooking => ({
      key,
      ...eventInstants(event, timeZone),
      resourceIds: event.resourceIds,
      attendees: event.attendees,
      eventId: event.id,
      occurrenceKey: ownKey,
      title: event.title,
      span: event,
    }),
  )
  const isSubject = (booking: ScheduledBooking): boolean =>
    booking.eventId === eventId && (occurrenceKey === null || booking.occurrenceKey === occurrenceKey)
  const found = findConflicts(bookings)
  const conflicts = bookings
    .filter(isSubject)
    .flatMap(({ key }) => found.get(key) ?? [])
    .filter(({ booking }) => !isSubject(booking))
  return [...new Map(conflicts.map((conflict) => [conflict.booking.key, conflict])).values()].sort(
    (a, b) => a.booking.start - b.booking.start,
  )
}
