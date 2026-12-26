import type { IsoInstant } from './types.ts'

/** Milliseconds since the Unix epoch. */
export type EpochMs = number

/** A calendar date, counted in days since 1970-01-01. */
export type DayNumber = number

export const MINUTE_MS = 60_000
export const DAY_MS = 86_400_000

/** Null for anything but a real date written as `YYYY-MM-DD`. */
export const parseDay = (text: string): DayNumber | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null
  const midnight = Date.parse(text)
  // Date.parse may roll dates such as February 30 over into the next month.
  if (Number.isNaN(midnight) || new Date(midnight).toISOString().slice(0, 10) !== text) return null
  return midnight / DAY_MS
}

/** Monday is 1 and Sunday is 7. */
export const weekdayOf = (day: DayNumber): number => ((((day + 3) % 7) + 7) % 7) + 1

const INSTANT = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/

/** Null for text without an offset, because it would be read in the machine's own time zone. */
export const parseInstant = (text: IsoInstant): EpochMs | null => {
  const date = INSTANT.exec(text)?.[1]
  if (date === undefined || parseDay(date) === null) return null
  const instant = Date.parse(text)
  return Number.isNaN(instant) ? null : instant
}

export const toIsoInstant = (instant: EpochMs): IsoInstant => new Date(instant).toISOString()
