import type { Dependency, DependencyType, GanttTask, TaskId } from '../engine/types.ts'

export interface NewLink {
  fromId: TaskId
  toId: TaskId
  type: DependencyType
}

/** Whether `targetId` comes after `startId` along the dependencies. */
const leadsTo = (dependencies: readonly Dependency[], startId: TaskId, targetId: TaskId): boolean => {
  const nextOf = new Map<TaskId, TaskId[]>()
  for (const { fromId, toId } of dependencies) {
    const next = nextOf.get(fromId)
    if (next) next.push(toId)
    else nextOf.set(fromId, [toId])
  }
  const reached = new Set([startId])
  for (const id of reached) {
    if (id === targetId) return true
    for (const next of nextOf.get(id) ?? []) reached.add(next)
  }
  return false
}

/** Why two tasks cannot be linked like this, in words for the user. Null when they can. */
export const findLinkProblem = (
  tasks: readonly GanttTask[],
  dependencies: readonly Dependency[],
  { fromId, toId, type }: NewLink,
): string | null => {
  const from = tasks.find(({ id }) => id === fromId)
  const to = tasks.find(({ id }) => id === toId)
  if (!from || !to) return 'One of the tasks does not exist any more.'
  if (from === to) return `“${to.name}” cannot depend on itself.`
  const summary = [from, to].find(({ kind }) => kind === 'summary')
  if (summary) return `“${summary.name}” is a summary, and summaries cannot have dependencies.`
  if (dependencies.some((link) => link.fromId === fromId && link.toId === toId && link.type === type)) {
    return `“${from.name}” and “${to.name}” already have a dependency of this type.`
  }
  if (leadsTo(dependencies, toId, fromId)) {
    return `“${from.name}” already depends on “${to.name}”, so this would make a circle.`
  }
  return null
}
