import type { BreakSide, CompiledCalendar } from './calendar.ts'
import type { Graph, Link } from './graph.ts'
import { MINUTE_MS, parseInstant } from './instant.ts'
import type { EpochMs } from './instant.ts'
import type { GanttTask, IsoInstant } from './types.ts'

/** `minutes` is by how many working minutes the rule is broken. */
export type Conflict =
  | { type: 'nonWorkingStart' }
  | { type: 'beforeProjectStart'; minutes: number }
  | { type: 'dependency'; dependencyId: string; minutes: number }
  | { type: 'deadline'; minutes: number }

/**
 * Where a task goes, as positions on the calendar's line of working time. Friday's close and
 * Monday's opening are the same position, so all scheduling rules are plain arithmetic.
 */
export interface Placement {
  start: number
  /** The same as `start` for a milestone. */
  end: number
  /** On which side of a break a milestone sits. Work always starts at an opening and ends at a close. */
  milestoneSide: BreakSide
  conflicts: Conflict[]
}

interface Limit {
  /** The earliest position at which the task may start. */
  start: number
  side: BreakSide
}

export const durationMs = (task: GanttTask): number =>
  task.kind === 'task' ? Math.round(task.durationMinutes * MINUTE_MS) : 0

/** The earliest start that a dependency allows. */
const limitOf = ({ dependency: { type }, lagMs }: Link, from: GanttTask, placed: Placement, duration: number): Limit => {
  const leavesEnd = type === 'FS' || type === 'FF'
  const entersEnd = type === 'FF' || type === 'SF'
  const ownSide = leavesEnd ? 'close' : 'open'
  const side = from.kind === 'milestone' ? placed.milestoneSide : ownSide
  return {
    start: (leavesEnd ? placed.end : placed.start) + lagMs - (entersEnd ? duration : 0),
    side: lagMs === 0 ? side : lagMs > 0 ? 'close' : 'open',
  }
}

interface DateLimit extends Limit {
  isWorkingTime: boolean
}

const readDate = (calendar: CompiledCalendar, text: IsoInstant, task: GanttTask): DateLimit => {
  const instant = parseInstant(text) ?? Number.NaN
  const start = calendar.positionOf(instant)
  // A milestone may sit exactly at the close of a day. Work cannot start there.
  const isClose = task.kind === 'milestone' && calendar.instantAt(start, 'close') === instant
  return {
    start,
    side: isClose ? 'close' : 'open',
    isWorkingTime: isClose || calendar.instantAt(start, 'open') === instant,
  }
}

/** Of two limits at the same position, the later side of the break respects both. */
const laterOf = (a: Limit, b: Limit): Limit => {
  if (a.start !== b.start) return a.start > b.start ? a : b
  return a.side === 'open' ? a : b
}

export interface ForwardContext {
  graph: Graph
  calendar: CompiledCalendar
  /** The position of the project's start. */
  projectStart: number
}

/** Places one task, given the placements of the tasks it depends on. Null for a summary. */
export const placeTask = (
  { graph, calendar, projectStart }: ForwardContext,
  index: number,
  placements: readonly (Placement | null)[],
): Placement | null => {
  const task = graph.tasks[index]
  if (!task || task.kind === 'summary') return null
  const duration = durationMs(task)
  const { scheduling } = task
  const constraint = scheduling.mode === 'auto' ? scheduling.constraint : undefined
  const fixedDate =
    scheduling.mode === 'manual' ? scheduling.start : constraint?.type === 'mustStartOn' ? constraint.date : null

  const limits = (graph.incoming[index] ?? []).flatMap((link) => {
    const from = graph.tasks[link.from]
    const placed = placements[link.from]
    return from && placed ? [{ dependencyId: link.dependency.id, ...limitOf(link, from, placed, duration) }] : []
  })

  const conflicts: Conflict[] = []
  let chosen: Limit
  if (fixedDate === null) {
    chosen = limits.reduce<Limit>(laterOf, { start: projectStart, side: 'open' })
    if (constraint?.type === 'startNoEarlierThan') chosen = laterOf(chosen, readDate(calendar, constraint.date, task))
  } else {
    const fixed = readDate(calendar, fixedDate, task)
    chosen = fixed
    if (!fixed.isWorkingTime) conflicts.push({ type: 'nonWorkingStart' })
    if (fixed.start < projectStart) {
      conflicts.push({ type: 'beforeProjectStart', minutes: (projectStart - fixed.start) / MINUTE_MS })
    }
    for (const { dependencyId, start } of limits) {
      if (fixed.start < start) {
        conflicts.push({ type: 'dependency', dependencyId, minutes: (start - fixed.start) / MINUTE_MS })
      }
    }
  }

  const end = chosen.start + duration
  if (constraint?.type === 'finishNoLaterThan') {
    const late = end - readDate(calendar, constraint.date, task).start
    if (late > 0) conflicts.push({ type: 'deadline', minutes: late / MINUTE_MS })
  }
  return { start: chosen.start, end, milestoneSide: chosen.side, conflicts }
}

/** Places every task as early as its rules allow. `order` must come from `sortGraph`. */
export const forwardPass = (context: ForwardContext, order: readonly number[]): (Placement | null)[] => {
  const placements: (Placement | null)[] = context.graph.tasks.map(() => null)
  for (const index of order) placements[index] = placeTask(context, index, placements)
  return placements
}

/** Throws a RangeError when the dates are outside the supported years. */
export const datesOf = (
  calendar: CompiledCalendar,
  task: GanttTask,
  { start, end, milestoneSide }: Placement,
): { start: EpochMs; end: EpochMs } => ({
  start: calendar.instantAt(start, task.kind === 'milestone' ? milestoneSide : 'open'),
  end: calendar.instantAt(end, task.kind === 'milestone' ? milestoneSide : 'close'),
})
