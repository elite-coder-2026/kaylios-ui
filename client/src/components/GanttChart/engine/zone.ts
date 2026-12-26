import { IANAZone } from 'luxon'
import { DAY_MS, MINUTE_MS } from './instant.ts'
import type { DayNumber, EpochMs } from './instant.ts'

export interface Zone {
  /**
   * The instant of a wall-clock time. `minutes` counts from 00:00 and may be 1440. A time that is
   * skipped by a clock change gives the moment of the change, so a shift that covers the skipped
   * hour is shorter by that hour and never runs into the next one. A time that occurs twice means
   * the first one.
   */
  toInstant: (day: DayNumber, minutes: number) => EpochMs
}

export const isValidTimeZone = (timeZone: string): boolean => IANAZone.isValidZone(timeZone)

export const createZone = (timeZone: string): Zone => {
  const zone = IANAZone.create(timeZone)
  const offsetAt = (instant: EpochMs): number => zone.offset(instant) * MINUTE_MS

  // Looking up an offset is slow, and neighbouring days need the same ones.
  const midnightOffsets = new Map<DayNumber, number>()
  const offsetAtMidnight = (day: DayNumber): number => {
    const known = midnightOffsets.get(day)
    if (known !== undefined) return known
    const offset = offsetAt(day * DAY_MS)
    midnightOffsets.set(day, offset)
    return offset
  }

  return {
    toInstant: (day, minutes) => {
      const wallClock = day * DAY_MS + minutes * MINUTE_MS
      // In every zone, the whole local day lies between these two moments.
      const before = offsetAtMidnight(day - 1)
      const after = offsetAtMidnight(day + 2)
      if (before === after) return wallClock - before

      const matches = [before, after].filter((offset) => offsetAt(wallClock - offset) === offset)
      if (matches.length > 0) return Math.min(...matches.map((offset) => wallClock - offset))

      let old = wallClock - after
      let changed = wallClock - before
      while (changed - old > MINUTE_MS) {
        const middle = old + Math.floor((changed - old) / MINUTE_MS / 2) * MINUTE_MS
        if (offsetAt(middle) === before) old = middle
        else changed = middle
      }
      return changed
    },
  }
}
