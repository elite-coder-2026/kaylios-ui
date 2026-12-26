import type { CompiledCalendar } from './calendar.ts'
import { durationMs } from './forward.ts'
import type { Placement } from './forward.ts'
import type { Graph, Link } from './graph.ts'
import { parseInstant } from './instant.ts'

export interface BackwardContext {
  graph: Graph
  calendar: CompiledCalendar
  /** The position at which the last task ends. */
  projectEnd: number
}

/** The latest end of a task that still lets a task after it end by `lateEnd`. */
const latestEndFor = ({ dependency: { type }, lagMs }: Link, duration: number, nextDuration: number, lateEnd: number): number => {
  const leavesEnd = type === 'FS' || type === 'FF'
  const entersEnd = type === 'FF' || type === 'SF'
  return lateEnd - (entersEnd ? 0 : nextDuration) - lagMs + (leavesEnd ? 0 : duration)
}

/**
 * The latest position at which one task may end without delaying the project or missing a deadline,
 * given the late ends of the tasks after it. Null for a summary.
 */
export const findLateEnd = (
  { graph, calendar, projectEnd }: BackwardContext,
  index: number,
  lateEnds: readonly (number | null)[],
): number | null => {
  const task = graph.tasks[index]
  if (!task || task.kind === 'summary') return null
  const duration = durationMs(task)
  let latest = projectEnd
  for (const link of graph.outgoing[index] ?? []) {
    const next = graph.tasks[link.to]
    const lateEnd = lateEnds[link.to]
    if (!next || lateEnd === null || lateEnd === undefined) continue
    latest = Math.min(latest, latestEndFor(link, duration, durationMs(next), lateEnd))
  }
  const constraint = task.scheduling.mode === 'auto' ? task.scheduling.constraint : undefined
  if (constraint?.type === 'finishNoLaterThan') {
    latest = Math.min(latest, calendar.positionOf(parseInstant(constraint.date) ?? Number.NaN))
  }
  return latest
}

export const findProjectEnd = (placements: readonly (Placement | null)[]): number | null =>
  placements.reduce<number | null>(
    (latest, placement) => (placement && (latest === null || placement.end > latest) ? placement.end : latest),
    null,
  )

/** `order` must come from `sortGraph`. */
export const backwardPass = (context: BackwardContext, order: readonly number[]): (number | null)[] => {
  const lateEnds: (number | null)[] = context.graph.tasks.map(() => null)
  for (const index of order.toReversed()) lateEnds[index] = findLateEnd(context, index, lateEnds)
  return lateEnds
}
