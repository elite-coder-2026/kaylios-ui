import type { ReactNode, Ref } from 'react'
import type { CompiledCalendar, TimeSpan } from '../../engine/calendar.ts'
import type { EpochMs } from '../../engine/instant.ts'
import type { ProjectData, Schedule } from '../../engine/schedule.ts'
import type { TaskId } from '../../engine/types.ts'
import type { BarContext } from '../../GanttChart.types'
import type { Command } from '../../state/commands'
import type { Outcome, PreviewResult } from '../../state/ganttStore'
import type { TreeRow } from '../../state/tree'
import type { ZoomLevel } from '../../timeline/timeScale'

export interface TimelineHandle {
  showTask: (id: TaskId) => void
  showDate: (instant: EpochMs) => void
  /** Shows all tasks at the closest zoom level that has room for them. */
  fit: () => void
}

export interface BarOptions {
  showCriticalPath: boolean
  showBaselines: boolean
  renderBarContent: ((context: BarContext) => ReactNode) | undefined
}

export interface TimelineProps extends BarOptions {
  rows: readonly TreeRow[]
  data: ProjectData
  schedule: Schedule | null
  /** Null when the calendar is not valid. */
  calendar: CompiledCalendar | null
  dayMinutes: number
  /** The dates of all tasks, also those in closed summaries. Null without any. */
  extent: TimeSpan | null
  /** Shown while there are no tasks. */
  fallbackStart: EpochMs
  /** The element that scrolls the rows. Null until it exists. */
  scroller: HTMLElement | null
  zoom: ZoomLevel
  onZoom: (zoom: ZoomLevel) => void
  showToday: boolean
  renderTooltip: ((context: BarContext) => ReactNode) | undefined
  selected: ReadonlySet<TaskId>
  onSelect: (ids: TaskId[]) => void
  activeId: TaskId | null
  onActivate: (id: TaskId) => void
  canEdit: boolean
  /** Works out what an edit would do, without doing it. */
  onPreview: (command: Command) => PreviewResult
  onEdit: (command: Command) => Outcome
  /** Opens the task editor. */
  onOpen: (id: TaskId) => void
  /** Shows why an edit was not possible. */
  onRefuse: (reason: string) => void
  announce: (message: string) => void
  ref?: Ref<TimelineHandle>
}
