import { isSupportedInstant } from './calendar.ts'
import { MINUTE_MS, parseInstant } from './instant.ts'
import type { Dependency, GanttTask, IsoInstant, TaskId } from './types.ts'

export interface DataProblem {
  record: 'task' | 'dependency'
  id: string
  message: string
}

export interface CheckedProject<TMeta> {
  /** In their original order. Every `parentId` is null or names a summary in this list. */
  tasks: GanttTask<TMeta>[]
  /** Every dependency connects two different tasks or milestones in `tasks`. */
  dependencies: Dependency[]
  problems: DataProblem[]
}

const isDate = (text: IsoInstant): boolean => {
  const instant = parseInstant(text)
  return instant !== null && isSupportedInstant(instant)
}

/** Why a task cannot be used at all, or null. */
const findTaskProblem = <TMeta>(task: GanttTask<TMeta>): string | null => {
  if (task.kind === 'summary') return null
  if (task.kind === 'task' && !(Number.isFinite(task.durationMinutes) && task.durationMinutes * MINUTE_MS >= 1)) {
    return `Its duration, ${task.durationMinutes}, is not a number of minutes above 0.`
  }
  const { scheduling } = task
  const date = scheduling.mode === 'manual' ? scheduling.start : scheduling.constraint?.date
  return date === undefined || isDate(date) ? null : `"${date}" is not a supported date with a time and an offset.`
}

export interface CheckedTask<TMeta> {
  /** The same object when nothing had to be corrected, and null when it cannot be used. */
  task: GanttTask<TMeta> | null
  messages: string[]
}

/** Checks everything about a task that does not depend on other tasks. */
export const checkTask = <TMeta>(input: GanttTask<TMeta>): CheckedTask<TMeta> => {
  const problem = findTaskProblem(input)
  if (problem !== null) return { task: null, messages: [`Skipped. ${problem}`] }
  const messages: string[] = []
  let task = input
  if (task.kind === 'task' && !(task.progress >= 0 && task.progress <= 100)) {
    messages.push(`Its progress, ${task.progress}, is not between 0 and 100.`)
    task = { ...task, progress: Math.min(100, Math.max(0, task.progress || 0)) }
  }
  if (task.kind !== 'summary' && task.baseline && !(isDate(task.baseline.start) && isDate(task.baseline.end))) {
    messages.push('Its baseline is ignored, because the dates are not supported.')
    task = { ...task, baseline: undefined }
  }
  return { task, messages }
}

/**
 * Leaves out records that cannot be used and says why, so that one bad record does not stop the
 * rest. The input is not changed.
 */
export const validateProject = <TMeta>(
  inputTasks: readonly GanttTask<TMeta>[],
  inputDependencies: readonly Dependency[],
): CheckedProject<TMeta> => {
  const problems: DataProblem[] = []
  const reportTask = (id: TaskId, message: string): void => {
    problems.push({ record: 'task', id, message })
  }

  const byId = new Map<TaskId, GanttTask<TMeta>>()
  for (const task of inputTasks) {
    if (byId.has(task.id)) {
      reportTask(task.id, 'Skipped. Another task already has this ID.')
      continue
    }
    const checked = checkTask(task)
    for (const message of checked.messages) reportTask(task.id, message)
    if (checked.task) byId.set(task.id, checked.task)
  }

  const moveToTop = (task: GanttTask<TMeta>, reason: string): void => {
    reportTask(task.id, `Shown at the top level. ${reason}`)
    byId.set(task.id, { ...task, parentId: null })
  }
  for (const task of byId.values()) {
    if (task.parentId === null) continue
    const parent = byId.get(task.parentId)
    if (!parent) moveToTop(task, `Its parent, "${task.parentId}", does not exist.`)
    else if (parent.kind !== 'summary') moveToTop(task, `Its parent, "${task.parentId}", is not a summary.`)
  }

  const reachesTop = new Set<TaskId>()
  for (const id of byId.keys()) {
    const path = new Set<TaskId>()
    let current = byId.get(id)
    while (current && !reachesTop.has(current.id)) {
      if (path.has(current.id)) {
        moveToTop(current, 'It is its own ancestor.')
        break
      }
      path.add(current.id)
      current = current.parentId === null ? undefined : byId.get(current.parentId)
    }
    for (const visited of path) reachesTop.add(visited)
  }

  const dependencies: Dependency[] = []
  const dependencyIds = new Set<string>()
  const connections = new Set<string>()
  const findDependencyProblem = ({ id, fromId, toId, type, lagMinutes }: Dependency): string | null => {
    if (dependencyIds.has(id)) return 'Another dependency already has this ID.'
    for (const end of [fromId, toId]) {
      const task = byId.get(end)
      if (!task) return `The task "${end}" does not exist.`
      if (task.kind === 'summary') return `"${end}" is a summary, and summaries cannot have dependencies.`
    }
    if (fromId === toId) return 'It connects a task to itself.'
    if (!Number.isFinite(lagMinutes)) return 'Its lag is not a number.'
    return connections.has(JSON.stringify([fromId, toId, type])) ? 'It repeats another dependency.' : null
  }
  for (const dependency of inputDependencies) {
    const problem = findDependencyProblem(dependency)
    if (problem !== null) {
      problems.push({ record: 'dependency', id: dependency.id, message: `Skipped. ${problem}` })
      continue
    }
    dependencyIds.add(dependency.id)
    connections.add(JSON.stringify([dependency.fromId, dependency.toId, dependency.type]))
    dependencies.push(dependency)
  }

  return { tasks: [...byId.values()], dependencies, problems }
}
