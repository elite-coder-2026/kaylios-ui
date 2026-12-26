import type { Resource } from '../EventCalendar.types'
import type { EventFormats } from './formats'
import type { ScheduleConflict } from './scheduleConflicts'

/** Such as "Interview, Tuesday, December 15, 2026, 11:00 AM – 12:00 PM (Ana Silva, Room 1)". */
export const describeConflict = (
  { booking, resourceIds, attendeeIds }: ScheduleConflict,
  resources: readonly Resource[],
  formats: EventFormats,
): string => {
  const people = booking.attendees?.filter(({ id }) => attendeeIds.includes(id)).map(({ name }) => name) ?? []
  const rooms = resourceIds.map((id) => resources.find((resource) => resource.id === id)?.name ?? id)
  return `${booking.title}, ${formats.full(booking.span)} (${[...people, ...rooms].join(', ')})`
}
