import type { EditorErrors, EditorValues } from '../../core/editorForm'
import type { DragLimits } from '../../core/dragMath'
import type { ScheduleConflict } from '../../core/scheduleConflicts'
import type { Attendee, CalendarEvent, EventCalendarProps, Resource } from '../../EventCalendar.types'

export interface EventEditorProps<TMeta> {
  /** Null for a new event. */
  event: CalendarEvent<TMeta> | null
  initial: EditorValues<TMeta>
  resources: readonly Resource[]
  /** Everyone who is known already, so that typing a name finds the same person. */
  people: readonly Attendee[]
  limits: DragLimits
  /** Why the last attempt to save was refused. A new object for each attempt. */
  problem: { message: string } | null
  /** Whether the event was deleted while it was being edited. */
  isGone: boolean
  conflictsOf: (values: EditorValues<TMeta>) => readonly ScheduleConflict[]
  onSubmit: (values: EditorValues<TMeta>) => void
  onClose: () => void
  renderEditorFields: EventCalendarProps<TMeta>['renderEditorFields']
}

/** What each group of fields receives. */
export interface FieldGroupProps {
  values: EditorValues
  errors: EditorErrors
  onChange: (changes: Partial<Omit<EditorValues, 'meta'>>) => void
}

export interface AttendeeFieldProps extends FieldGroupProps {
  people: readonly Attendee[]
}

export interface TextFieldProps {
  label: string
  value: string
  problem?: string
  onChange: (value: string) => void
  /** Called by Enter, which then does not submit the form. */
  onEnter?: () => void
  isMultiline?: boolean
  isNumber?: boolean
}
