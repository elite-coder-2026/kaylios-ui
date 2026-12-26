import { addDays, nightsBetween } from '../../date-range-picker/calendarModel'
import type { CalendarDate, EventSpan, ResourceId, TimedSpan } from '../EventCalendar.types'
import { eventDates, eventInstants } from './eventSpans'
import { axisToInstant, instantToAxis } from './timeAxis'
import type { AxisDay, TimeAxis } from './timeAxis'
import { instantToLocal, localToInstant, MINUTE_MS, toIsoInstant } from './zonedTime'
import type { EpochMs } from './zonedTime'

/** Where the pointer or the keyboard is: on a whole day, or at a time of a day. */
export type GridPoint = (
  | { area: 'date'; date: CalendarDate }
  /** `position` is in axis minutes. */
  | { area: 'time'; date: CalendarDate; position: number }
) & {
  /** Null in the column for events without a resource, and absent in views without such columns. */
  resourceId?: ResourceId | null
}

/** Converts between positions and instants for the days of a time grid. */
export interface TimeScale {
  instantAt: (date: CalendarDate, position: number) => EpochMs
  positionOf: (date: CalendarDate, instant: EpochMs) => number
  /** The nearest, previous or next slot line. */
  snap: (position: number, round: 'nearest' | 'down' | 'up') => number
  length: number
}

export interface DragLimits {
  /** The time zone being shown. */
  timeZone: string
  slotMinutes: number
  minMinutes: number
  maxMinutes: number
}

export type ResizeEdge = 'start' | 'end'

/** The length of an all-day event that becomes a timed one. */
const CONVERTED_MINUTES = 60
const DAY_MINUTES = 1440

export const createTimeScale = (
  axis: TimeAxis,
  days: readonly AxisDay[],
  timeZone: string,
  slotMinutes: number,
): TimeScale => {
  const dayOf = (date: CalendarDate): AxisDay =>
    days.find((day) => day.date === date) ?? { date, change: null, missing: [] }
  return {
    length: axis.length,
    instantAt: (date, position) => axisToInstant(axis, dayOf(date), position, timeZone),
    positionOf: (date, instant) => {
      const local = instantToLocal(instant, timeZone)
      return local.date === date
        ? instantToAxis(axis, dayOf(date), instant, 'start', timeZone)
        : nightsBetween(date, local.date) * DAY_MINUTES + local.minutes - axis.dayStart
    },
    snap: (position, round) => {
      const rounding = { nearest: Math.round, down: Math.floor, up: Math.ceil }[round]
      return rounding((position + axis.dayStart) / slotMinutes) * slotMinutes - axis.dayStart
    },
  }
}

const timedAt = (start: EpochMs, minutes: number, timeZone: string): TimedSpan => ({
  kind: 'timed',
  start: toIsoInstant(start),
  end: toIsoInstant(start + minutes * MINUTE_MS),
  timeZone,
})

const minutesOf = (span: TimedSpan): number => (Date.parse(span.end) - Date.parse(span.start)) / MINUTE_MS

const clampMinutes = (minutes: number, { minMinutes, maxMinutes }: DragLimits): number =>
  Math.min(Math.max(minutes, minMinutes), maxMinutes)

/** Moves an event by whole days, keeping its clock time in the shown zone. */
export const shiftDays = (span: EventSpan, days: number, { timeZone }: DragLimits): EventSpan => {
  if (span.kind === 'allDay') {
    return { kind: 'allDay', startDate: addDays(span.startDate, days), endDate: addDays(span.endDate, days) }
  }
  const { date, minutes } = instantToLocal(Date.parse(span.start), timeZone)
  const start = days === 0 ? Date.parse(span.start) : localToInstant({ date: addDays(date, days), minutes }, timeZone)
  return timedAt(start, minutesOf(span), span.timeZone)
}

export const convertToTimed = (start: EpochMs, limits: DragLimits): TimedSpan =>
  timedAt(start, clampMinutes(CONVERTED_MINUTES, limits), limits.timeZone)

/** Covers the same dates that a timed event touches. */
export const convertToAllDay = (span: EventSpan, { timeZone }: DragLimits): EventSpan => {
  const { start, end } = eventDates(span, timeZone)
  return { kind: 'allDay', startDate: start, endDate: end }
}

/** The span of an event that was picked up at one point and is now held at another. */
export const moveSpan = (
  span: EventSpan,
  from: GridPoint,
  to: GridPoint,
  scale: TimeScale | null,
  limits: DragLimits,
): EventSpan => {
  const days = nightsBetween(from.date, to.date)
  if (span.kind === 'allDay' || from.area === 'date') {
    if (to.area === 'date' || !scale) return shiftDays(span, days, limits)
    return convertToTimed(scale.instantAt(to.date, scale.snap(to.position, 'down')), limits)
  }
  if (to.area === 'date' || !scale) return shiftDays(convertToAllDay(span, limits), days, limits)
  const distance = to.position - from.position
  // Sideways movement alone keeps a start that is not on a slot line.
  if (Math.abs(distance) < limits.slotMinutes / 2) return shiftDays(span, days, limits)
  const startPosition = scale.positionOf(from.date, Date.parse(span.start))
  const start = scale.instantAt(to.date, scale.snap(startPosition + distance, 'nearest'))
  return timedAt(start, minutesOf(span), span.timeZone)
}

const resizeTimed = (span: TimedSpan, edge: ResizeEdge, instant: EpochMs, limits: DragLimits): EventSpan => {
  const { start, end } = eventInstants(span, limits.timeZone)
  if (edge === 'end') return timedAt(start, clampMinutes((instant - start) / MINUTE_MS, limits), span.timeZone)
  const minutes = clampMinutes((end - instant) / MINUTE_MS, limits)
  return timedAt(end - minutes * MINUTE_MS, minutes, span.timeZone)
}

/** The span of an event whose edge is held at a point. The other edge does not move. */
export const resizeSpan = (
  span: EventSpan,
  edge: ResizeEdge,
  to: GridPoint,
  scale: TimeScale | null,
  limits: DragLimits,
): EventSpan => {
  if (span.kind === 'timed') {
    return to.area === 'time' && scale
      ? resizeTimed(span, edge, scale.instantAt(to.date, scale.snap(to.position, 'nearest')), limits)
      : span
  }
  if (edge === 'start') {
    const last = addDays(span.endDate, -1)
    return { ...span, startDate: to.date < last ? to.date : last }
  }
  return { ...span, endDate: addDays(to.date > span.startDate ? to.date : span.startDate, 1) }
}

/** The span between two points on empty space, in either direction. */
export const createSpan = (
  from: GridPoint,
  to: GridPoint,
  scale: TimeScale | null,
  limits: DragLimits,
): EventSpan => {
  if (from.area === 'date' || to.area === 'date' || !scale) {
    const [first, last] = from.date <= to.date ? [from.date, to.date] : [to.date, from.date]
    return { kind: 'allDay', startDate: first, endDate: addDays(last, 1) }
  }
  const slotAt = (point: { date: CalendarDate; position: number }) => {
    const top = Math.min(scale.snap(point.position, 'down'), scale.length - limits.slotMinutes)
    const start = scale.instantAt(point.date, top)
    // A slot inside a gap has no length of its own.
    const end = Math.max(scale.instantAt(point.date, top + limits.slotMinutes), start + limits.slotMinutes * MINUTE_MS)
    return { start, end }
  }
  const [a, b] = [slotAt(from), slotAt(to)]
  if (b.start >= a.start) {
    return timedAt(a.start, clampMinutes((b.end - a.start) / MINUTE_MS, limits), limits.timeZone)
  }
  const minutes = clampMinutes((a.end - b.start) / MINUTE_MS, limits)
  return timedAt(a.end - minutes * MINUTE_MS, minutes, limits.timeZone)
}

/** The next slot line before or after an instant, for the keyboard. */
const nextSlot = (instant: EpochMs, direction: 1 | -1, { timeZone, slotMinutes }: DragLimits): EpochMs => {
  const { minutes } = instantToLocal(instant, timeZone)
  const slots = minutes / slotMinutes
  const target = (direction === 1 ? Math.floor(slots) + 1 : Math.ceil(slots) - 1) * slotMinutes
  return instant + (target - minutes) * MINUTE_MS
}

export const nudgeStart = (span: TimedSpan, direction: 1 | -1, limits: DragLimits): EventSpan =>
  timedAt(nextSlot(Date.parse(span.start), direction, limits), minutesOf(span), span.timeZone)

/** Moves the end by a slot, or by a day for all-day events. */
export const nudgeEnd = (span: EventSpan, direction: 1 | -1, limits: DragLimits): EventSpan => {
  if (span.kind === 'timed') {
    return resizeTimed(span, 'end', nextSlot(Date.parse(span.end), direction, limits), limits)
  }
  return nudgeEndDays(span, direction, limits)
}

/** Moves the end by whole days. */
export const nudgeEndDays = (span: EventSpan, days: number, limits: DragLimits): EventSpan => {
  if (span.kind === 'timed') {
    const { date, minutes } = instantToLocal(Date.parse(span.end), limits.timeZone)
    return resizeTimed(span, 'end', localToInstant({ date: addDays(date, days), minutes }, limits.timeZone), limits)
  }
  const endDate = addDays(span.endDate, days)
  return endDate > span.startDate ? { ...span, endDate } : span
}

export const isSameSpan = (a: EventSpan, b: EventSpan): boolean =>
  a.kind === 'timed'
    ? b.kind === 'timed' && Date.parse(a.start) === Date.parse(b.start) && Date.parse(a.end) === Date.parse(b.end)
    : b.kind === 'allDay' && a.startDate === b.startDate && a.endDate === b.endDate

/** How far to scroll per frame when the pointer is near an edge, faster the closer it is. */
export const autoScrollStep = (position: number, start: number, end: number): number => {
  const zone = Math.min(48, (end - start) / 4)
  const fastest = 16
  if (position < start + zone) return -Math.ceil((Math.min(start + zone - position, zone) / zone) * fastest)
  if (position > end - zone) return Math.ceil((Math.min(position - end + zone, zone) / zone) * fastest)
  return 0
}
