import type { Dependency, DependencyType, GanttTask, TaskId } from '../engine/types.ts'
import type { Command, CommandResult } from './commands'
import { findLinkProblem } from './links'
import type { NewLink } from './links'

const GONE: CommandResult = { ok: false, reason: 'This dependency does not exist any more.' }

const describe = (tasks: readonly GanttTask[], { fromId, toId }: Pick<Dependency, 'fromId' | 'toId'>): string => {
  const nameOf = (id: TaskId): string => `“${tasks.find((task) => task.id === id)?.name ?? ''}”`
  return `${nameOf(fromId)} to ${nameOf(toId)}`
}

export const addLink =
  (link: NewLink): Command =>
  ({ tasks, dependencies, createId }) => {
    const reason = findLinkProblem(tasks, dependencies, link)
    if (reason !== null) return { ok: false, reason }
    return { ok: true, label: `Link ${describe(tasks, link)}`, tasks, dependencies: [...dependencies, { ...link, id: createId(), lagMinutes: 0 }] }
  }

export const changeLink =
  (id: string, type: DependencyType, lagMinutes: number): Command =>
  ({ tasks, dependencies }) => {
    const old = dependencies.find((link) => link.id === id)
    if (!old) return GONE
    const changed = { ...old, type, lagMinutes }
    const reason = findLinkProblem(tasks, dependencies.filter((link) => link !== old), changed)
    if (reason !== null) return { ok: false, reason }
    const label = `Change the link from ${describe(tasks, old)}`
    return { ok: true, label, tasks, dependencies: dependencies.map((link) => (link === old ? changed : link)) }
  }

export const removeLink =
  (id: string): Command =>
  ({ tasks, dependencies }) => {
    const old = dependencies.find((link) => link.id === id)
    if (!old) return GONE
    return { ok: true, label: `Delete the link from ${describe(tasks, old)}`, tasks, dependencies: dependencies.filter((link) => link !== old) }
  }
