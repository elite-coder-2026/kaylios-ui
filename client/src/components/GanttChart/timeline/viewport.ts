import { toSupportedInstant } from '../engine/calendar.ts'
import type { CompiledCalendar, TimeSpan } from '../engine/calendar.ts'
import type { EpochMs } from '../engine/instant.ts'
import { parseInstant } from '../engine/instant.ts'
import type { Schedule } from '../engine/schedule.ts'
import type { GanttTask } from '../engine/types.ts'
import { createTimeScale, pxPerMs, ZOOM_LEVELS } from './timeScale'
import type { TimeScale, ZoomLevel } from './timeScale'

/** Free space before the tasks, in pixels. */
const PADDING = 300
/** Space that is left beside something that was scrolled to. */
export const LEAD = 32
const CHUNK = 1024
/** Browsers limit how large an element can be. A longer timeline scrolls in larger steps. */
const MAX_SCROLL_WIDTH = 8_000_000
/** Narrower breaks are not shaded, because they would only look like stripes. */
const MIN_SHADE_WIDTH = 10

export const baselineOf = (task: GanttTask): TimeSpan | null => {
  if (task.kind === 'summary' || !task.baseline) return null
  const from = parseInstant(task.baseline.start)
  const to = parseInstant(task.baseline.end)
  return from === null || to === null || to < from ? null : { from, to }
}

/** From the first start to the last end. Null without any dates. */
export const extentOf = (tasks: readonly GanttTask[], schedule: Schedule | null, withBaselines: boolean): TimeSpan | null => {
  let from = Number.POSITIVE_INFINITY
  let to = Number.NEGATIVE_INFINITY
  const include = (start: EpochMs, end: EpochMs): void => {
    from = Math.min(from, start)
    to = Math.max(to, end)
  }
  for (const { start, end } of schedule?.tasks.values() ?? []) include(start, end)
  if (withBaselines && schedule) {
    for (const task of tasks) {
      const baseline = baselineOf(task)
      if (baseline) include(baseline.from, baseline.to)
    }
  }
  return from <= to ? { from: toSupportedInstant(from), to: toSupportedInstant(to) } : null
}

/**
 * A scale for the tasks with space around them, for `reach`, and with a free pane after them. Any date of a task can so be
 * at the start of the pane, and stays there when other tasks move.
 */
export const fitScale = (zoom: ZoomLevel, extent: TimeSpan, reach: TimeSpan | null, paneWidth: number): TimeScale => {
  const factor = pxPerMs(zoom)
  const from = toSupportedInstant(Math.min(extent.from - PADDING / factor, reach?.from ?? extent.from))
  const to = toSupportedInstant(Math.max(extent.to + paneWidth / factor, reach?.to ?? extent.to))
  return createTimeScale(zoom, Math.min(from, to - paneWidth / factor), to)
}

/** Keeps the visible part inside the timeline. */
export const clampX = (x: number, scale: TimeScale, paneWidth: number): number => Math.max(0, Math.min(x, scale.width - paneWidth))

/** Translates between the timeline and its scrollbar, which may be shorter. */
export const scrollbarFor = (scale: TimeScale, paneWidth: number) => {
  const width = Math.min(scale.width, MAX_SCROLL_WIDTH)
  const ratio = width > paneWidth ? (scale.width - paneWidth) / (width - paneWidth) : 1
  return { width, toScroll: (x: number): number => x / ratio, toX: (scroll: number): number => scroll * ratio }
}

/** The part of the timeline that is rendered, in pixels. */
export interface RenderWindow {
  from: number
  width: number
}

/** Moves in large steps, so that most scrolling renders nothing again. Has a full step to spare on both sides. */
export const windowAt = (x: number, paneWidth: number): RenderWindow => ({
  from: (Math.floor(x / CHUNK) - 1) * CHUNK,
  width: (3 + Math.ceil(paneWidth / CHUNK)) * CHUNK,
})

export interface Placed {
  /** From the start of the window. */
  left: number
  width: number
}

/**
 * Where a span is drawn. It is cut off outside the window, because a bar that lasts years would be
 * millions of pixels wide when zoomed in.
 */
export const placeSpan = (scale: TimeScale, window: RenderWindow, from: EpochMs, to: EpochMs, minWidth = 0): Placed => {
  const start = scale.toX(from) - window.from
  const end = Math.max(scale.toX(to) - window.from, start + minWidth)
  const left = Math.max(0, Math.min(start, window.width))
  return { left, width: Math.max(0, Math.min(end, window.width)) - left }
}

export const windowSpan = (scale: TimeScale, window: RenderWindow): TimeSpan => ({
  from: toSupportedInstant(scale.toInstant(window.from)),
  to: toSupportedInstant(scale.toInstant(window.from + window.width)),
})

/** The breaks in a window that are wide enough to see. */
export const shadesIn = (calendar: CompiledCalendar, scale: TimeScale, window: RenderWindow): Placed[] => {
  const { from, to } = windowSpan(scale, window)
  const shades: Placed[] = []
  let last = from
  for (const span of [...calendar.workingSpans(from, to), { from: to, to }]) {
    if (span.from > last) {
      const placed = placeSpan(scale, window, last, span.from)
      if (placed.width >= MIN_SHADE_WIDTH) shades.push(placed)
    }
    last = Math.max(last, span.to)
  }
  return shades
}

/** The closest zoom level that shows all of a span. The farthest one if none does. */
export const zoomToShow = ({ from, to }: TimeSpan, paneWidth: number): ZoomLevel =>
  ZOOM_LEVELS.find((zoom) => (to - from) * pxPerMs(zoom) <= paneWidth - 2 * LEAD) ?? 'quarter'
