import type { ScheduleConflict } from '../../core/scheduleConflicts'
import type { EventCalendarProps, Occurrence, Resource } from '../../EventCalendar.types'

export interface EventPopoverProps<TMeta> {
  occurrence: Occurrence<TMeta>
  anchor: HTMLElement
  resources: readonly Resource[]
  conflicts: readonly ScheduleConflict[]
  /** Null when the event cannot be edited or deleted. */
  onEdit: (() => void) | null
  onDelete: (() => void) | null
  onClose: () => void
  renderEventDetails: EventCalendarProps<TMeta>['renderEventDetails']
}
