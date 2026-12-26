import type { Attendee, ResourceId } from '../EventCalendar.types'
import { spansOverlap } from './ranges'
import type { Span } from './ranges'
import type { EpochMs } from './zonedTime'

/** One event, or one occurrence of a recurring event, at its real time. */
export interface Booking extends Span<EpochMs> {
  key: string
  resourceIds?: readonly ResourceId[]
  attendees?: readonly Attendee[]
}

export interface Conflict<T extends Booking> {
  /** The booking in the way. */
  booking: T
  resourceIds: ResourceId[]
  attendeeIds: string[]
}

/** The people who need to be there. Someone who declined is free for other events. */
const attendeeIds = (booking: Booking): string[] =>
  booking.attendees?.filter(({ status }) => status !== 'declined').map(({ id }) => id) ?? []

const shared = (a: readonly string[], b: readonly string[]): string[] => [
  ...new Set(a.filter((id) => b.includes(id))),
]

const conflictBetween = <T extends Booking>(subject: Booking, booking: T): Conflict<T> | null => {
  if (subject.key === booking.key || !spansOverlap(subject, booking)) return null
  const conflict = {
    booking,
    resourceIds: shared(subject.resourceIds ?? [], booking.resourceIds ?? []),
    attendeeIds: shared(attendeeIds(subject), attendeeIds(booking)),
  }
  return conflict.resourceIds.length > 0 || conflict.attendeeIds.length > 0 ? conflict : null
}

const byStart = <T extends Booking>(a: Conflict<T>, b: Conflict<T>): number =>
  a.booking.start - b.booking.start

/** What stands in the way of one booking. A booking with the same key is its own earlier version. */
export const conflictsWith = <T extends Booking>(
  subject: Booking,
  bookings: readonly T[],
): Conflict<T>[] =>
  bookings
    .flatMap((booking) => conflictBetween(subject, booking) ?? [])
    .sort(byStart)

/** Every conflict, under the key of each booking involved. Keys without conflicts are absent. */
export const findConflicts = <T extends Booking>(
  bookings: readonly T[],
): ReadonlyMap<string, Conflict<T>[]> => {
  const byParticipant = new Map<string, T[]>()
  for (const booking of [...bookings].sort((a, b) => a.start - b.start)) {
    const participants = new Set([
      ...(booking.resourceIds ?? []).map((id) => `resource:${id}`),
      ...attendeeIds(booking).map((id) => `attendee:${id}`),
    ])
    for (const participant of participants) {
      const schedule = byParticipant.get(participant)
      if (schedule) schedule.push(booking)
      else byParticipant.set(participant, [booking])
    }
  }

  const found = new Map<string, Map<string, Conflict<T>>>()
  const record = (subject: T, booking: T): void => {
    const conflicts = found.get(subject.key) ?? new Map<string, Conflict<T>>()
    if (conflicts.has(booking.key)) return
    const conflict = conflictBetween(subject, booking)
    if (conflict) found.set(subject.key, conflicts.set(booking.key, conflict))
  }

  for (const schedule of byParticipant.values()) {
    let current: T[] = []
    for (const booking of schedule) {
      // Starts only increase, so a booking that has ended cannot overlap a later one.
      current = current.filter((earlier) => spansOverlap(earlier, booking))
      for (const earlier of current) {
        record(earlier, booking)
        record(booking, earlier)
      }
      current.push(booking)
    }
  }
  return new Map([...found].map(([key, conflicts]) => [key, [...conflicts.values()].sort(byStart)]))
}
