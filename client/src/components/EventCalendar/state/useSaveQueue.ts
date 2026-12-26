import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react'
import { applyOperation, createChange, createDeletion, laneOf } from '../core/operations'
import type { Operation } from '../core/operations'
import type { CalendarEvent, EventCalendarProps, EventId } from '../EventCalendar.types'

interface QueuedOperation<TMeta> {
  id: number
  operation: Operation<TMeta>
}

export interface SaveFailure<TMeta> extends QueuedOperation<TMeta> {
  /** Trying again cannot help when the event is gone. */
  reason: 'rejected' | 'gone'
}

interface QueueState<TMeta> {
  nextId: number
  /** Not saved yet, oldest first. */
  queued: readonly QueuedOperation<TMeta>[]
  failures: readonly SaveFailure<TMeta>[]
}

type QueueAction<TMeta> =
  | { type: 'add'; operation: Operation<TMeta> }
  | { type: 'settle'; id: number; reason: SaveFailure<TMeta>['reason'] | null }
  | { type: 'retry'; id: number }
  | { type: 'dismiss'; id: number }

const reduceQueue = <TMeta>(state: QueueState<TMeta>, action: QueueAction<TMeta>): QueueState<TMeta> => {
  switch (action.type) {
    case 'add':
      return {
        ...state,
        nextId: state.nextId + 1,
        queued: [...state.queued, { id: state.nextId, operation: action.operation }],
      }
    case 'settle': {
      const settled = state.queued.find(({ id }) => id === action.id)
      if (!settled) return state
      return {
        ...state,
        queued: state.queued.filter((entry) => entry !== settled),
        failures: action.reason ? [...state.failures, { ...settled, reason: action.reason }] : state.failures,
      }
    }
    case 'retry': {
      const failure = state.failures.find(({ id }) => id === action.id)
      if (!failure) return state
      const { nextId } = state
      return {
        nextId: nextId + 1,
        queued: [...state.queued, { id: nextId, operation: failure.operation }],
        failures: state.failures.filter((entry) => entry !== failure),
      }
    }
    case 'dismiss':
      return { ...state, failures: state.failures.filter(({ id }) => id !== action.id) }
  }
}

type Handlers<TMeta> = Pick<EventCalendarProps<TMeta>, 'onEventCreate' | 'onEventUpdate' | 'onEventDelete'>

interface Options<TMeta> extends Handlers<TMeta> {
  /** The saved events. */
  events: readonly CalendarEvent<TMeta>[]
  announce: (message: string) => void
}

export interface SaveQueue<TMeta> {
  /** The saved events with everything applied that is still being saved. */
  events: readonly CalendarEvent<TMeta>[]
  pendingIds: ReadonlySet<EventId>
  /** Events without a permanent id yet, which cannot be edited. */
  newIds: ReadonlySet<EventId>
  failures: readonly SaveFailure<TMeta>[]
  add: (operation: Operation<TMeta>) => void
  retry: (id: number) => void
  dismiss: (id: number) => void
}

const applyOr = <TMeta>(events: readonly CalendarEvent<TMeta>[], operation: Operation<TMeta>) =>
  applyOperation(events, operation) ?? events

/** Calls the host with an operation computed from the latest saved events. */
const send = async <TMeta>(
  events: readonly CalendarEvent<TMeta>[],
  operation: Operation<TMeta>,
  { onEventCreate, onEventUpdate, onEventDelete }: Handlers<TMeta>,
): Promise<SaveFailure<TMeta>['reason'] | null> => {
  try {
    if (operation.type === 'create') {
      if (!onEventCreate) return 'rejected'
      await onEventCreate(operation.draft)
      return null
    }
    if (operation.type === 'delete') {
      const deletion = createDeletion(events, operation.target)
      // It is already gone, which is what was wanted.
      if (!deletion) return null
      if (!onEventDelete) return 'rejected'
      await onEventDelete(deletion)
      return null
    }
    const change = createChange(events, operation.target, operation.patch)
    if (!change) return 'gone'
    if (!onEventUpdate) return 'rejected'
    await onEventUpdate(change)
    return null
  } catch {
    return 'rejected'
  }
}

/**
 * Shows changes at once and saves them one at a time per event. An operation leaves the queue in the
 * same render that brings in the host's new events, because React batches the two updates, so
 * nothing flickers and the next save starts from what was really saved.
 */
export const useSaveQueue = <TMeta>({
  events,
  announce,
  onEventCreate,
  onEventUpdate,
  onEventDelete,
}: Options<TMeta>): SaveQueue<TMeta> => {
  const [{ queued, failures }, dispatch] = useReducer(reduceQueue<TMeta>, { nextId: 1, queued: [], failures: [] })
  const started = useRef(new Set<number>())
  const isMounted = useRef(false)
  const latest = useRef({ events, queued, announce, handlers: { onEventCreate, onEventUpdate, onEventDelete } })

  useEffect(() => {
    latest.current = { events, queued, announce, handlers: { onEventCreate, onEventUpdate, onEventDelete } }
  })
  useEffect(() => {
    isMounted.current = true
    return () => {
      isMounted.current = false
    }
  }, [])

  useEffect(() => {
    /** The calendar is gone, but what the user did before that must still be saved. */
    const finishLane = async ({ id, operation }: QueuedOperation<TMeta>, isSaved: boolean): Promise<void> => {
      let base = isSaved ? applyOr(latest.current.events, operation) : latest.current.events
      const rest = latest.current.queued.filter((entry) => entry.id > id && laneOf(entry.operation) === laneOf(operation))
      for (const entry of rest) {
        // Each one has to finish before the next starts.
        // oxlint-disable-next-line no-await-in-loop
        const reason = await send(base, entry.operation, latest.current.handlers)
        if (reason === null) base = applyOr(base, entry.operation)
      }
    }
    const save = async (entry: QueuedOperation<TMeta>): Promise<void> => {
      const { operation } = entry
      const reason = await send(events, operation, latest.current.handlers)
      if (!isMounted.current) {
        await finishLane(entry, reason === null)
        return
      }
      dispatch({ type: 'settle', id: entry.id, reason })
      const done = operation.type === 'delete' ? 'deleted' : 'saved'
      latest.current.announce(`${operation.title} ${reason === null ? done : `could not be ${done}`}`)
    }
    const busy = new Set<EventId>()
    for (const entry of queued) {
      const lane = laneOf(entry.operation)
      if (!busy.has(lane) && !started.current.has(entry.id)) {
        started.current.add(entry.id)
        void save(entry)
      }
      busy.add(lane)
    }
  }, [queued, events])

  const shown = useMemo(() => {
    const newIds = new Set<EventId>()
    const pendingIds = new Set<EventId>()
    let current = events
    for (const { operation } of queued) {
      const next = applyOperation(current, operation)
      if (next) current = next
      pendingIds.add(laneOf(operation))
      if (operation.type !== 'delete') {
        pendingIds.add(operation.newId)
        newIds.add(operation.newId)
      }
    }
    return { events: current, newIds, pendingIds }
  }, [events, queued])

  const add = useCallback((operation: Operation<TMeta>) => dispatch({ type: 'add', operation }), [])
  const retry = useCallback((id: number) => dispatch({ type: 'retry', id }), [])
  const dismiss = useCallback((id: number) => dispatch({ type: 'dismiss', id }), [])
  return { ...shown, failures, add, retry, dismiss }
}
