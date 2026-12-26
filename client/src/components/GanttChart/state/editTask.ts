import type { GanttTask, Scheduling, TaskId } from '../engine/types.ts'
import type { Command, CommandResult } from './commands'

const refuse = (reason: string): CommandResult => ({ ok: false, reason })
const DEFAULT_DAY_MINUTES = 480

/** Several changes as one action. Nothing happens when one of them is refused. */
export const editTask =
  (id: TaskId, changes: readonly Command[]): Command =>
  (context) => {
    const task = context.tasks.find((candidate) => candidate.id === id)
    if (!task) return refuse('This task does not exist any more.')
    let { tasks, dependencies } = context
    for (const change of changes) {
      const result = change({ ...context, tasks, dependencies })
      if (!result.ok) return result
      ;({ tasks, dependencies } = result)
    }
    return { ok: true, label: `Edit “${task.name}”`, tasks, dependencies }
  }

const replace =
  (id: TaskId, change: (task: GanttTask) => GanttTask | string): Command =>
  ({ tasks, dependencies }) => {
    const old = tasks.find((task) => task.id === id)
    if (!old) return refuse('This task does not exist any more.')
    const next = change(old)
    if (typeof next === 'string') return refuse(next)
    return { ok: true, label: `Edit “${old.name}”`, tasks: tasks.map((task) => (task === old ? next : task)), dependencies }
  }

export const setScheduling = (id: TaskId, scheduling: Scheduling): Command =>
  replace(id, (task) => (task.kind === 'summary' ? `The dates of “${task.name}” come from the tasks in it.` : { ...task, scheduling }))

export const setMeta = (id: TaskId, meta: unknown): Command => replace(id, (task) => ({ ...task, meta }))

/** Makes a task, a milestone or a summary out of a task. Keeps what the new kind has too. */
export const setKind =
  (id: TaskId, kind: GanttTask['kind']): Command =>
  (context) => {
    const { tasks, dependencies, calendar } = context
    if (tasks.some(({ parentId }) => parentId === id)) return refuse('A task with other tasks in it is always a summary.')
    if (kind === 'summary' && dependencies.some(({ fromId, toId }) => fromId === id || toId === id)) {
      return refuse('Summaries cannot have dependencies. Remove its dependencies first.')
    }
    return replace(id, (task) => {
      if (task.kind === kind) return task
      const { parentId, name, readOnly, meta } = task
      const base = { id, parentId, name, ...(readOnly === undefined ? {} : { readOnly }), ...(meta === undefined ? {} : { meta }) }
      if (kind === 'summary') return { ...base, kind }
      const scheduling: Scheduling = task.kind === 'summary' ? { mode: 'auto' } : task.scheduling
      const baseline = task.kind === 'summary' || !task.baseline ? {} : { baseline: task.baseline }
      if (kind === 'milestone') return { ...base, ...baseline, kind, scheduling, complete: task.kind === 'task' && task.progress === 100 }
      return {
        ...base,
        ...baseline,
        kind,
        scheduling,
        durationMinutes: calendar?.standardDayMinutes ?? DEFAULT_DAY_MINUTES,
        progress: task.kind === 'milestone' && task.complete ? 100 : 0,
      }
    })(context)
  }
