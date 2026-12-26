import { describe, expect, it } from 'vitest'
import {
  dayBounds,
  dayLengthMinutes,
  instantToLocal,
  isValidTimeZone,
  localToInstant,
  parseInstant,
  startOfDay,
  toIsoInstant,
} from './zonedTime'

const CHICAGO = 'America/Chicago'
const at = (hours: number, minutes = 0): number => hours * 60 + minutes
const resolve = (date: string, minutes: number, zone: string): string =>
  toIsoInstant(localToInstant({ date, minutes }, zone))
const local = (iso: string, zone: string) => instantToLocal(Date.parse(iso), zone)

describe('parseInstant', () => {
  it.each(['2026-03-08T08:00:00.000Z', '2026-03-08T08:00:00Z', '2026-03-08T08:00Z', '2026-03-08T03:00-05:00'])(
    'reads %s',
    (text) => {
      expect(parseInstant(text)).toBe(Date.UTC(2026, 2, 8, 8))
    },
  )

  it.each(['', 'tomorrow', '2026-03-08', '2026-03-08T08:00:00', '2026-02-30T08:00:00Z', '2026-03-08T25:00:00Z'])(
    'rejects %j',
    (text) => {
      expect(parseInstant(text)).toBeNull()
    },
  )
})

describe('isValidTimeZone', () => {
  it('accepts IANA zones only', () => {
    expect(isValidTimeZone(CHICAGO)).toBe(true)
    expect(isValidTimeZone('UTC')).toBe(true)
    expect(isValidTimeZone('Mars/Olympus')).toBe(false)
    expect(isValidTimeZone('')).toBe(false)
  })
})

describe('America/Chicago in spring', () => {
  it('has a 23-hour day', () => {
    expect(dayLengthMinutes('2026-03-07', CHICAGO)).toBe(at(24))
    expect(dayLengthMinutes('2026-03-08', CHICAGO)).toBe(at(23))
    expect(dayLengthMinutes('2026-03-09', CHICAGO)).toBe(at(24))
  })

  it('moves a skipped time forward by the length of the gap', () => {
    const instant = localToInstant({ date: '2026-03-08', minutes: at(2, 30) }, CHICAGO)
    expect(toIsoInstant(instant)).toBe('2026-03-08T08:30:00.000Z')
    expect(instantToLocal(instant, CHICAGO)).toEqual({ date: '2026-03-08', minutes: at(3, 30) })
  })

  it('keeps the times on both sides of the gap', () => {
    expect(resolve('2026-03-08', at(1, 59), CHICAGO)).toBe('2026-03-08T07:59:00.000Z')
    expect(resolve('2026-03-08', at(3), CHICAGO)).toBe('2026-03-08T08:00:00.000Z')
  })
})

describe('America/Chicago in autumn', () => {
  it('has a 25-hour day', () => {
    expect(dayLengthMinutes('2026-10-31', CHICAGO)).toBe(at(24))
    expect(dayLengthMinutes('2026-11-01', CHICAGO)).toBe(at(25))
    expect(dayLengthMinutes('2026-11-02', CHICAGO)).toBe(at(24))
  })

  it('uses the first of two equal times', () => {
    expect(resolve('2026-11-01', at(1, 30), CHICAGO)).toBe('2026-11-01T06:30:00.000Z')
  })

  it('reads both instants as the same local time', () => {
    const expected = { date: '2026-11-01', minutes: at(1, 30) }
    expect(local('2026-11-01T06:30:00Z', CHICAGO)).toEqual(expected)
    expect(local('2026-11-01T07:30:00Z', CHICAGO)).toEqual(expected)
  })

  it('keeps the times on both sides of the repeated hour', () => {
    expect(resolve('2026-11-01', at(0, 59), CHICAGO)).toBe('2026-11-01T05:59:00.000Z')
    expect(resolve('2026-11-01', at(2), CHICAGO)).toBe('2026-11-01T08:00:00.000Z')
  })
})

describe('unusual zones', () => {
  it('handles a half-hour offset', () => {
    expect(resolve('2026-06-15', at(9), 'Asia/Kolkata')).toBe('2026-06-15T03:30:00.000Z')
    expect(local('2026-06-15T18:30:00Z', 'Asia/Kolkata')).toEqual({ date: '2026-06-16', minutes: 0 })
    expect(dayLengthMinutes('2026-06-15', 'Asia/Kolkata')).toBe(at(24))
  })

  it('handles a half-hour clock change', () => {
    const zone = 'Australia/Lord_Howe'
    expect(dayLengthMinutes('2026-04-05', zone)).toBe(at(24, 30))
    expect(dayLengthMinutes('2026-10-04', zone)).toBe(at(23, 30))
    const skipped = localToInstant({ date: '2026-10-04', minutes: at(2, 15) }, zone)
    expect(instantToLocal(skipped, zone)).toEqual({ date: '2026-10-04', minutes: at(2, 45) })
    expect(resolve('2026-04-05', at(1, 45), zone)).toBe('2026-04-04T14:45:00.000Z')
  })

  it('finds a clock change at one minute past the hour', () => {
    const zone = 'America/Goose_Bay'
    expect(local('1987-04-05T04:00:59Z', zone).minutes).toBeCloseTo(59 / 60)
    expect(local('1987-04-05T04:01:00Z', zone).minutes).toBe(at(1, 1))
  })

  it('starts the day at 01:00 when midnight is skipped', () => {
    const zone = 'America/Santiago'
    const { start } = dayBounds('2026-09-06', zone)
    expect(instantToLocal(start, zone)).toEqual({ date: '2026-09-06', minutes: at(1) })
    expect(instantToLocal(start - 1, zone).date).toBe('2026-09-05')
    expect(dayLengthMinutes('2026-09-06', zone)).toBe(at(23))
  })

  it('gives the repeated hour before midnight to the earlier day', () => {
    expect(dayLengthMinutes('2026-04-04', 'America/Santiago')).toBe(at(25))
    expect(dayLengthMinutes('2026-04-05', 'America/Santiago')).toBe(at(24))
  })

  it('gives no time to a date that a zone skipped entirely', () => {
    expect(dayLengthMinutes('2011-12-30', 'Pacific/Apia')).toBe(0)
    expect(dayLengthMinutes('2011-12-31', 'Pacific/Apia')).toBe(at(24))
  })
})

describe('every supported zone', () => {
  const dates = ['2026-01-01', '2026-03-08', '2026-03-29', '2026-06-15', '2026-10-25', '2026-11-01', '2026-12-31']

  it('starts each date at its first instant', () => {
    const failures = Intl.supportedValuesOf('timeZone').flatMap((zone) =>
      dates
        .filter((date) => {
          const start = startOfDay(date, zone)
          return instantToLocal(start, zone).date !== date || instantToLocal(start - 1, zone).date >= date
        })
        .map((date) => `${zone} ${date}`),
    )
    expect(failures).toEqual([])
  })
})
