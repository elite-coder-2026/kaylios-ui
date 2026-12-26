import type { ReactNode, Ref } from 'react'
import type { ChangeSet } from './engine/changeSet.ts'
import type { ScheduledTask } from './engine/rollup.ts'
import type { Schedule } from './engine/schedule.ts'
import type { Dependency, GanttTask, IsoInstant, TaskId, WorkCalendar } from './engine/types.ts'
import type { ZoomLevel } from './timeline/timeScale'

export type * from './engine/types.ts'
export type { ZoomLevel } from './timeline/timeScale'
export type { GanttColors, GanttScales, GanttTheme } from './theme/theme.types'

/** The columns that the chart knows how to fill and edit. */
export type ColumnField = 'name' | 'start' | 'end' | 'duration' | 'progress' | 'predecessors' | 'assignees'

export interface CellContext<TMeta = unknown> {
  task: GanttTask<TMeta>
  /** Undefined while the project cannot be scheduled, and for a summary without tasks. */
  schedule: ScheduledTask | undefined
  rowNumber: number
  /** What the cell would show otherwise. Empty for a column without a `field`. */
  text: string
}

export interface GanttColumn<TMeta = unknown> {
  /** Unique among the columns. */
  id: string
  header: string
  /** What the column holds, which also makes it editable. Leave it out for a column of your own. */
  field?: ColumnField
  /** In pixels. The user can change it. Default 140. */
  width?: number
  renderCell?: (context: CellContext<TMeta>) => ReactNode
}

/** A bar of the timeline. */
export interface BarContext<TMeta = unknown> {
  task: GanttTask<TMeta>
  schedule: ScheduledTask
}

/** The task editor, which keeps `meta` until the user saves. */
export interface EditorFieldsContext<TMeta = unknown> {
  task: GanttTask<TMeta>
  /** With the changes that are not saved yet. */
  meta: TMeta | undefined
  onMetaChange: (meta: TMeta) => void
}

export interface GanttChartHandle {
  /** Opens the summaries around a task, and scrolls to its row and its bar. */
  scrollToTask: (id: TaskId) => void
  /** Puts a date in the middle of the timeline. */
  scrollToDate: (date: IsoInstant) => void
  /** Shows all tasks at the closest zoom level that has room for them. */
  zoomToFit: () => void
  expandAll: () => void
  collapseAll: () => void
  undo: () => void
  redo: () => void
  /** Null while the project cannot be scheduled. */
  getSchedule: () => Schedule | null
}

export interface GanttChartProps<TMeta = unknown> {
  tasks: readonly GanttTask<TMeta>[]
  dependencies: readonly Dependency[]
  calendar: WorkCalendar
  projectStart: IsoInstant
  isLoading?: boolean
  error?: string | null
  onRetry?: () => void

  /** The summaries that are open. */
  expandedIds?: readonly TaskId[]
  /** Default all of them. */
  defaultExpandedIds?: readonly TaskId[]
  onExpandedChange?: (ids: TaskId[]) => void
  selectedIds?: readonly TaskId[]
  defaultSelectedIds?: readonly TaskId[]
  onSelectionChange?: (ids: TaskId[]) => void

  zoom?: ZoomLevel
  /** Default `day`. */
  defaultZoom?: ZoomLevel
  onZoomChange?: (zoom: ZoomLevel) => void
  /** Marks the tasks that decide when the project ends. Default false. */
  showCriticalPath?: boolean
  /** Default true. */
  showBaselines?: boolean
  /** Default true. */
  showToday?: boolean
  /** What stands in or beside a bar. Default the name of the task. Keep the function the same between renders. */
  renderBarContent?: (context: BarContext<TMeta>) => ReactNode
  renderTooltip?: (context: BarContext<TMeta>) => ReactNode
  /** Fields of your own at the end of the task editor, for the task's `meta`. */
  renderEditorFields?: (context: EditorFieldsContext<TMeta>) => ReactNode

  columns?: readonly GanttColumn<TMeta>[]
  /** A BCP 47 tag for dates and times. Default the browser's. */
  locale?: string
  readOnly?: boolean

  /** Returns true, or the reason why the user may not do this. */
  canChange?: (changes: ChangeSet<TMeta>) => true | string
  /**
   * Saves one user action. Update `tasks` and `dependencies` before the promise resolves. The chart
   * is read-only without it.
   */
  onChange?: (changes: ChangeSet<TMeta>) => Promise<void>

  ref?: Ref<GanttChartHandle>
}
