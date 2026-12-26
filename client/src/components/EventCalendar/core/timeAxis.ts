import type { CalendarDate } from '../EventCalendar.types'
import type { Span } from './ranges'
import { findClockChange, instantToLocal, localToInstant, MINUTE_MS, startOfDay } from './zonedTime'
import type { ClockChange, EpochMs } from './zonedTime'

/**
 * The vertical axis that all visible days share, in minutes from its top. When a visible day
 * repeats an hour, the axis holds that hour twice. Other days have a gap there, so that the same
 * clock time stays on the same line across the week.
 */
export interface TimeAxis {
  length: number
  /** The visible wall-clock times, in minutes after 00:00. */
  dayStart: number
  dayEnd: number
  /** The repeated wall-clock times, or null when no visible day repeats any. */
  repeated: Span<number> | null
}

export interface AxisDay {
  date: CalendarDate
  change: ClockChange | null
  /** Parts of the axis that do not exist on this day. */
  missing: Span<number>[]
}

export interface AxisMark {
  position: number
  minutes: number
  /** An instant to read the zone abbreviation from, for times that occur twice. */
  instant: EpochMs | null
}

const lengthOf = (span: Span<number> | null): number => (span ? span.end - span.start : 0)

interface AxisOptions {
  dates: readonly CalendarDate[]
  timeZone: string
  dayStart: number
  dayEnd: number
}

export const createTimeAxis = ({ dates, timeZone, dayStart, dayEnd }: AxisOptions): TimeAxis => {
  const repeats = dates
    .map((date) => findClockChange(date, timeZone))
    .flatMap((change) =>
      change && change.to < change.from
        ? [{ start: Math.max(change.to, dayStart), end: Math.min(change.from, dayEnd) }]
        : [],
    )
    .filter((span) => span.end > span.start)
  const repeated = repeats[0] ?? null
  return { dayStart, dayEnd, repeated, length: dayEnd - dayStart + lengthOf(repeated) }
}

/** Where a wall-clock time sits on days that do not repeat it. Not limited to the visible part. */
const wallPosition = ({ dayStart, repeated }: TimeAxis, minutes: number, edge: 'start' | 'end'): number => {
  const isPastRepeat =
    repeated !== null && (minutes > repeated.end || (minutes === repeated.end && edge === 'start'))
  return minutes - dayStart + (isPastRepeat ? lengthOf(repeated) : 0)
}

export const createAxisDay = (axis: TimeAxis, date: CalendarDate, timeZone: string): AxisDay => {
  const change = findClockChange(date, timeZone)
  const { repeated } = axis
  const isRepeating = change !== null && change.to < change.from
  const firstMinute = instantToLocal(startOfDay(date, timeZone), timeZone).minutes
  const skipped = [
    ...(firstMinute > 0 ? [{ start: 0, end: firstMinute }] : []),
    ...(change && change.to > change.from ? [{ start: change.from, end: change.to }] : []),
  ].map(({ start, end }) => ({
    start: Math.max(0, wallPosition(axis, start, 'start')),
    end: Math.min(axis.length, wallPosition(axis, end, 'end')),
  }))
  const unrepeated =
    repeated && !isRepeating
      ? [{ start: repeated.end - axis.dayStart, end: repeated.end - axis.dayStart + lengthOf(repeated) }]
      : []
  return { date, change, missing: [...skipped, ...unrepeated].filter(({ start, end }) => end > start) }
}

/**
 * Where an instant of a day sits on the axis. Outside the visible hours the result is below 0 or
 * above the length. `edge` decides the side of a gap that an event ends or starts on.
 */
export const instantToAxis = (
  axis: TimeAxis,
  { date, change }: AxisDay,
  instant: EpochMs,
  edge: 'start' | 'end',
  timeZone: string,
): number => {
  const local = instantToLocal(instant, timeZone)
  // The end of a day reads as 00:00 of the next date.
  const minutes = local.date > date ? 1440 : local.minutes
  if (change && change.to < change.from && axis.repeated) {
    if (instant < change.instant) return minutes - axis.dayStart
    if (minutes < axis.repeated.end) return axis.repeated.end - axis.dayStart + minutes - axis.repeated.start
    return minutes - axis.dayStart + lengthOf(axis.repeated)
  }
  return wallPosition(axis, minutes, edge)
}

/** The hour lines. Both rounds of a repeated hour are included, and carry an instant. */
export const axisMarks = (
  axis: TimeAxis,
  days: readonly AxisDay[],
  timeZone: string,
): AxisMark[] => {
  const { repeated, dayStart, dayEnd } = axis
  const hours = Array.from({ length: 24 }, (_, hour) => hour * 60).filter(
    (minutes) => minutes >= dayStart && minutes < dayEnd,
  )
  const repeatingDay = days.find(({ change }) => change !== null && change.to < change.from)
  if (!repeated || !repeatingDay?.change) {
    return hours.map((minutes) => ({ position: minutes - dayStart, minutes, instant: null }))
  }
  const { date, change } = repeatingDay
  const isRepeated = (minutes: number): boolean => minutes >= repeated.start && minutes < repeated.end
  const first = hours.map((minutes) => ({
    position: wallPosition(axis, minutes, 'start'),
    minutes,
    instant: isRepeated(minutes) ? localToInstant({ date, minutes }, timeZone) : null,
  }))
  const second = [...new Set([repeated.start, ...hours.filter(isRepeated)])].map((minutes) => ({
    position: repeated.end - dayStart + minutes - repeated.start,
    minutes,
    instant: change.instant + (minutes - change.to) * MINUTE_MS,
  }))
  return [...first, ...second].sort((a, b) => a.position - b.position)
}

/** Where a clock time is, for scrolling. A repeated time means its first round. */
export const timeToAxis = (axis: TimeAxis, minutes: number): number =>
  Math.max(0, Math.min(wallPosition(axis, minutes, 'start'), axis.length))

/** The instant of a clock time. Unlike `localToInstant`, a skipped time means the end of its gap. */
const clockToInstant = ({ date, change }: AxisDay, minutes: number, timeZone: string): EpochMs => {
  if (change && minutes >= change.from && minutes < change.to) return change.instant
  const first = startOfDay(date, timeZone)
  const isBeforeFirst = minutes >= 0 && minutes < instantToLocal(first, timeZone).minutes
  return isBeforeFirst ? first : localToInstant({ date, minutes }, timeZone)
}

/**
 * The instant at a position on a day's axis. Going down the axis never goes back in time: all of a
 * gap means the moment it ends. Positions beyond the axis reach into the hours around it.
 */
export const axisToInstant = (axis: TimeAxis, day: AxisDay, position: number, timeZone: string): EpochMs => {
  const { dayStart, repeated } = axis
  const { change } = day
  const secondRound = repeated ? repeated.end - dayStart : Number.POSITIVE_INFINITY
  if (!repeated || position < secondRound) return clockToInstant(day, position + dayStart, timeZone)
  if (position >= secondRound + lengthOf(repeated)) {
    return clockToInstant(day, position - lengthOf(repeated) + dayStart, timeZone)
  }
  return change && change.to < change.from
    ? change.instant + (repeated.start - change.to + position - secondRound) * MINUTE_MS
    : clockToInstant(day, repeated.end, timeZone)
}
