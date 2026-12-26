import type { CompiledCalendar } from './calendar.ts'
import { MINUTE_MS } from './instant.ts'
import type { EpochMs } from './instant.ts'

/** Where work that is ready at `instant` can start. Working time stays as it is. */
export const nextWorkingMinute = (calendar: CompiledCalendar, instant: EpochMs): EpochMs =>
  calendar.instantAt(calendar.positionOf(instant), 'open')

/** Where work that must be done by `instant` can end: at the close of an interval, not at the next opening. */
export const previousWorkingEnd = (calendar: CompiledCalendar, instant: EpochMs): EpochMs =>
  calendar.instantAt(calendar.positionOf(instant), 'close')

const shift = (calendar: CompiledCalendar, instant: EpochMs, minutes: number): EpochMs => {
  if (minutes === 0) return instant
  const position = calendar.positionOf(instant) + Math.round(minutes * MINUTE_MS)
  return calendar.instantAt(position, minutes > 0 ? 'close' : 'open')
}

/**
 * The end of work that starts at `instant`. A negative amount subtracts, and zero changes nothing.
 * Throws a RangeError when the result is outside the supported years.
 */
export const addWorkingMinutes = (calendar: CompiledCalendar, instant: EpochMs, minutes: number): EpochMs =>
  shift(calendar, instant, minutes)

/** The start of work that ends at `instant`. Undoes `addWorkingMinutes` for any start in working time. */
export const subtractWorkingMinutes = (calendar: CompiledCalendar, instant: EpochMs, minutes: number): EpochMs =>
  shift(calendar, instant, -minutes)

/** Negative when `to` is before `from`. */
export const workingMinutesBetween = (calendar: CompiledCalendar, from: EpochMs, to: EpochMs): number =>
  (calendar.positionOf(to) - calendar.positionOf(from)) / MINUTE_MS
