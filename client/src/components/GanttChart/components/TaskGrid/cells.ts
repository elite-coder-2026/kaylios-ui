import type { CompiledCalendar } from '../../engine/calendar.ts'
import type { ScheduledTask } from '../../engine/rollup.ts'
import type { Assignee, Dependency, GanttTask } from '../../engine/types.ts'
import { workingMinutesBetween } from '../../engine/workingTime.ts'
import type { ColumnField } from '../../GanttChart.types'
import { rename, setAssignees, setDuration, setPredecessors, setProgress } from '../../state/commands'
import type { Command } from '../../state/commands'
import { formatDuration, parseDuration } from '../../state/durationText'
import type { ParsedText } from '../../state/durationText'
import type { GanttFormats } from '../../state/formats'
import { formatPredecessors, parsePredecessors } from '../../state/predecessors'
import type { TaskTree } from '../../state/tree'

export interface CellSource {
  tree: TaskTree
  formats: GanttFormats
  /** Null when the working calendar is not valid. */
  calendar: CompiledCalendar | null
  dayMinutes: number
  /** The dependencies that end at each task. */
  linksTo: ReadonlyMap<string, readonly Dependency[]>
}

export type EditorKind = 'text' | 'date' | 'complete'

/** How a cell is edited. Null when its value follows from something else. */
export const editorOf = (field: ColumnField | undefined, { kind }: GanttTask): EditorKind | null => {
  if (field === undefined) return null
  if (field === 'name') return 'text'
  if (kind === 'summary') return null
  if (field === 'start') return 'date'
  if (field === 'predecessors') return 'text'
  if (kind === 'milestone') return field === 'progress' ? 'complete' : null
  return field === 'end' ? 'date' : 'text'
}

export const cellText = (
  field: ColumnField | undefined,
  task: GanttTask,
  schedule: ScheduledTask | undefined,
  { tree, formats, calendar, dayMinutes, linksTo }: CellSource,
): string => {
  switch (field) {
    case 'name':
      return task.name
    case 'start':
      return schedule ? formats.formatDateTime(schedule.start) : ''
    case 'end':
      return schedule ? formats.formatDateTime(schedule.end) : ''
    case 'duration':
      if (task.kind === 'task') return formatDuration(task.durationMinutes, dayMinutes)
      if (task.kind === 'milestone') return formatDuration(0, dayMinutes)
      return schedule && calendar ? formatDuration(workingMinutesBetween(calendar, schedule.start, schedule.end), dayMinutes) : ''
    case 'progress':
      if (task.kind === 'milestone') return task.complete ? 'Complete' : 'Not complete'
      if (task.kind === 'task') return formats.formatPercent(task.progress)
      return schedule ? formats.formatPercent(schedule.progress) : ''
    case 'predecessors':
      return formatPredecessors(linksTo.get(task.id) ?? [], tree, dayMinutes)
    case 'assignees':
      return task.kind === 'task' ? (task.assignees ?? []).map(({ name }) => name).join(', ') : ''
    case undefined:
      return ''
  }
}

/** Finds people by name in the whole project, so that nobody ends up with two IDs. */
const parseAssignees = (text: string, { tree }: CellSource): Assignee[] => {
  const known = new Map(
    tree.rows.flatMap(({ task }) => (task.kind === 'task' ? (task.assignees ?? []) : [])).map((person) => [person.name.toLowerCase(), person]),
  )
  const people = new Map(
    text
      .split(',')
      .map((name) => name.trim())
      .filter((name) => name !== '')
      .map((name) => [name.toLowerCase(), known.get(name.toLowerCase()) ?? { id: name, name }]),
  )
  return [...people.values()]
}

/** Turns the text of an edited cell into a command, or says why it cannot be read. */
export const parseCell = (field: ColumnField, { id }: GanttTask, text: string, source: CellSource): ParsedText<Command> => {
  switch (field) {
    case 'duration': {
      const parsed = parseDuration(text, source.dayMinutes)
      return parsed.ok ? { ok: true, value: setDuration(id, parsed.value) } : parsed
    }
    case 'progress': {
      const match = /^\s*(\d+(?:\.\d+)?)\s*%?\s*$/.exec(text)
      return match ? { ok: true, value: setProgress(id, Number(match[1])) } : { ok: false, message: 'Enter a percentage from 0 to 100.' }
    }
    case 'predecessors': {
      const parsed = parsePredecessors(text, source.tree, source.dayMinutes)
      return parsed.ok ? { ok: true, value: setPredecessors(id, parsed.value) } : parsed
    }
    case 'assignees':
      return { ok: true, value: setAssignees(id, parseAssignees(text, source)) }
    default:
      return { ok: true, value: rename(id, text) }
  }
}

/** The text that editing starts with. Progress is written without the locale's percent sign. */
export const editText = (field: ColumnField, task: GanttTask, source: CellSource): string =>
  field === 'progress' && task.kind === 'task' ? String(task.progress) : cellText(field, task, undefined, source)
