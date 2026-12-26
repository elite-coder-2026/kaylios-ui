import type { Ref } from 'react'
import type { Schedule } from '../../engine/schedule.ts'
import type { ProjectData } from '../../engine/schedule.ts'
import type { TaskId } from '../../engine/types.ts'
import type { GanttColumn } from '../../GanttChart.types'
import type { DropPosition } from '../../state/commands'
import type { Outcome } from '../../state/ganttStore'
import type { Command } from '../../state/commands'
import type { TreeRow } from '../../state/tree'
import type { CellSource } from './cells'

export interface TaskGridHandle {
  focusTask: (id: TaskId) => void
  /** Starts editing the name of a task, as after adding it. */
  editName: (id: TaskId) => void
}

export interface TaskGridActions {
  add: (side: 'above' | 'below') => void
  indent: () => void
  outdent: () => void
  shift: (direction: 'up' | 'down') => void
  duplicate: () => void
  remove: () => void
}

export interface TaskGridProps {
  rows: readonly TreeRow[]
  data: ProjectData
  schedule: Schedule | null
  source: CellSource
  columns: readonly GanttColumn[]
  /** The element that scrolls the rows. Null until it exists. */
  scroller: HTMLElement | null
  isOpen: (id: TaskId) => boolean
  onToggle: (id: TaskId) => void
  selected: ReadonlySet<TaskId>
  onSelect: (ids: TaskId[]) => void
  /** The task that has the focus, or had it last. */
  activeId: TaskId | null
  onActivate: (id: TaskId | null) => void
  canEdit: boolean
  actions: TaskGridActions
  /** Runs an edit, and returns a refusal so that it can be shown in place. */
  onEdit: (command: Command) => Outcome
  /** Opens the task editor. */
  onOpen: (id: TaskId) => void
  onDrop: (draggedId: TaskId, targetId: TaskId, position: DropPosition) => void
  announce: (message: string) => void
  ref?: Ref<TaskGridHandle>
}
