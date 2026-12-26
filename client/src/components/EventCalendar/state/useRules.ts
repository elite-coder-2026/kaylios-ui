import { useMemo } from 'react'
import { conflictsWith } from '../core/conflicts'
import type { DragLimits } from '../core/dragMath'
import type { CalendarEntry } from '../core/entries'
import { eventInstants } from '../core/eventSpans'
import type { EventCalendarProps, EventId, EventSpan, Occurrence, ResourceId } from '../EventCalendar.types'

/** What a user may do to events. */
export interface Rules<TMeta> {
  limits: DragLimits
  /** False once the event is gone, and until a new event has been saved. */
  isEditable: (occurrence: Occurrence<TMeta>) => boolean
  isDeletable: (occurrence: Occurrence<TMeta>) => boolean
  canCreate: (span: EventSpan, resourceIds?: ResourceId[]) => boolean
  /** Whether the host lets an event have this time and these resources. By default it keeps its own. */
  canMove: (occurrence: Occurrence<TMeta>, span: EventSpan, resourceIds?: ResourceId[]) => boolean
  /** Why the event cannot be here, judged by what is on screen. Null when it can. */
  problemWith: (occurrence: Occurrence<TMeta> | null, span: EventSpan, resourceIds?: ResourceId[]) => string | null
}

interface Options<TMeta>
  extends Pick<
    EventCalendarProps<TMeta>,
    | 'readOnly'
    | 'allowOverlap'
    | 'minDurationMinutes'
    | 'maxDurationMinutes'
    | 'canCreate'
    | 'canChange'
    | 'onEventCreate'
    | 'onEventUpdate'
    | 'onEventDelete'
  > {
  entries: readonly CalendarEntry<TMeta>[]
  /** The ids of all events, on screen or not. */
  eventIds: ReadonlySet<EventId>
  newIds: ReadonlySet<EventId>
  timeZone: string
  slotMinutes: number
}

export const NOT_ALLOWED = 'Not allowed here.'

export const useRules = <TMeta>({
  entries,
  eventIds,
  newIds,
  timeZone,
  slotMinutes,
  readOnly = false,
  allowOverlap = true,
  minDurationMinutes = slotMinutes,
  maxDurationMinutes = Number.POSITIVE_INFINITY,
  canCreate,
  canChange,
  onEventCreate,
  onEventUpdate,
  onEventDelete,
}: Options<TMeta>): Rules<TMeta> =>
  useMemo(() => {
    const canTouch: Rules<TMeta>['canMove'] = ({ event, source }, span, resourceIds = event.resourceIds ?? []) =>
      !readOnly &&
      !event.readOnly &&
      eventIds.has(source.id) &&
      !newIds.has(source.id) &&
      (canChange?.(event, span, resourceIds) ?? true)
    const canMove: Rules<TMeta>['canMove'] = (occurrence, span, resourceIds) =>
      onEventUpdate !== undefined && canTouch(occurrence, span, resourceIds)
    const mayCreate: Rules<TMeta>['canCreate'] = (span, resourceIds = []) =>
      !readOnly && onEventCreate !== undefined && (canCreate?.(span, resourceIds) ?? true)
    const bookings = entries.map(({ occurrence: { key, event }, instants }) => ({
      key,
      ...instants,
      title: event.title,
      resourceIds: event.resourceIds,
      attendees: event.attendees,
    }))
    return {
      limits: {
        timeZone,
        slotMinutes,
        minMinutes: minDurationMinutes,
        maxMinutes: Math.max(minDurationMinutes, maxDurationMinutes),
      },
      isEditable: (occurrence) => canMove(occurrence, occurrence.event),
      isDeletable: (occurrence) => onEventDelete !== undefined && canTouch(occurrence, occurrence.event),
      canCreate: mayCreate,
      canMove,
      problemWith: (occurrence, span, resourceIds = occurrence?.event.resourceIds) => {
        if (!(occurrence ? canMove(occurrence, span, resourceIds) : mayCreate(span, resourceIds))) return NOT_ALLOWED
        if (allowOverlap) return null
        const attendees = occurrence?.event.attendees
        const subject = { key: occurrence?.key ?? '', ...eventInstants(span, timeZone), resourceIds, attendees }
        const [first] = conflictsWith(subject, bookings)
        return first ? `Overlaps with ${first.booking.title}.` : null
      },
    }
  }, [
    entries,
    eventIds,
    newIds,
    timeZone,
    slotMinutes,
    readOnly,
    allowOverlap,
    minDurationMinutes,
    maxDurationMinutes,
    canCreate,
    canChange,
    onEventCreate,
    onEventUpdate,
    onEventDelete,
  ])
