import type { CompiledCalendar } from '../engine/calendar.ts'
import type { EpochMs } from '../engine/instant.ts'
import type { Schedule } from '../engine/schedule.ts'
import type { GanttTask, SummaryTask, TaskId } from '../engine/types.ts'
import { moveScheduling, setStart } from './commands'
import type { Command, CommandContext, CommandResult } from './commands'
import { buildTree, withDescendants } from './tree'

const NO_SCHEDULE = 'The project has no schedule yet.'
const quote = (name: string): string => `“${name}”`
const refuse = (reason: string): CommandResult => ({ ok: false, reason })

const constraintOf = (task: GanttTask) =>
  task.kind !== 'summary' && task.scheduling.mode === 'auto' ? task.scheduling.constraint : undefined
const isFixed = (task: GanttTask): boolean =>
  task.kind !== 'summary' && (task.scheduling.mode === 'manual' || constraintOf(task)?.type === 'mustStartOn')

const withStart = (task: GanttTask, start: EpochMs): GanttTask => {
  if (task.kind === 'summary') return task
  const scheduling = moveScheduling(task.scheduling, start)
  return scheduling ? { ...task, scheduling } : task
}

/** Names what keeps a task from starting at `start`: the rule that asks for the latest date. */
const describeHold = ({ tasks, dependencies, reschedule }: CommandContext, id: TaskId, start: EpochMs): string => {
  // A fixed task reports every rule that its date breaks.
  const fixed = tasks.map((task): GanttTask =>
    task.id === id && task.kind !== 'summary' ? { ...task, scheduling: { mode: 'manual', start: new Date(start).toISOString() } } : task,
  )
  let longest = 0
  let fromId: TaskId | undefined
  for (const conflict of reschedule(fixed)?.tasks.get(id)?.conflicts ?? []) {
    if (conflict.type === 'nonWorkingStart' || conflict.type === 'deadline' || conflict.minutes <= longest) continue
    longest = conflict.minutes
    fromId = conflict.type === 'dependency' ? dependencies.find((link) => link.id === conflict.dependencyId)?.fromId : undefined
  }
  const from = tasks.find((task) => task.id === fromId)
  return from ? `Held back by its dependency on ${quote(from.name)}.` : 'It cannot start before the project does.'
}

interface Shifted {
  tasks: readonly GanttTask[]
  /** The task that ends up latest compared with where it should be, and by how much. */
  latest: { id: TaskId; target: EpochMs; by: number } | null
}

/**
 * Moves tasks by the same amount of working time. Tasks that follow others move along on their own,
 * so only those that would be left behind get a new date.
 */
const shiftTogether = (
  { tasks: before, dependencies, reschedule }: CommandContext,
  calendar: CompiledCalendar,
  schedule: Schedule,
  chosen: readonly GanttTask[],
  delta: number,
): Shifted | null => {
  const targets = new Map(
    chosen.flatMap((task) => {
      const start = schedule.tasks.get(task.id)?.start
      if (start === undefined) return []
      const old = calendar.positionOf(start)
      const position = old + delta
      // A milestone at the close of a day stays at a close.
      const side = task.kind === 'milestone' && calendar.instantAt(old, 'close') === start ? 'close' : 'open'
      return [[task.id, { position, instant: calendar.instantAt(position, side) }] as const]
    }),
  )
  const pin = (tasks: readonly GanttTask[], ids: ReadonlySet<TaskId>): readonly GanttTask[] =>
    tasks.map((task) => {
      const target = ids.has(task.id) ? targets.get(task.id) : undefined
      return target ? withStart(task, target.instant) : task
    })

  const holdsBack = (task: GanttTask): boolean => {
    const constraint = constraintOf(task)
    const target = targets.get(task.id)
    return constraint?.type === 'startNoEarlierThan' && target !== undefined && Date.parse(constraint.date) > target.instant
  }
  let tasks = pin(before, new Set(chosen.filter((task) => isFixed(task) || holdsBack(task)).map(({ id }) => id)))
  for (;;) {
    const next = reschedule(tasks)
    if (!next) return null
    const early = new Set<TaskId>()
    let latest: Shifted['latest'] = null
    for (const [id, { position, instant }] of targets) {
      const start = next.tasks.get(id)?.start
      if (start === undefined) continue
      const by = calendar.positionOf(start) - position
      if (by < 0) early.add(id)
      if (by > (latest?.by ?? 0)) latest = { id, target: instant, by }
    }
    if (early.size === 0) return { tasks, latest }
    // Those that follow another early one may move along with it. Each round settles at least one task.
    const following = new Set(dependencies.flatMap(({ fromId, toId }) => (early.has(fromId) && early.has(toId) ? [toId] : [])))
    tasks = pin(tasks, new Set([...early].filter((id) => !following.has(id))))
  }
}

const moveSummary = (context: CommandContext, calendar: CompiledCalendar, schedule: Schedule, summary: SummaryTask, start: EpochMs): CommandResult => {
  const { tasks, dependencies } = context
  const label = `Move ${quote(summary.name)}`
  const unchanged: CommandResult = { ok: true, label, tasks, dependencies }
  const old = schedule.tasks.get(summary.id)?.start
  if (old === undefined) return refuse(`${quote(summary.name)} has no dates, because there are no tasks in it.`)
  const inside = withDescendants(buildTree(tasks), [summary.id])
  const chosen = tasks.filter((task) => inside.has(task.id) && task.kind !== 'summary' && !task.readOnly)
  if (chosen.length === 0) return refuse(`Everything in ${quote(summary.name)} is read-only.`)
  const held = chosen.find((task) => constraintOf(task)?.type === 'finishNoLaterThan')
  if (held) return refuse(`${quote(held.name)} in ${quote(summary.name)} has a deadline. Remove or change the deadline first.`)

  const wanted = calendar.positionOf(start) - calendar.positionOf(old)
  let delta = wanted
  let notes: string[] = []
  // When one task cannot go that far back, all of them stop, so that they stay together.
  while (delta !== 0) {
    const shifted = shiftTogether(context, calendar, schedule, chosen, delta)
    if (!shifted) return refuse(NO_SCHEDULE)
    const { latest } = shifted
    if (!latest || delta > 0) return { ok: true, label, tasks: shifted.tasks, dependencies, notes }
    const name = tasks.find(({ id }) => id === latest.id)?.name ?? ''
    notes = [`${quote(name)}: ${describeHold(context, latest.id, latest.target)}`]
    delta = Math.min(0, delta + latest.by)
  }
  return { ...unchanged, notes }
}

/**
 * Puts the start of a bar on a date. A task that its dependencies hold back stops where they let it,
 * and gets that date. A summary takes everything in it along.
 */
export const moveTo =
  (id: TaskId, start: EpochMs): Command =>
  (context) => {
    const { tasks, dependencies, schedule, calendar, reschedule } = context
    const task = tasks.find((candidate) => candidate.id === id)
    if (task && (!schedule || !calendar)) return refuse(NO_SCHEDULE)
    if (task?.kind === 'summary' && schedule && calendar) return moveSummary(context, calendar, schedule, task, start)
    const moved = setStart(id, start)(context)
    if (!moved.ok || !task || !schedule) return moved
    const reached = reschedule(moved.tasks)?.tasks.get(id)?.start ?? start
    const notes = reached > start && !isFixed(task) ? [describeHold(context, id, start)] : []
    if (reached === schedule.tasks.get(id)?.start) return { ok: true, label: moved.label, tasks, dependencies, notes }
    if (!isFixed(task)) notes.push('It will start no earlier than this date.')
    else if (constraintOf(task)) notes.push('It must start on this date.')
    return { ...(reached === start ? moved : setStart(id, reached)(context)), notes }
  }

/** Two changes as one action. The second one sees the dates after the first. */
export const inOrder =
  (first: Command, second: Command): Command =>
  (context) => {
    const start = first(context)
    if (!start.ok) return start
    const { tasks, dependencies } = start
    const end = second({ ...context, tasks, dependencies, schedule: context.reschedule(tasks) })
    return end.ok ? { ...end, label: tasks === context.tasks ? end.label : start.label, notes: [...(start.notes ?? []), ...(end.notes ?? [])] } : end
  }
