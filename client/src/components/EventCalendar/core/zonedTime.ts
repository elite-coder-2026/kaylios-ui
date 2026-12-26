import { IANAZone } from 'luxon'
import { addDays, parseIso } from '../../date-range-picker/calendarModel'
import type { CalendarDate, IsoInstant } from '../EventCalendar.types'

/** Milliseconds since the Unix epoch. */
export type EpochMs = number

export interface LocalDateTime {
  date: CalendarDate
  /** Wall-clock minutes after 00:00. Has a fraction when the time has seconds. */
  minutes: number
}

export const MINUTE_MS = 60_000
export const DAY_MS = 86_400_000

const INSTANT = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/

/** Null for text without an offset, because it would be read in the browser's own time zone. */
export const parseInstant = (text: string): EpochMs | null => {
  const date = INSTANT.exec(text)?.[1]
  // Date.parse rolls dates such as February 30 over into the next month.
  if (date === undefined || parseIso(date) === null) return null
  const instant = Date.parse(text)
  return Number.isNaN(instant) ? null : instant
}

export const toIsoInstant = (instant: EpochMs): IsoInstant => new Date(instant).toISOString()

export const isValidTimeZone = (timeZone: string): boolean => IANAZone.isValidZone(timeZone)

const lookUpOffset = (instant: EpochMs, timeZone: string): number =>
  IANAZone.create(timeZone).offset(instant) * MINUTE_MS

/** Since 1973, every zone has changed its clocks on a whole minute of UTC. */
const FIRST_WHOLE_MINUTE = Date.UTC(1973, 0, 1)
const MAX_CACHED_OFFSETS = 20_000
const offsetCache = new Map<string, Map<number, number>>()

/** Looking up an offset is slow, and events share a few zones and times, so results are kept. */
const offsetMs = (instant: EpochMs, timeZone: string): number => {
  if (instant < FIRST_WHOLE_MINUTE) return lookUpOffset(instant, timeZone)
  const minute = Math.floor(instant / MINUTE_MS)
  const offsets = offsetCache.get(timeZone) ?? new Map<number, number>()
  offsetCache.set(timeZone, offsets)
  const known = offsets.get(minute)
  if (known !== undefined) return known
  const offset = lookUpOffset(minute * MINUTE_MS, timeZone)
  if (offsets.size >= MAX_CACHED_OFFSETS) offsets.clear()
  offsets.set(minute, offset)
  return offset
}

export interface ClockChange {
  instant: EpochMs
  /** The wall-clock minutes at which the old time stops and the new time takes over. */
  from: number
  to: number
}

/** Finds the clock change inside a day, if any. One at the very start of the day does not count. */
export const findClockChange = (date: CalendarDate, timeZone: string): ClockChange | null => {
  const { start, end } = dayBounds(date, timeZone)
  const offsetBefore = offsetMs(start, timeZone)
  if (end <= start || offsetMs(end - MINUTE_MS, timeZone) === offsetBefore) return null
  let before = start
  let after = end - MINUTE_MS
  while (after - before > MINUTE_MS) {
    const middle = before + Math.floor((after - before) / MINUTE_MS / 2) * MINUTE_MS
    if (offsetMs(middle, timeZone) === offsetBefore) before = middle
    else after = middle
  }
  const midnight = Date.parse(date)
  return {
    instant: after,
    from: (after + offsetBefore - midnight) / MINUTE_MS,
    to: (after + offsetMs(after, timeZone) - midnight) / MINUTE_MS,
  }
}

export const instantToLocal = (instant: EpochMs, timeZone: string): LocalDateTime => {
  const shifted = instant + offsetMs(instant, timeZone)
  const midnight = Math.floor(shifted / DAY_MS) * DAY_MS
  return {
    date: new Date(midnight).toISOString().slice(0, 10),
    minutes: (shifted - midnight) / MINUTE_MS,
  }
}

export const todayIn = (timeZone: string): CalendarDate => instantToLocal(Date.now(), timeZone).date

/**
 * A time that is skipped by a clock change moves forward by the length of the gap. A time that
 * occurs twice means the first one.
 */
export const localToInstant = ({ date, minutes }: LocalDateTime, timeZone: string): EpochMs => {
  const wallClock = Date.parse(date) + minutes * MINUTE_MS
  const offsetBefore = offsetMs(wallClock - DAY_MS, timeZone)
  const offsetAfter = offsetMs(wallClock + DAY_MS, timeZone)
  const matches = [offsetBefore, offsetAfter]
    .map((offset) => ({ instant: wallClock - offset, offset }))
    .filter(({ instant, offset }) => offsetMs(instant, timeZone) === offset)
    .map(({ instant }) => instant)
  return matches.length > 0 ? Math.min(...matches) : wallClock - offsetBefore
}

export interface DayBounds {
  start: EpochMs
  /** Exclusive. */
  end: EpochMs
}

/** The first instant of the date, which is not 00:00 in zones that change their clocks at midnight. */
export const startOfDay = (date: CalendarDate, timeZone: string): EpochMs =>
  localToInstant({ date, minutes: 0 }, timeZone)

export const dayBounds = (date: CalendarDate, timeZone: string): DayBounds => ({
  start: startOfDay(date, timeZone),
  end: startOfDay(addDays(date, 1), timeZone),
})

/** Usually 1440, but not on days when the clocks change. */
export const dayLengthMinutes = (date: CalendarDate, timeZone: string): number => {
  const { start, end } = dayBounds(date, timeZone)
  return (end - start) / MINUTE_MS
}
