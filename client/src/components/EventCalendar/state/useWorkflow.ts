import { useRef, useState } from 'react'
import { describeConflict } from '../core/describeConflict'
import { isSameSpan } from '../core/dragMath'
import { createDraft, createEditorValues, createPatch, validateEditor } from '../core/editorForm'
import type { EditorValues } from '../core/editorForm'
import { applyOperation } from '../core/operations'
import type { Operation, OperationTarget } from '../core/operations'
import { isRecurring, locateOccurrence } from '../core/recurrence'
import { findScheduleConflicts } from '../core/scheduleConflicts'
import type { ScheduleConflict } from '../core/scheduleConflicts'
import type {
  Attendee,
  CalendarEvent,
  EventId,
  EventPatch,
  EventSpan,
  Occurrence,
  RecurrenceScope,
  Resource,
  ResourceId,
} from '../EventCalendar.types'
import type { CalendarSettings } from './settings'
import { NOT_ALLOWED } from './useRules'
import type { Rules } from './useRules'
import type { SaveQueue } from './useSaveQueue'

export interface DetailsPanel<TMeta> {
  occurrence: Occurrence<TMeta>
  /** Null until the event is on screen. */
  anchor: HTMLElement | null
}

export interface EditorPanel<TMeta> {
  id: number
  /** Null for a new event. */
  occurrence: Occurrence<TMeta> | null
  initial: EditorValues<TMeta>
  /** Why the last attempt to save was refused. */
  problem: { message: string } | null
}

export type ScopeRequest<TMeta> =
  | { action: 'edit'; occurrence: Occurrence<TMeta>; patch: EventPatch<TMeta> }
  | { action: 'delete'; occurrence: Occurrence<TMeta> }

interface Options<TMeta> {
  /** The events as shown, including changes that are not saved yet. */
  events: readonly CalendarEvent<TMeta>[]
  people: readonly Attendee[]
  resources: readonly Resource[]
  rules: Rules<TMeta>
  allowOverlap: boolean
  settings: CalendarSettings
  queue: SaveQueue<TMeta>
  announce: (message: string) => void
}

const targetOf = ({ source, occurrenceKey }: Occurrence, scope: RecurrenceScope | null): OperationTarget => ({
  eventId: source.id,
  occurrenceKey,
  scope,
})

/** Whether a patch can cause a conflict that was not there before. */
const touchesSchedule = ({ span, recurrence, details = {} }: EventPatch): boolean =>
  span !== undefined || recurrence !== undefined || 'resourceIds' in details || 'attendees' in details

/** Opens and closes the panels, and turns what the user does in them into operations to save. */
export const useWorkflow = <TMeta>({
  events,
  people,
  resources,
  rules,
  allowOverlap,
  settings,
  queue,
  announce,
}: Options<TMeta>) => {
  const { timeZone, eventFormats } = settings
  const [details, setDetails] = useState<DetailsPanel<TMeta> | null>(null)
  const [editor, setEditor] = useState<EditorPanel<TMeta> | null>(null)
  const [scopeRequest, setScopeRequest] = useState<ScopeRequest<TMeta> | null>(null)
  const [deleting, setDeleting] = useState<Occurrence<TMeta> | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)
  const counter = useRef(0)
  const createId = (): EventId => {
    counter.current += 1
    return `event-calendar-new-${counter.current}`
  }

  const refuse = (message: string) => {
    setRefusal(message)
    announce(message)
  }

  const findConflicts = (operation: Operation<TMeta>, span: EventSpan): ScheduleConflict[] => {
    const after = operation.type === 'delete' ? null : applyOperation(events, operation)
    if (!after || operation.type === 'delete') return []
    const target = operation.type === 'create' ? null : operation.target
    const isSplit = target?.scope === 'following' && after.some(({ id }) => id === operation.newId)
    return findScheduleConflicts({
      events: after,
      eventId: target && !isSplit ? target.eventId : operation.newId,
      occurrenceKey: target?.scope === 'one' ? target.occurrenceKey : null,
      span,
      timeZone,
    })
  }

  /** Queues an operation, or returns why it is not allowed. */
  const commit = (operation: Operation<TMeta>, span: EventSpan, isAllowed: boolean, isScheduled: boolean): string | null => {
    if (!isAllowed) return NOT_ALLOWED
    const [conflict] = allowOverlap || !isScheduled ? [] : findConflicts(operation, span)
    if (conflict) return `Overlaps with ${describeConflict(conflict, resources, eventFormats)}.`
    setRefusal(null)
    queue.add(operation)
    return null
  }
  const commitPatch = (occurrence: Occurrence<TMeta>, patch: EventPatch<TMeta>, scope: RecurrenceScope | null) => {
    const span = patch.span ?? occurrence.event
    const { details: changed = {} } = patch
    const resourceIds = 'resourceIds' in changed ? (changed.resourceIds ?? []) : undefined
    const title = patch.details?.title ?? occurrence.event.title
    const operation: Operation<TMeta> = { type: 'update', title, newId: createId(), target: targetOf(occurrence, scope), patch }
    return commit(operation, span, rules.canMove(occurrence, span, resourceIds), touchesSchedule(patch))
  }
  const commitDelete = (occurrence: Occurrence<TMeta>, scope: RecurrenceScope | null) => {
    const operation: Operation<TMeta> = { type: 'delete', title: occurrence.event.title, target: targetOf(occurrence, scope) }
    const problem = commit(operation, occurrence.event, rules.isDeletable(occurrence), false)
    if (problem) refuse(problem)
  }

  const openEditor = (occurrence: Occurrence<TMeta> | null, initial: EditorValues<TMeta>) => {
    counter.current += 1
    // The editor returns focus to whatever has it now.
    details?.anchor?.focus()
    setDetails(null)
    setEditor({ id: counter.current, occurrence, initial, problem: null })
  }
  const settle = (problem: string | null) => {
    if (problem === null) setEditor(null)
    else if (editor) setEditor({ ...editor, problem: { message: problem } })
    else refuse(problem)
  }

  const current = (occurrence: Occurrence<TMeta>): Occurrence<TMeta> | null => {
    const event = events.find(({ id }) => id === occurrence.source.id)
    return event ? locateOccurrence(event, occurrence.occurrenceKey) : null
  }

  return {
    /** Looked up again, since the event may have changed since it was opened. */
    details: details && { anchor: details.anchor, occurrence: current(details.occurrence) },
    editor: editor && { ...editor, isGone: editor.occurrence !== null && current(editor.occurrence) === null },
    scopeRequest,
    deleting,
    refusal,
    refuse,
    dismissRefusal: () => setRefusal(null),

    toggleDetails: (occurrence: Occurrence<TMeta>, anchor: HTMLElement | null) =>
      setDetails(anchor !== null && details?.anchor === anchor ? null : { occurrence, anchor }),
    anchorDetails: (anchor: HTMLElement) => setDetails(details && { ...details, anchor }),
    closeDetails: () => setDetails(null),
    closeGoneDetails: () => {
      setDetails(null)
      announce('The event was deleted')
    },

    create: (span: EventSpan, resourceIds: ResourceId[] = []) =>
      openEditor(null, createEditorValues<TMeta>({ title: '', resourceIds, ...span }, undefined, timeZone)),
    edit: (occurrence: Occurrence<TMeta>) =>
      openEditor(occurrence, createEditorValues(occurrence.event, occurrence.source.recurrence, timeZone)),
    closeEditor: () => setEditor(null),
    submitEditor: (values: EditorValues<TMeta>) => {
      if (!editor) return
      const { occurrence, initial } = editor
      if (!occurrence) {
        const draft = createDraft(values)
        settle(commit({ type: 'create', title: draft.title, newId: createId(), draft }, draft, rules.canCreate(draft, draft.resourceIds), true))
        return
      }
      const patch = createPatch(values, initial)
      if (!patch) setEditor(null)
      else if (isRecurring(occurrence.source)) setScopeRequest({ action: 'edit', occurrence, patch })
      else settle(commitPatch(occurrence, patch, null))
    },
    /** What the event would conflict with if it were saved like this. */
    conflictsOf: (values: EditorValues<TMeta>): ScheduleConflict[] => {
      if (!editor) return []
      const { title: _title, attendees: _attendees, ...errors } = validateEditor(values, editor.initial, people, rules.limits)
      if (Object.keys(errors).length > 0) return []
      const { occurrence, initial } = editor
      const newId = 'event-calendar-draft'
      if (!occurrence) {
        const draft = createDraft(values)
        return findConflicts({ type: 'create', title: '', newId, draft }, draft)
      }
      const patch = createPatch(values, initial) ?? {}
      const scope = patch.recurrence === undefined ? 'one' : 'all'
      const target = targetOf(occurrence, isRecurring(occurrence.source) ? scope : null)
      return findConflicts({ type: 'update', title: '', newId, target, patch }, patch.span ?? occurrence.event)
    },

    /** A finished drag. */
    move: (occurrence: Occurrence<TMeta>, span: EventSpan, resourceIds?: ResourceId[]) => {
      const patch: EventPatch<TMeta> = {
        ...(isSameSpan(span, occurrence.event) ? {} : { span }),
        ...(resourceIds ? { details: { resourceIds } } : {}),
      }
      if (isRecurring(occurrence.source)) {
        setScopeRequest({ action: 'edit', occurrence, patch })
        return
      }
      const problem = commitPatch(occurrence, patch, null)
      if (problem) refuse(problem)
    },

    requestDelete: (occurrence: Occurrence<TMeta>) => {
      details?.anchor?.focus()
      setDetails(null)
      if (isRecurring(occurrence.source)) setScopeRequest({ action: 'delete', occurrence })
      else setDeleting(occurrence)
    },
    cancelDelete: () => setDeleting(null),
    confirmDelete: () => {
      if (deleting) commitDelete(deleting, null)
      setDeleting(null)
    },
    closeScope: () => setScopeRequest(null),
    chooseScope: (scope: RecurrenceScope) => {
      if (!scopeRequest) return
      setScopeRequest(null)
      if (scopeRequest.action === 'delete') commitDelete(scopeRequest.occurrence, scope)
      else settle(commitPatch(scopeRequest.occurrence, scopeRequest.patch, scope))
    },
  }
}

export type Workflow<TMeta> = ReturnType<typeof useWorkflow<TMeta>>
