import { MINUTE_MS } from './instant.ts'
import type { Dependency, GanttTask, TaskId } from './types.ts'
import type { CheckedProject } from './validateProject.ts'

/** A dependency between two positions in the task list. */
export interface Link {
  dependency: Dependency
  from: number
  to: number
  lagMs: number
}

export interface Graph<TMeta = unknown> {
  tasks: readonly GanttTask<TMeta>[]
  indexOf: ReadonlyMap<TaskId, number>
  /** The links that end at each task, by its position in `tasks`. */
  incoming: readonly (readonly Link[])[]
  /** The links that start at each task. */
  outgoing: readonly (readonly Link[])[]
}

export const buildGraph = <TMeta>({
  tasks,
  dependencies,
}: Pick<CheckedProject<TMeta>, 'tasks' | 'dependencies'>): Graph<TMeta> => {
  const indexOf = new Map(tasks.map(({ id }, index) => [id, index]))
  const incoming: Link[][] = tasks.map(() => [])
  const outgoing: Link[][] = tasks.map(() => [])
  for (const dependency of dependencies) {
    const from = indexOf.get(dependency.fromId)
    const to = indexOf.get(dependency.toId)
    if (from === undefined || to === undefined) continue
    const link = { dependency, from, to, lagMs: Math.round(dependency.lagMinutes * MINUTE_MS) }
    outgoing[from]?.push(link)
    incoming[to]?.push(link)
  }
  return { tasks, indexOf, incoming, outgoing }
}

/** The tasks of a cycle in the order of its dependencies. The last one leads back to the first. */
export type OrderResult = { ok: true; order: number[] } | { ok: false; cycle: TaskId[] }

/** Puts every task after the tasks it depends on. Uses no recursion, so long chains are safe. */
export const sortGraph = ({ tasks, incoming, outgoing }: Graph): OrderResult => {
  const waitingFor = incoming.map((links) => links.length)
  const order = waitingFor.flatMap((count, index) => (count === 0 ? [index] : []))
  // The list grows while it is read.
  for (const index of order) {
    for (const { to } of outgoing[index] ?? []) {
      const left = (waitingFor[to] ?? 0) - 1
      waitingFor[to] = left
      if (left === 0) order.push(to)
    }
  }
  if (order.length === tasks.length) return { ok: true, order }

  // Every task that is left waits for another one that is left, so walking back must repeat a task.
  const isLeft = (index: number): boolean => (waitingFor[index] ?? 0) > 0
  const path: number[] = []
  const seenAt = new Map<number, number>()
  let current: number | undefined = waitingFor.findIndex((count) => count > 0)
  while (current !== undefined && !seenAt.has(current)) {
    seenAt.set(current, path.length)
    path.push(current)
    current = incoming[current]?.find(({ from }) => isLeft(from))?.from
  }
  const loop = path.slice(current === undefined ? 0 : seenAt.get(current)).reverse()
  return { ok: false, cycle: loop.flatMap((index) => tasks[index]?.id ?? []) }
}
