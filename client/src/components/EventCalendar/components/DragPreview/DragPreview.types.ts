import type { AxisDay, TimeAxis } from '../../core/timeAxis'
import type { CalendarDate, ResourceId } from '../../EventCalendar.types'
import type { DragPreview } from '../../state/dragStore'

export interface PreviewCardProps {
  preview: DragPreview
}

export interface LanePreviewProps {
  /** The visible dates of the row, and the column to draw in. */
  dates: readonly CalendarDate[]
  column: number
  /** Whether timed events belong in this row too. */
  showsTimed: boolean
  resourceId?: ResourceId | null
}

export interface TimePreviewProps {
  day: AxisDay
  /** The resource of the column, in views that have them. */
  resourceId: ResourceId | null | undefined
  axis: TimeAxis
}
