import type { CompiledCalendar } from '../engine/calendar.ts'
import { toIsoInstant } from '../engine/instant.ts'
import type { EpochMs } from '../engine/instant.ts'
import type { ProjectData, Schedule } from '../engine/schedule.ts'
import type { Assignee, Dependency, GanttTask, Scheduling, SummaryTask, TaskId, WorkTask } from '../engine/types.ts'
import { workingMinutesBetween } from '../engine/workingTime.ts'
import { findLinkProblem } from './links'
import type { Predecessor } from './predecessors'
import { buildTree, topmost, withDescendants } from './tree'

export interface CommandContext extends ProjectData {
  /** Null when the project cannot be scheduled, for example because of a cycle. */
  schedule: Schedule | null
  calendar: CompiledCalendar | null
  createId: () => string
  /** The schedule with other tasks. Null when they cannot be scheduled. */
  reschedule: (tasks: readonly GanttTask[]) => Schedule | null
}

export type CommandResult =
  | ({
      ok: true
      /** What happened, for undo and for messages. */
      label: string
      /** A task that should be open afterwards, to show what is in it. */
      expandId?: TaskId
      /** The task to go to afterwards. */
      focusId?: TaskId
      /** What the user should know while this is only a preview, one sentence each. */
      notes?: readonly string[]
    } & ProjectData)
  | { ok: false; reason: string }

/** One user action. It returns the new project or the reason why it cannot be done. */
export type Command = (context: CommandContext) => CommandResult

const refuse = (reason: string): CommandResult => ({ ok: false, reason })
const GONE = 'This task does not exist any more.'
const quote = (name: string): string => `“${name}”`
const nameAll = (tasks: readonly GanttTask[]): string =>
  tasks.length === 1 ? quote(tasks[0]?.name ?? '') : `${tasks.length} tasks`

const changeTask =
  (id: TaskId, change: (task: GanttTask, context: CommandContext) => { task: GanttTask; label: string } | string): Command =>
  (context) => {
    const { tasks, dependencies } = context
    const old = tasks.find((task) => task.id === id)
    if (!old) return refuse(GONE)
    const changed = change(old, context)
    if (typeof changed === 'string') return refuse(changed)
    return { ok: true, label: changed.label, tasks: tasks.map((task) => (task === old ? changed.task : task)), dependencies }
  }

export const rename = (id: TaskId, name: string): Command =>
  changeTask(id, (task) =>
    name.trim() === '' ? 'A task needs a name.' : { task: { ...task, name: name.trim() }, label: `Rename ${quote(task.name)}` },
  )

export const setDuration = (id: TaskId, durationMinutes: number): Command =>
  changeTask(id, (task) => {
    if (task.kind !== 'task') return `${quote(task.name)} has no duration of its own.`
    if (!(durationMinutes > 0)) return 'The duration must be more than 0.'
    return { task: { ...task, durationMinutes }, label: `Change the duration of ${quote(task.name)}` }
  })

export const setProgress = (id: TaskId, progress: number): Command =>
  changeTask(id, (task) => {
    if (task.kind !== 'task') return `${quote(task.name)} has no progress of its own.`
    if (!(progress >= 0 && progress <= 100)) return 'Progress must be from 0 to 100.'
    return { task: { ...task, progress }, label: `Change the progress of ${quote(task.name)}` }
  })

export const setComplete = (id: TaskId, complete: boolean): Command =>
  changeTask(id, (task) =>
    task.kind === 'milestone'
      ? { task: { ...task, complete }, label: `Mark ${quote(task.name)} as ${complete ? 'complete' : 'not complete'}` }
      : `${quote(task.name)} is not a milestone.`,
  )

export const setAssignees = (id: TaskId, assignees: Assignee[]): Command =>
  changeTask(id, (task) =>
    task.kind === 'task'
      ? { task: { ...task, assignees }, label: `Change who works on ${quote(task.name)}` }
      : `Only tasks with work can have assignees.`,
  )

/**
 * How a task is scheduled after the user gives it a new start. A task that must start on a date
 * keeps that rule. One with a deadline keeps the deadline, so it cannot be moved.
 */
export const moveScheduling = (scheduling: Scheduling, start: EpochMs): Scheduling | null => {
  const date = toIsoInstant(start)
  if (scheduling.mode === 'manual') return { mode: 'manual', start: date }
  if (scheduling.constraint?.type === 'finishNoLaterThan') return null
  const type = scheduling.constraint?.type === 'mustStartOn' ? 'mustStartOn' : 'startNoEarlierThan'
  return { mode: 'auto', constraint: { type, date } }
}

export const setStart = (id: TaskId, start: EpochMs): Command =>
  changeTask(id, (task) => {
    if (task.kind === 'summary') return `The dates of ${quote(task.name)} come from the tasks in it.`
    const scheduling = moveScheduling(task.scheduling, start)
    if (!scheduling) return `${quote(task.name)} has a deadline. Remove or change the deadline first.`
    return { task: { ...task, scheduling }, label: `Move ${quote(task.name)}` }
  })

export const setEnd = (id: TaskId, end: EpochMs): Command =>
  changeTask(id, (task, { schedule, calendar }) => {
    if (task.kind !== 'task') return `${quote(task.name)} has no end of its own.`
    const start = schedule?.tasks.get(id)?.start
    if (start === undefined || !calendar) return 'The project has no schedule yet.'
    const durationMinutes = workingMinutesBetween(calendar, start, end)
    if (durationMinutes <= 0) return 'There must be some working time between the start and the end.'
    return { task: { ...task, durationMinutes }, label: `Change the end of ${quote(task.name)}` }
  })

export const setPredecessors =
  (id: TaskId, predecessors: readonly Predecessor[]): Command =>
  ({ tasks, dependencies, createId }) => {
    const task = tasks.find((candidate) => candidate.id === id)
    if (!task) return refuse(GONE)
    const others = dependencies.filter(({ toId }) => toId !== id)
    const existing = dependencies.filter(({ toId }) => toId === id)
    const links: Dependency[] = []
    for (const predecessor of predecessors) {
      const link = { ...predecessor, toId: id }
      const problem = findLinkProblem(tasks, [...others, ...links], link)
      if (problem !== null) return refuse(problem)
      const old = existing.find(({ fromId, type }) => fromId === link.fromId && type === link.type)
      links.push(old?.lagMinutes === link.lagMinutes ? old : { ...link, id: old?.id ?? createId() })
    }
    const kept = new Map(links.map((link) => [link.id, link]))
    return {
      ok: true,
      label: `Change the predecessors of ${quote(task.name)}`,
      tasks,
      // Links that stay keep their place in the list.
      dependencies: [
        ...dependencies.flatMap((link) => (link.toId === id ? (kept.get(link.id) ?? []) : link)),
        ...links.filter((link) => !existing.some((old) => old.id === link.id)),
      ],
    }
  }

/** Takes a task out of the list and puts it back beside another one, or at the end. */
const place = (
  tasks: readonly GanttTask[],
  task: GanttTask,
  side: 'before' | 'after',
  targetId: TaskId | null,
): readonly GanttTask[] => {
  const others = tasks.filter(({ id }) => id !== task.id)
  const target = others.findIndex(({ id }) => id === targetId)
  return target === -1 ? [...others, task] : others.toSpliced(side === 'before' ? target : target + 1, 0, task)
}

const toSummary = ({ id, parentId, name, readOnly, meta }: GanttTask): SummaryTask => ({
  kind: 'summary',
  id,
  parentId,
  name,
  ...(readOnly === undefined ? {} : { readOnly }),
  ...(meta === undefined ? {} : { meta }),
})

export const indent =
  (ids: ReadonlySet<TaskId>): Command =>
  ({ tasks: before, dependencies }) => {
    const chosen = topmost(buildTree(before), ids).map(({ task }) => task)
    if (chosen.length === 0) return refuse(GONE)
    let tasks = before
    let expandId: TaskId | undefined
    for (const task of chosen) {
      const siblings = tasks.filter(({ parentId }) => parentId === task.parentId)
      const parent = siblings[siblings.findIndex(({ id }) => id === task.id) - 1]
      if (!parent) return refuse(`${quote(task.name)} cannot be indented, because there is no task above it at the same level.`)
      if (parent.kind !== 'summary') {
        if (dependencies.some(({ fromId, toId }) => fromId === parent.id || toId === parent.id)) {
          return refuse(
            `${quote(task.name)} cannot go under ${quote(parent.name)}. That would make ${quote(parent.name)} a summary, and summaries cannot have dependencies. Remove its dependencies first.`,
          )
        }
        tasks = tasks.map((other) => (other === parent ? toSummary(parent) : other))
      }
      const lastChild = tasks.findLast(({ parentId }) => parentId === parent.id)
      tasks = place(tasks, { ...task, parentId: parent.id }, 'after', lastChild?.id ?? parent.id)
      expandId = parent.id
    }
    return { ok: true, label: `Indent ${nameAll(chosen)}`, tasks, dependencies, expandId }
  }

export const outdent =
  (ids: ReadonlySet<TaskId>): Command =>
  ({ tasks: before, dependencies }) => {
    const chosen = topmost(buildTree(before), ids).map(({ task }) => task)
    if (chosen.length === 0) return refuse(GONE)
    let tasks = before
    // From the last one up, because each goes directly after its parent.
    for (const task of chosen.toReversed()) {
      const parent = tasks.find(({ id }) => id === task.parentId)
      if (!parent) return refuse(`${quote(task.name)} is already at the top level.`)
      tasks = place(tasks, { ...task, parentId: parent.parentId }, 'after', parent.id)
    }
    return { ok: true, label: `Outdent ${nameAll(chosen)}`, tasks, dependencies }
  }

export type DropPosition = 'before' | 'after' | 'inside'

/** Moves rows beside another row, or to the end of a summary. */
export const moveRows =
  (ids: ReadonlySet<TaskId>, targetId: TaskId, position: DropPosition): Command =>
  ({ tasks: before, dependencies }) => {
    const tree = buildTree(before)
    const chosen = topmost(tree, ids).map(({ task }) => task)
    const target = tree.rowOf.get(targetId)?.task
    if (chosen.length === 0 || !target) return refuse(GONE)
    if (withDescendants(tree, ids).has(targetId)) return refuse('A task cannot be moved into itself.')
    if (position === 'inside' && target.kind !== 'summary') return refuse(`${quote(target.name)} is not a summary.`)
    const parentId = position === 'inside' ? target.id : target.parentId
    const siblings = tree.childrenOf.get(target.id) ?? []
    let beside = position === 'inside' ? (siblings.findLast(({ id }) => !ids.has(id))?.id ?? target.id) : target.id
    let tasks = before
    for (const task of chosen) {
      const moved = task.parentId === parentId ? task : { ...task, parentId }
      tasks = place(tasks, moved, position === 'before' ? 'before' : 'after', beside)
      if (position !== 'before') beside = task.id
    }
    return { ok: true, label: `Move ${nameAll(chosen)}`, tasks, dependencies, expandId: position === 'inside' ? target.id : undefined }
  }

/** Moves rows past the sibling above or below them. */
export const shiftRows =
  (ids: ReadonlySet<TaskId>, direction: 'up' | 'down'): Command =>
  (context) => {
    const tree = buildTree(context.tasks)
    const chosen = topmost(tree, ids).map(({ task }) => task)
    const edge = direction === 'up' ? chosen[0] : chosen.at(-1)
    if (!edge) return refuse(GONE)
    if (chosen.some(({ parentId }) => parentId !== edge.parentId)) return refuse('Only tasks at the same level can be moved together.')
    const siblings = tree.childrenOf.get(edge.parentId) ?? []
    const target = siblings[siblings.findIndex(({ id }) => id === edge.id) + (direction === 'up' ? -1 : 1)]
    if (!target) return refuse(`${quote(edge.name)} is already the ${direction === 'up' ? 'first' : 'last'} at its level.`)
    return moveRows(ids, target.id, direction === 'up' ? 'before' : 'after')(context)
  }

/** Adds a task beside another one, or at the end of the project. */
export const addTask =
  (besideId: TaskId | null, side: 'above' | 'below'): Command =>
  ({ tasks, dependencies, calendar, createId }) => {
    const beside = tasks.find(({ id }) => id === besideId)
    if (besideId !== null && !beside) return refuse(GONE)
    const task: WorkTask = {
      kind: 'task',
      id: createId(),
      parentId: beside?.parentId ?? null,
      name: 'New task',
      durationMinutes: calendar?.standardDayMinutes ?? 480,
      progress: 0,
      scheduling: { mode: 'auto' },
    }
    return {
      ok: true,
      label: 'Add a task',
      tasks: place(tasks, task, side === 'above' ? 'before' : 'after', besideId),
      dependencies,
      focusId: task.id,
    }
  }

/** Copies rows with everything in them, and the dependencies between the copied tasks. */
export const duplicate =
  (ids: ReadonlySet<TaskId>): Command =>
  ({ tasks: before, dependencies, createId }) => {
    const tree = buildTree(before)
    const chosen = topmost(tree, ids).map(({ task }) => task)
    if (chosen.length === 0) return refuse(GONE)
    const newIds = new Map([...withDescendants(tree, chosen.map(({ id }) => id))].map((id) => [id, createId()]))
    let tasks = before
    for (const root of chosen) {
      const inside = withDescendants(tree, [root.id])
      const copies = before.flatMap((task): GanttTask[] => {
        if (!inside.has(task.id)) return []
        const copy = {
          ...task,
          id: newIds.get(task.id) ?? task.id,
          parentId: task === root ? task.parentId : (newIds.get(task.parentId ?? '') ?? null),
          name: task === root ? `${task.name} (copy)` : task.name,
          readOnly: undefined,
        }
        // The copy was never part of the original plan.
        return [copy.kind === 'summary' ? copy : { ...copy, baseline: undefined }]
      })
      const at = tasks.indexOf(root) + 1
      tasks = [...tasks.slice(0, at), ...copies, ...tasks.slice(at)]
    }
    const links = dependencies.flatMap((link) => {
      const fromId = newIds.get(link.fromId)
      const toId = newIds.get(link.toId)
      return fromId !== undefined && toId !== undefined ? [{ ...link, id: createId(), fromId, toId }] : []
    })
    return {
      ok: true,
      label: `Duplicate ${nameAll(chosen)}`,
      tasks,
      dependencies: [...dependencies, ...links],
      focusId: newIds.get(chosen[0]?.id ?? ''),
    }
  }

/** Deletes rows with everything in them, and the dependencies of all those tasks. */
export const deleteTasks =
  (ids: ReadonlySet<TaskId>): Command =>
  ({ tasks, dependencies }) => {
    const tree = buildTree(tasks)
    const chosen = topmost(tree, ids).map(({ task }) => task)
    if (chosen.length === 0) return refuse(GONE)
    const gone = withDescendants(tree, chosen.map(({ id }) => id))
    return {
      ok: true,
      label: `Delete ${nameAll(chosen)}`,
      tasks: tasks.filter(({ id }) => !gone.has(id)),
      dependencies: dependencies.filter(({ fromId, toId }) => !gone.has(fromId) && !gone.has(toId)),
    }
  }
