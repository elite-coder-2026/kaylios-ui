import type { ScheduleConflict } from '../../core/scheduleConflicts'
import type { Resource } from '../../EventCalendar.types'

export interface ConflictListProps {
  conflicts: readonly ScheduleConflict[]
  resources: readonly Resource[]
}
