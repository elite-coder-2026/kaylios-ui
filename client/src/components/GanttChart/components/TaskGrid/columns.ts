import type { ColumnField, GanttColumn } from '../../GanttChart.types'

export const DEFAULT_COLUMN_WIDTH = 140
export const MIN_COLUMN_WIDTH = 60

type ReadyColumn = Omit<GanttColumn, 'renderCell'> & { field: ColumnField }

/** Ready-made columns. Spread one to change it: `{ ...ganttColumns.start, width: 220 }`. */
export const ganttColumns: Record<ColumnField, ReadyColumn> = {
  name: { id: 'name', header: 'Task', field: 'name', width: 260 },
  start: { id: 'start', header: 'Start', field: 'start', width: 196 },
  end: { id: 'end', header: 'End', field: 'end', width: 196 },
  duration: { id: 'duration', header: 'Duration', field: 'duration', width: 96 },
  progress: { id: 'progress', header: 'Progress', field: 'progress', width: 120 },
  predecessors: { id: 'predecessors', header: 'Predecessors', field: 'predecessors', width: 130 },
  assignees: { id: 'assignees', header: 'Assignees', field: 'assignees', width: 160 },
}

export const defaultColumns: readonly ReadyColumn[] = Object.values(ganttColumns)
