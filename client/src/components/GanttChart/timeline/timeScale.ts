import { DateTime } from 'luxon'
import type { EpochMs } from '../engine/instant.ts'
import { DAY_MS } from '../engine/instant.ts'

/** From close up to far away. */
export const ZOOM_LEVELS = ['hour', 'day', 'week', 'month', 'quarter'] as const
export type ZoomLevel = (typeof ZOOM_LEVELS)[number]
export type TimeUnit = ZoomLevel | 'year'

interface ZoomSettings {
  dayWidth: number
  /** The upper row of the header. */
  major: TimeUnit
}

/** The lower row of the header shows the unit that the zoom level is named after. */
const SETTINGS: Record<ZoomLevel, ZoomSettings> = {
  hour: { dayWidth: 24 * 48, major: 'day' },
  day: { dayWidth: 40, major: 'month' },
  week: { dayWidth: 12, major: 'month' },
  month: { dayWidth: 3, major: 'year' },
  quarter: { dayWidth: 1, major: 'year' },
}

export const pxPerMs = (zoom: ZoomLevel): number => SETTINGS[zoom].dayWidth / DAY_MS
export const majorUnit = (zoom: ZoomLevel): TimeUnit => SETTINGS[zoom].major

/** One level closer (-1) or farther away (1). Null at either end. */
export const nextZoom = (zoom: ZoomLevel, step: -1 | 1): ZoomLevel | null => ZOOM_LEVELS[ZOOM_LEVELS.indexOf(zoom) + step] ?? null

/** Maps instants to pixels from the start of the timeline, which is on the right in right-to-left layouts. */
export interface TimeScale {
  zoom: ZoomLevel
  from: EpochMs
  to: EpochMs
  width: number
  toX: (instant: EpochMs) => number
  toInstant: (x: number) => EpochMs
}

export const createTimeScale = (zoom: ZoomLevel, from: EpochMs, to: EpochMs): TimeScale => {
  const factor = pxPerMs(zoom)
  return {
    zoom,
    from,
    to,
    width: (to - from) * factor,
    toX: (instant) => (instant - from) * factor,
    toInstant: (x) => from + x / factor,
  }
}

const startOf = (instant: EpochMs, unit: TimeUnit, timeZone: string): DateTime =>
  DateTime.fromMillis(instant, { zone: timeZone }).startOf(unit)

const following = (start: DateTime, unit: TimeUnit): DateTime => {
  const later = start.plus({ [unit]: 1 })
  const next = later.startOf(unit)
  // Where clocks go back by less than an hour, the start of the hour may be the same moment again.
  return next > start ? next : later
}

/** Where each unit starts that touches a span, followed by where the last one ends. */
export const unitStarts = (unit: TimeUnit, from: EpochMs, to: EpochMs, timeZone: string): EpochMs[] => {
  let at = startOf(from, unit, timeZone)
  const starts = [at.toMillis()]
  while (at.toMillis() < to) {
    at = following(at, unit)
    starts.push(at.toMillis())
  }
  return starts
}

/** Where the unit around an instant starts, and where the next one does. */
export const unitAround = (instant: EpochMs, unit: TimeUnit, timeZone: string): { before: EpochMs; after: EpochMs } => {
  const start = startOf(instant, unit, timeZone)
  return { before: start.toMillis(), after: following(start, unit).toMillis() }
}

/** Writes the header cells of a zoom level. */
export const createUnitLabels = (locale: string | undefined, timeZone: string): ((unit: TimeUnit, zoom: ZoomLevel, start: EpochMs) => string) => {
  const formats = new Map<string, Intl.DateTimeFormat>()
  const write = (start: EpochMs, options: Intl.DateTimeFormatOptions): string => {
    const key = JSON.stringify(options)
    const format = formats.get(key) ?? new Intl.DateTimeFormat(locale, { ...options, timeZone })
    formats.set(key, format)
    return format.format(start)
  }
  return (unit, zoom, start) => {
    switch (unit) {
      case 'hour':
        return write(start, { hour: 'numeric' })
      case 'day':
        return zoom === 'hour'
          ? write(start, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
          : `${write(start, { weekday: 'narrow' })} ${write(start, { day: 'numeric' })}`
      case 'week':
        return write(start, { month: 'short', day: 'numeric' })
      case 'month':
        return write(start, zoom === 'month' ? { month: 'short' } : { year: 'numeric', month: 'long' })
      case 'quarter':
        return `Q${DateTime.fromMillis(start, { zone: timeZone }).quarter}`
      case 'year':
        return write(start, { year: 'numeric' })
    }
  }
}
