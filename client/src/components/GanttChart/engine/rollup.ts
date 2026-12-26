import type { Conflict } from './forward.ts'
import type { EpochMs } from './instant.ts'
import type { GanttTask, TaskId } from './types.ts'

export interface ScheduledTask {
  start: EpochMs
  end: EpochMs
  /** The same as `start` and `end`, because every task is placed as early as its rules allow. */
  earlyStart: EpochMs
  earlyEnd: EpochMs
  /** The latest dates that neither delay the project nor miss a deadline. */
  lateStart: EpochMs
  lateEnd: EpochMs
  /** Working minutes the task can slip. Negative when it is already too late. */
  floatMinutes: number
  isCritical: boolean
  /** 0 to 100. A milestone has either 0 or 100. */
  progress: number
  conflicts: readonly Conflict[]
}

interface Total {
  dates: Omit<ScheduledTask, 'progress' | 'conflicts'> | null
  work: number
  done: number
}

const combine = (a: Total, b: Total): Total => {
  const work = a.work + b.work
  const done = a.done + b.done
  if (!a.dates || !b.dates) return { dates: a.dates ?? b.dates, work, done }
  return {
    dates: {
      start: Math.min(a.dates.start, b.dates.start),
      end: Math.max(a.dates.end, b.dates.end),
      earlyStart: Math.min(a.dates.earlyStart, b.dates.earlyStart),
      earlyEnd: Math.max(a.dates.earlyEnd, b.dates.earlyEnd),
      lateStart: Math.min(a.dates.lateStart, b.dates.lateStart),
      lateEnd: Math.max(a.dates.lateEnd, b.dates.lateEnd),
      floatMinutes: Math.min(a.dates.floatMinutes, b.dates.floatMinutes),
      isCritical: a.dates.isCritical || b.dates.isCritical,
    },
    work,
    done,
  }
}

const NOTHING: Total = { dates: null, work: 0, done: 0 }

/**
 * Works out summaries from everything below them. Progress is weighted by the duration of the work
 * tasks, so milestones count for the dates only. A summary with nothing below it gets no entry.
 */
export const rollUp = (
  tasks: readonly GanttTask[],
  scheduled: ReadonlyMap<TaskId, ScheduledTask>,
): Map<TaskId, ScheduledTask> => {
  const childrenLeft = new Map<TaskId, number>()
  for (const { parentId } of tasks) {
    if (parentId !== null) childrenLeft.set(parentId, (childrenLeft.get(parentId) ?? 0) + 1)
  }
  const byId = new Map(tasks.map((task) => [task.id, task]))
  const totals = new Map<TaskId, Total>()
  const summaries = new Map<TaskId, ScheduledTask>()

  // Starts with tasks that have no children. A summary joins the list after its last child.
  const ready = tasks.filter(({ id }) => !childrenLeft.has(id))
  for (const task of ready) {
    let total = totals.get(task.id) ?? NOTHING
    if (task.kind !== 'summary') {
      const own = scheduled.get(task.id)
      const work = task.kind === 'task' ? task.durationMinutes : 0
      total = { dates: own ?? null, work, done: task.kind === 'task' ? work * task.progress : 0 }
    } else if (total.dates) {
      summaries.set(task.id, {
        ...total.dates,
        progress: total.work === 0 ? 0 : total.done / total.work,
        conflicts: [],
      })
    }
    if (task.parentId === null) continue
    totals.set(task.parentId, combine(totals.get(task.parentId) ?? NOTHING, total))
    const left = (childrenLeft.get(task.parentId) ?? 0) - 1
    childrenLeft.set(task.parentId, left)
    const parent = byId.get(task.parentId)
    if (left === 0 && parent) ready.push(parent)
  }
  return summaries
}
