import type { EpochMs } from './instant.ts'
import { toIsoInstant } from './instant.ts'
import { startSchedule } from './schedule.ts'
import type { Project, ProjectData, Schedule, ScheduleRun } from './schedule.ts'
import type { Baseline, Dependency, GanttTask, TaskId } from './types.ts'
import { validateProject } from './validateProject.ts'

/** `before` is null for something new, and `after` for something deleted. */
export interface RecordChange<T> {
  before: T | null
  after: T | null
}

/** New dates that the scheduler worked out. Null when there are none, as for an empty summary. */
export interface MovedTask extends RecordChange<Baseline> {
  id: TaskId
}

/** Puts a row directly before another one in the task list, or at the end. */
export interface RowMove {
  id: TaskId
  beforeId: TaskId | null
}

/** Everything that one user action altered. */
export interface ChangeSet<TMeta = unknown> {
  tasks: RecordChange<GanttTask<TMeta>>[]
  dependencies: RecordChange<Dependency>[]
  /** Every task whose dates changed. They follow from the other changes, so there is no need to store them. */
  moved: MovedTask[]
  /** To be applied one after the other. */
  order: RowMove[]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && [Object.prototype, null].includes(Object.getPrototypeOf(value))

/** Compares data. A field that is undefined counts as missing, because JSON drops it. */
export const isEqualData = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => isEqualData(item, b[index]))
  }
  if (!isRecord(a) || !isRecord(b)) return false
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => isEqualData(a[key], b[key]))
}

const diffRecords = <T extends { id: string }>(before: readonly T[], after: readonly T[]): RecordChange<T>[] => {
  if (before === after) return []
  const old = new Map(before.map((record) => [record.id, record]))
  const kept = new Set(after.map(({ id }) => id))
  const deleted = before.filter(({ id }) => !kept.has(id)).map((record) => ({ before: record, after: null }))
  const changed = after.flatMap((record) => {
    const previous = old.get(record.id) ?? null
    return isEqualData(previous, record) ? [] : [{ before: previous, after: record }]
  })
  return [...deleted, ...changed]
}

/** The positions of a longest run of growing numbers, which are the rows that can stay in place. */
const longestGrowing = (values: readonly number[]): Set<number> => {
  const previous: number[] = []
  /** The position of the smallest last value of a run, for each length. */
  const ends: number[] = []
  values.forEach((value, position) => {
    let low = 0
    let high = ends.length
    while (low < high) {
      const middle = Math.floor((low + high) / 2)
      if ((values[ends[middle] ?? 0] ?? 0) < value) low = middle + 1
      else high = middle
    }
    previous[position] = ends[low - 1] ?? -1
    ends[low] = position
  })
  const run = new Set<number>()
  for (let position = ends.at(-1) ?? -1; position >= 0; position = previous[position] ?? -1) run.add(position)
  return run
}

const diffOrder = (before: readonly { id: TaskId }[], after: readonly { id: TaskId }[]): RowMove[] => {
  if (before === after) return []
  const oldPosition = new Map(before.map(({ id }, index) => [id, index]))
  const rows = after.map(({ id }) => ({ id, from: oldPosition.get(id) ?? null }))
  const known = rows.flatMap(({ from }, index) => (from === null ? [] : [{ index, from }]))
  const staying = new Set([...longestGrowing(known.map(({ from }) => from))].map((position) => known[position]?.index))
  // From the last row up, so that the row each one goes before is in place already.
  return rows
    .map(({ id }, index) => ({ id, index, beforeId: rows[index + 1]?.id ?? null }))
    .filter(({ index }) => !staying.has(index))
    .reverse()
    .map(({ id, beforeId }) => ({ id, beforeId }))
}

/** The changes between two versions of a project, without the dates that follow from them. */
export const diffData = <TMeta>(before: ProjectData<TMeta>, after: ProjectData<TMeta>): ChangeSet<TMeta> => ({
  tasks: diffRecords(before.tasks, after.tasks),
  dependencies: diffRecords(before.dependencies, after.dependencies),
  moved: [],
  order: diffOrder(before.tasks, after.tasks),
})

const toBaseline = (dates: { start: EpochMs; end: EpochMs } | undefined): Baseline | null =>
  dates ? { start: toIsoInstant(dates.start), end: toIsoInstant(dates.end) } : null

export const findMoved = (before: Schedule | null, after: Schedule | null): MovedTask[] => {
  const ids = new Set([...(before?.tasks.keys() ?? []), ...(after?.tasks.keys() ?? [])])
  return [...ids].flatMap((id) => {
    const old = before?.tasks.get(id)
    const next = after?.tasks.get(id)
    if (old?.start === next?.start && old?.end === next?.end) return []
    return [{ id, before: toBaseline(old), after: toBaseline(next) }]
  })
}

export const scheduleOf = ({ result }: ScheduleRun): Schedule | null => (result.ok ? result.schedule : null)

export type ApplyResult<TMeta> = ({ ok: true } & ProjectData<TMeta>) | { ok: false; message: string }

/** Null when a record cannot be changed because it is not what the change expects. */
const applyRecords = <T extends { id: string }>(
  records: readonly T[],
  changes: readonly RecordChange<T>[],
  /** The record as the chart sees it, after corrections. */
  correct: (id: string) => T | undefined,
): { ok: true; records: readonly T[] } | { ok: false; id: string } => {
  if (changes.length === 0) return { ok: true, records }
  const position = new Map<string, number>()
  records.forEach(({ id }, index) => {
    if (!position.has(id)) position.set(id, index)
  })
  const next: (T | null)[] = [...records]
  let hasChanged = false
  for (const { before, after } of changes) {
    const id = before?.id ?? after?.id ?? ''
    const index = position.get(id)
    const current = index === undefined ? null : (next[index] ?? null)
    if (isEqualData(current, after)) continue
    if (!isEqualData(current, before) && !(before && isEqualData(correct(id), before))) return { ok: false, id }
    hasChanged = true
    if (index === undefined) {
      position.set(id, next.length)
      next.push(after)
    } else {
      next[index] = after
    }
  }
  return { ok: true, records: hasChanged ? next.filter((record) => record !== null) : records }
}

const applyOrder = <T extends { id: string }>(records: readonly T[], moves: readonly RowMove[]): readonly T[] => {
  if (moves.length === 0) return records
  const END = records.length
  const next = records.map((_, index) => index + 1)
  const previous = records.map((_, index) => index - 1)
  next.push(-1)
  previous.push(END - 1)
  let first = 0
  const position = new Map<string, number>()
  records.forEach(({ id }, index) => {
    if (!position.has(id)) position.set(id, index)
  })
  const connect = (from: number, to: number): void => {
    if (from === -1) first = to
    else next[from] = to
    previous[to] = from
  }
  let hasChanged = false
  for (const { id, beforeId } of moves) {
    const row = position.get(id)
    const target = beforeId === null ? END : position.get(beforeId)
    if (row === undefined || target === undefined || row === target || next[row] === target) continue
    hasChanged = true
    connect(previous[row] ?? -1, next[row] ?? END)
    connect(previous[target] ?? -1, row)
    connect(row, target)
  }
  if (!hasChanged) return records
  const ordered: T[] = []
  for (let index = first; index !== END; index = next[index] ?? END) {
    const record = records[index]
    if (record) ordered.push(record)
  }
  return ordered
}

/**
 * Applies a change set to a project. Nothing is applied when a record is not what the change set
 * expects. Records that already have their new content are left as they are, so applying a change
 * set twice is harmless. The input is not changed.
 */
export const applyChangeSet = <TMeta>(data: ProjectData<TMeta>, changes: ChangeSet<TMeta>): ApplyResult<TMeta> => {
  let checked: Map<TaskId, GanttTask<TMeta>> | null = null
  const correctTask = (id: TaskId): GanttTask<TMeta> | undefined => {
    checked ??= new Map(validateProject(data.tasks, []).tasks.map((task) => [task.id, task]))
    return checked.get(id)
  }
  const tasks = applyRecords(data.tasks, changes.tasks, correctTask)
  if (!tasks.ok) return { ok: false, message: `The task "${tasks.id}" was changed by someone else.` }
  const dependencies = applyRecords(data.dependencies, changes.dependencies, () => undefined)
  if (!dependencies.ok) return { ok: false, message: `The dependency "${dependencies.id}" was changed by someone else.` }
  return { ok: true, tasks: applyOrder(tasks.records, changes.order), dependencies: dependencies.records }
}

export type ChangeSetResult<TMeta> =
  | { ok: true; data: ProjectData<TMeta>; schedule: Schedule }
  | { ok: false; message: string }

/**
 * For a server: applies a change set that came from a browser, and checks that the project is still
 * valid and that the dates in the change set are the ones that follow from it.
 */
export const validateChangeSet = <TMeta>(project: Project<TMeta>, changes: ChangeSet<TMeta>): ChangeSetResult<TMeta> => {
  const applied = applyChangeSet(project, changes)
  if (!applied.ok) return applied
  const { tasks, dependencies } = applied
  const before = startSchedule(project)
  const after = startSchedule({ ...project, tasks, dependencies }, before.calendar)
  const known = new Set(before.result.problems.map(({ record, id, message }) => JSON.stringify([record, id, message])))
  const problem = after.result.problems.find(({ record, id, message }) => !known.has(JSON.stringify([record, id, message])))
  if (problem) return { ok: false, message: `The ${problem.record} "${problem.id}" is not valid. ${problem.message}` }
  if (!after.result.ok) return { ok: false, message: `The project cannot be scheduled: ${after.result.failure.reason}.` }

  const byId = (moved: readonly MovedTask[]): Record<string, unknown> => Object.fromEntries(moved.map((task) => [task.id, task]))
  if (!isEqualData(byId(findMoved(scheduleOf(before), after.result.schedule)), byId(changes.moved))) {
    return { ok: false, message: 'The dates in the change do not match the schedule.' }
  }
  return { ok: true, data: { tasks, dependencies }, schedule: after.result.schedule }
}
