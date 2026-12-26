import type {
  CalendarEvent,
  EventChange,
  EventDeletion,
  EventDraft,
  EventId,
  EventPatch,
  OccurrenceKey,
  RecurrenceScope,
} from '../EventCalendar.types'
import { isRecurring } from './recurrence'
import { deleteOccurrence, editOccurrence, editSingle } from './recurrenceScope'

/** Which part of an event an operation is about. Events that do not repeat have neither. */
export interface OperationTarget {
  eventId: EventId
  occurrenceKey: OccurrenceKey | null
  scope: RecurrenceScope | null
}

/**
 * Something the user did that is not saved yet. It holds only what the user changed, so it can be
 * applied again when an earlier operation fails or the saved event changes.
 */
export type Operation<TMeta = unknown> =
  | { type: 'create'; title: string; newId: EventId; draft: EventDraft<TMeta> }
  /** `newId` is for the series that "this and following" may split off. */
  | { type: 'update'; title: string; newId: EventId; target: OperationTarget; patch: EventPatch<TMeta> }
  | { type: 'delete'; title: string; target: OperationTarget }

/** Operations on the same event must be saved in order. */
export const laneOf = (operation: Operation): EventId =>
  operation.type === 'create' ? operation.newId : operation.target.eventId

const createEdit = <TMeta>(event: CalendarEvent<TMeta>, { occurrenceKey, scope }: OperationTarget, patch: EventPatch<TMeta>) => {
  if (!isRecurring(event)) return { updated: editSingle(event, patch), created: null }
  if (occurrenceKey === null || scope === null) return null
  if (scope !== 'one') return editOccurrence(event, { occurrenceKey, scope, patch })
  const { recurrence: _rule, ...own } = patch
  return editOccurrence(event, { occurrenceKey, scope, patch: own })
}

/** Null when the event or the occurrence no longer exists. */
export const createChange = <TMeta>(
  events: readonly CalendarEvent<TMeta>[],
  target: OperationTarget,
  patch: EventPatch<TMeta>,
): EventChange<TMeta> | null => {
  const event = events.find(({ id }) => id === target.eventId)
  const result = event && createEdit(event, target, patch)
  if (!event || !result) return null
  const { occurrenceKey, scope } = isRecurring(event) ? target : { occurrenceKey: null, scope: null }
  return { event, occurrenceKey, scope, patch, ...result }
}

export const createDeletion = <TMeta>(
  events: readonly CalendarEvent<TMeta>[],
  { eventId, occurrenceKey, scope }: OperationTarget,
): EventDeletion<TMeta> | null => {
  const event = events.find(({ id }) => id === eventId)
  if (!event) return null
  if (!isRecurring(event)) return { event, occurrenceKey: null, scope: null, updated: null }
  if (occurrenceKey === null || scope === null) return null
  const result = deleteOccurrence(event, { occurrenceKey, scope })
  return result && { event, occurrenceKey, scope, updated: result.type === 'update' ? result.event : null }
}

/** The events as they would be after an operation, or null when it no longer applies. */
export const applyOperation = <TMeta>(
  events: readonly CalendarEvent<TMeta>[],
  operation: Operation<TMeta>,
): readonly CalendarEvent<TMeta>[] | null => {
  if (operation.type === 'create') return [...events, { ...operation.draft, id: operation.newId }]
  if (operation.type === 'delete') {
    const deletion = createDeletion(events, operation.target)
    return deletion && events.flatMap((event) => (event === deletion.event ? (deletion.updated ?? []) : event))
  }
  const change = createChange(events, operation.target, operation.patch)
  if (!change) return null
  const updated = events.map((event) => (event === change.event ? change.updated : event))
  return change.created ? [...updated, { ...change.created, id: operation.newId }] : updated
}
