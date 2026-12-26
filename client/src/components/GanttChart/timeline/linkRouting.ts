import type { ScheduledTask } from '../engine/rollup.ts'
import type { DependencyType, GanttTask } from '../engine/types.ts'
import { BAR_HEIGHT, BAR_TOP, MIN_BAR_WIDTH, ROW_HEIGHT } from './metrics'
import type { TimeScale } from './timeScale'

/** The end of a bar that a link is tied to. */
export type BarSide = 'start' | 'end'

const SIDES: Record<DependencyType, { from: BarSide; to: BarSide }> = {
  FS: { from: 'end', to: 'start' },
  SS: { from: 'start', to: 'start' },
  FF: { from: 'end', to: 'end' },
  SF: { from: 'start', to: 'end' },
}
export const sidesOf = (type: DependencyType): { from: BarSide; to: BarSide } => SIDES[type]
export const typeBetween = (from: BarSide, to: BarSide): DependencyType =>
  from === 'end' ? (to === 'start' ? 'FS' : 'FF') : to === 'start' ? 'SS' : 'SF'

export interface Point {
  x: number
  y: number
}

/** Where a link meets a bar. */
export interface LinkEnd {
  x: number
  /** The row, from 0. */
  row: number
  side: BarSide
}

/** How far a link goes straight out of a bar, and straight into one. */
const STUB = 10
const ARROW = 5

export const middleOf = (row: number): number => row * ROW_HEIGHT + BAR_TOP + BAR_HEIGHT / 2

/** Where a bar starts and ends on the timeline, as it is drawn. A milestone has its centre at its date. */
export const edgesOf = (scale: TimeScale, kind: GanttTask['kind'], { start, end }: Pick<ScheduledTask, 'start' | 'end'>): Record<BarSide, number> => {
  const from = scale.toX(start)
  if (kind === 'milestone') return { start: from - BAR_HEIGHT / 2, end: from + BAR_HEIGHT / 2 }
  return { start: from, end: Math.max(scale.toX(end), from + MIN_BAR_WIDTH) }
}

/**
 * The corners of a link with right angles only. It leaves and enters bars from outside. When there is
 * no room for one straight line down, it goes back between two rows.
 */
export const routeLink = (from: LinkEnd, to: LinkEnd): Point[] => {
  const [fromY, toY] = [middleOf(from.row), middleOf(to.row)]
  const out = from.x + (from.side === 'end' ? STUB : -STUB)
  const into = to.x + (to.side === 'end' ? STUB : -STUB)
  const first = { x: from.x, y: fromY }
  const last = { x: to.x, y: toY }
  const isSameSide = from.side === to.side
  const hasRoom = isSameSide || (from.side === 'end' ? out <= into : out >= into)
  if (hasRoom) {
    const x = !isSameSide ? out : from.side === 'end' ? Math.max(out, into) : Math.min(out, into)
    return [first, { x, y: fromY }, { x, y: toY }, last]
  }
  const between = (to.row > from.row ? from.row + 1 : from.row) * ROW_HEIGHT
  return [first, { x: out, y: fromY }, { x: out, y: between }, { x: into, y: between }, { x: into, y: toY }, last]
}

const at = ({ x, y }: Point): string => `${Math.round(x)} ${Math.round(y)}`

/** The path of a link, with an arrow at its end. */
export const drawLink = (points: readonly Point[], side: BarSide): string => {
  const tip = points.at(-1)
  if (!tip) return ''
  const back = tip.x + (side === 'end' ? ARROW : -ARROW)
  return `M${points.map(at).join('L')}M${at({ x: back, y: tip.y - ARROW })}L${at(tip)}L${at({ x: back, y: tip.y + ARROW })}`
}

export interface Area {
  left: number
  right: number
  top: number
  bottom: number
}

/** Whether any part of a route is inside an area. */
export const crossesArea = (points: readonly Point[], { left, right, top, bottom }: Area): boolean =>
  points.some((point, index) => {
    const next = points[index + 1]
    return (
      next !== undefined &&
      Math.max(point.x, next.x) >= left &&
      Math.min(point.x, next.x) <= right &&
      Math.max(point.y, next.y) >= top &&
      Math.min(point.y, next.y) <= bottom
    )
  })

/** How far outside a bar a link can still be dropped on it. */
const REACH = 22

/** The end of a bar that is nearest to a place on its row. Null when the bar is too far away. */
export const sideAt = ({ start, end }: Record<BarSide, number>, x: number): BarSide | null => {
  if (x < start - REACH || x > end + REACH) return null
  return x - start <= end - x ? 'start' : 'end'
}
