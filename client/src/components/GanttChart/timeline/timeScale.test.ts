import { describe, expect, it } from 'vitest'
import { MINUTE_MS } from '../engine/instant.ts'
import { at } from '../engine/testCalendars.ts'
import { createTimeScale, createUnitLabels, nextZoom, unitStarts, ZOOM_LEVELS } from './timeScale'
import type { TimeUnit } from './timeScale'

const iso = (instant: number) => new Date(instant).toISOString().slice(0, 16)

describe.each(ZOOM_LEVELS)('the scale at zoom %s', (zoom) => {
  const from = at('1990-01-01T00:00:00Z')
  const scale = createTimeScale(zoom, from, at('2090-01-01T00:00:00Z'))

  it('comes back to the same minute after a round trip, also over a century', () => {
    let instant = from
    // Steps of about 11 days that fall on all hours and minutes.
    for (let step = 0; step < 3000; step += 1) {
      expect(Math.abs(scale.toInstant(scale.toX(instant)) - instant)).toBeLessThan(1)
      instant += 16_127 * MINUTE_MS
    }
  })

  it('comes back to the same pixel, and later dates are farther along', () => {
    for (let x = 0; x < scale.width; x += scale.width / 997) expect(scale.toX(scale.toInstant(x))).toBeCloseTo(x, 3)
    expect(scale.toX(from)).toBe(0)
    expect(scale.toX(from + MINUTE_MS)).toBeGreaterThan(0)
    expect(scale.toX(scale.to)).toBeCloseTo(scale.width)
  })
})

describe('unitStarts', () => {
  it('follows days of 23 and 25 hours', () => {
    expect(unitStarts('day', at('2026-03-08T12:00:00Z'), at('2026-03-09T12:00:00Z'), 'America/Chicago').map(iso)).toEqual([
      '2026-03-08T06:00',
      '2026-03-09T05:00',
      '2026-03-10T05:00',
    ])
    expect(unitStarts('hour', at('2026-11-01T05:00:00Z'), at('2026-11-02T06:00:00Z'), 'America/Chicago')).toHaveLength(26)
  })

  it.each<TimeUnit>(['hour', 'day', 'week', 'month', 'quarter', 'year'])('always moves on: %s', (unit) => {
    // Clocks change by half an hour here.
    const starts = unitStarts(unit, at('2026-03-30T00:00:00Z'), at('2026-04-10T00:00:00Z'), 'Australia/Lord_Howe')
    expect(starts.every((start, index) => index === 0 || start > (starts[index - 1] ?? 0))).toBe(true)
    expect(starts[0]).toBeLessThanOrEqual(at('2026-03-30T00:00:00Z'))
    expect(starts.at(-1)).toBeGreaterThanOrEqual(at('2026-04-10T00:00:00Z'))
  })
})

it('writes labels in the language and the time zone', () => {
  const label = createUnitLabels('en-US', 'America/Chicago')
  const start = at('2026-03-02T06:00:00Z')
  expect(label('day', 'hour', start)).toBe('Monday, March 2, 2026')
  expect(label('hour', 'hour', start)).toMatch(/^12\sAM$/)
  expect(label('day', 'day', start)).toBe('M 2')
  expect(label('week', 'week', start)).toBe('Mar 2')
  expect(label('month', 'day', start)).toBe('March 2026')
  expect(label('month', 'month', start)).toBe('Mar')
  expect(label('quarter', 'quarter', start)).toBe('Q1')
  expect(label('year', 'quarter', start)).toBe('2026')
  expect(createUnitLabels('de-DE', 'UTC')('month', 'day', start)).toBe('März 2026')
})

it('stops at the closest and the farthest zoom level', () => {
  expect([nextZoom('hour', -1), nextZoom('hour', 1), nextZoom('quarter', -1), nextZoom('quarter', 1)]).toEqual([null, 'day', 'month', null])
})
