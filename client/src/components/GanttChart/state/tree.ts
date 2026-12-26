import type { GanttTask, TaskId } from '../engine/types.ts'

export interface TreeRow {
  task: GanttTask
  /** 1 at the top. */
  level: number
  /** Counts all rows from 1, also those that are hidden, so that it stays the same when a summary closes. */
  number: number
  /** The place among its siblings, from 1. */
  position: number
  siblingCount: number
  hasChildren: boolean
}

export interface TaskTree {
  /** Every row from top to bottom, as if all summaries were open. */
  rows: readonly TreeRow[]
  rowOf: ReadonlyMap<TaskId, TreeRow>
  childrenOf: ReadonlyMap<TaskId | null, readonly GanttTask[]>
}

/** `tasks` must have been checked, so that every parent exists and there are no loops. */
export const buildTree = (tasks: readonly GanttTask[]): TaskTree => {
  const childrenOf = new Map<TaskId | null, GanttTask[]>()
  for (const task of tasks) {
    const siblings = childrenOf.get(task.parentId)
    if (siblings) siblings.push(task)
    else childrenOf.set(task.parentId, [task])
  }
  const rows: TreeRow[] = []
  const open: { siblings: readonly GanttTask[]; next: number }[] = [{ siblings: childrenOf.get(null) ?? [], next: 0 }]
  while (open.length > 0) {
    const level = open.at(-1)
    const task = level?.siblings[level.next]
    if (!level || !task) {
      open.pop()
      continue
    }
    level.next += 1
    const children = childrenOf.get(task.id) ?? []
    rows.push({
      task,
      level: open.length,
      number: rows.length + 1,
      position: level.next,
      siblingCount: level.siblings.length,
      hasChildren: children.length > 0,
    })
    if (children.length > 0) open.push({ siblings: children, next: 0 })
  }
  return { rows, rowOf: new Map(rows.map((row) => [row.task.id, row])), childrenOf }
}

/** Rows whose ancestors are all open. `expanded` is null when everything is open. */
export const visibleRows = ({ rows }: TaskTree, expanded: ReadonlySet<TaskId> | null): readonly TreeRow[] => {
  if (!expanded) return rows
  let closedLevel = Number.POSITIVE_INFINITY
  return rows.filter(({ task, level, hasChildren }) => {
    if (level > closedLevel) return false
    closedLevel = hasChildren && !expanded.has(task.id) ? level : Number.POSITIVE_INFINITY
    return true
  })
}

/** The row that stands for each task: its own, or that of the closed summary around it. */
export const shownRows = (tasks: readonly GanttTask[], rows: readonly TreeRow[]): ReadonlyMap<TaskId, number> => {
  const shown = new Map(rows.map(({ task }, index) => [task.id, index]))
  const parentOf = new Map(tasks.map(({ id, parentId }) => [id, parentId]))
  const found = new Map<TaskId, number>()
  for (const { id } of tasks) {
    let current: TaskId | null = id
    while (current !== null && !shown.has(current)) current = parentOf.get(current) ?? null
    const row = current === null ? undefined : shown.get(current)
    if (row !== undefined) found.set(id, row)
  }
  return found
}

/** The IDs along with everything below them. */
export const withDescendants = ({ childrenOf }: TaskTree, ids: Iterable<TaskId>): Set<TaskId> => {
  const found = new Set(ids)
  for (const id of found) for (const child of childrenOf.get(id) ?? []) found.add(child.id)
  return found
}

/** The chosen rows from top to bottom, without those that are below another chosen one. */
export const topmost = ({ rows, rowOf }: TaskTree, ids: ReadonlySet<TaskId>): TreeRow[] =>
  rows.filter(({ task }) => {
    if (!ids.has(task.id)) return false
    let { parentId } = task
    while (parentId !== null) {
      if (ids.has(parentId)) return false
      parentId = rowOf.get(parentId)?.task.parentId ?? null
    }
    return true
  })
