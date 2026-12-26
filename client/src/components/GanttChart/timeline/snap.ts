import { isSupportedInstant, toSupportedInstant } from '../engine/calendar.ts'
import type { CompiledCalendar } from '../engine/calendar.ts'
import { MINUTE_MS } from '../engine/instant.ts'
import type { EpochMs } from '../engine/instant.ts'
import { nextWorkingMinute, previousWorkingEnd } from '../engine/workingTime.ts'
import { unitAround } from './timeScale'
import type { TimeUnit, ZoomLevel } from './timeScale'

/** Finer than the header when zoomed out, so that a task can still be put on any day or week. */
export const SNAP_UNITS: Record<ZoomLevel, TimeUnit> = { hour: 'hour', day: 'day', week: 'day', month: 'day', quarter: 'week' }

export interface SnapGrid {
  calendar: CompiledCalendar
  unit: TimeUnit
}

/** Which edge of a bar is placed. Work starts at an opening and ends at a close. */
export type BarEdge = 'start' | 'end'

const align = ({ calendar }: SnapGrid, edge: BarEdge, instant: EpochMs): EpochMs => {
  const supported = toSupportedInstant(instant)
  return edge === 'start' ? nextWorkingMinute(calendar, supported) : previousWorkingEnd(calendar, supported)
}

/** The nearest place on the grid where a bar can start or end. */
export const snapEdge = (grid: SnapGrid, edge: BarEdge, instant: EpochMs): EpochMs => {
  const { before, after } = unitAround(instant, grid.unit, grid.calendar.timeZone)
  const [earlier, later] = [align(grid, edge, before), align(grid, edge, after)]
  return Math.abs(instant - earlier) <= Math.abs(later - instant) ? earlier : later
}

/** The nearest working minute, without the grid. */
export const freeEdge = (grid: SnapGrid, edge: BarEdge, instant: EpochMs): EpochMs =>
  align(grid, edge, Math.round(instant / MINUTE_MS) * MINUTE_MS)

/** The next place on the grid in a direction. Stays where it is at the limits of the supported years. */
export const stepEdge = (grid: SnapGrid, edge: BarEdge, from: EpochMs, direction: -1 | 1): EpochMs => {
  let at = from
  for (;;) {
    const { before, after } = unitAround(at, grid.unit, grid.calendar.timeZone)
    at = direction === 1 ? after : before < at ? before : unitAround(at - 1, grid.unit, grid.calendar.timeZone).before
    if (!isSupportedInstant(at)) return from
    const aligned = align(grid, edge, at)
    if ((aligned - from) * direction > 0) return aligned
  }
}
