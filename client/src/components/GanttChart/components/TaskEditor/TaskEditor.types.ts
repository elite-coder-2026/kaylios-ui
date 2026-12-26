import type { ReactNode } from 'react'
import type { ScheduledTask } from '../../engine/rollup.ts'
import type { GanttTask } from '../../engine/types.ts'
import type { EditorFieldsContext } from '../../GanttChart.types'
import type { Command } from '../../state/commands'
import type { CellSource } from '../TaskGrid/cells'

export interface TaskEditorProps {
  task: GanttTask
  /** Undefined while there are no dates. */
  schedule: ScheduledTask | undefined
  /** What is wrong with the dates, one sentence for each conflict. */
  conflicts: string
  /** A task with others in it stays a summary. */
  hasChildren: boolean
  source: CellSource
  renderEditorFields: ((context: EditorFieldsContext) => ReactNode) | undefined
  /** Returns why it cannot be saved, or null when it was. */
  onSave: (command: Command) => string | null
  onClose: () => void
}
