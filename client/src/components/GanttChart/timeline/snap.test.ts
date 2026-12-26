import { describe, expect, it } from 'vitest'
import { compileCalendar } from '../engine/calendar.ts'
import { at, officeCalendar } from '../engine/testCalendars.ts'
import { freeEdge, SNAP_UNITS, snapEdge, stepEdge } from './snap'
import type { BarEdge, SnapGrid } from './snap'
import type { ZoomLevel } from './timeScale'

const compiled = compileCalendar(officeCalendar())
if (!compiled.ok) throw new Error('The calendar is broken')
const { calendar } = compiled
const gridAt = (zoom: ZoomLevel): SnapGrid => ({ calendar, unit: SNAP_UNITS[zoom] })
const iso = (instant: number): string => new Date(instant).toISOString().slice(0, 16)

// The office works Monday to Friday, 9:00 to 17:00 UTC. March 2, 2026 is a Monday.
describe('snapEdge', () => {
  it.each<[ZoomLevel, BarEdge, string, string]>([
    ['hour', 'start', '2026-03-03T10:20:00Z', '2026-03-03T10:00'],
    ['hour', 'start', '2026-03-03T10:40:00Z', '2026-03-03T11:00'],
    ['hour', 'end', '2026-03-03T10:40:00Z', '2026-03-03T11:00'],
    ['day', 'start', '2026-03-03T12:00:00Z', '2026-03-03T09:00'],
    ['day', 'start', '2026-03-03T23:00:00Z', '2026-03-04T09:00'],
    ['day', 'end', '2026-03-03T15:00:00Z', '2026-03-03T17:00'],
    ['day', 'end', '2026-03-03T01:00:00Z', '2026-03-02T17:00'],
    // Zoomed out, the grid is finer than the header: days, and weeks at zoom quarter.
    ['week', 'start', '2026-03-04T10:00:00Z', '2026-03-04T09:00'],
    ['month', 'start', '2026-03-10T10:00:00Z', '2026-03-10T09:00'],
    ['quarter', 'start', '2026-03-04T09:00:00Z', '2026-03-02T09:00'],
    ['quarter', 'start', '2026-03-06T12:00:00Z', '2026-03-09T09:00'],
    // Saturday afternoon is nearer to Monday than to Friday morning.
    ['day', 'start', '2026-03-07T15:00:00Z', '2026-03-09T09:00'],
  ])('at zoom %s puts a %s at %s on %s', (zoom, edge, from, to) => {
    expect(iso(snapEdge(gridAt(zoom), edge, at(from)))).toBe(to)
  })
})

it('freeEdge only rounds to minutes and leaves out time without work', () => {
  const grid = gridAt('month')
  expect(iso(freeEdge(grid, 'start', at('2026-03-03T10:20:40Z')))).toBe('2026-03-03T10:21')
  expect(iso(freeEdge(grid, 'start', at('2026-03-07T10:20:00Z')))).toBe('2026-03-09T09:00')
  expect(iso(freeEdge(grid, 'end', at('2026-03-07T10:20:00Z')))).toBe('2026-03-06T17:00')
})

describe('stepEdge', () => {
  it.each<[ZoomLevel, BarEdge, string, -1 | 1, string]>([
    ['day', 'start', '2026-03-03T09:00:00Z', 1, '2026-03-04T09:00'],
    ['day', 'start', '2026-03-03T09:00:00Z', -1, '2026-03-02T09:00'],
    ['day', 'start', '2026-03-06T09:00:00Z', 1, '2026-03-09T09:00'],
    ['day', 'start', '2026-03-09T09:00:00Z', -1, '2026-03-06T09:00'],
    ['day', 'start', '2026-03-03T13:00:00Z', -1, '2026-03-03T09:00'],
    ['day', 'end', '2026-03-06T17:00:00Z', 1, '2026-03-09T17:00'],
    ['day', 'end', '2026-03-09T17:00:00Z', -1, '2026-03-06T17:00'],
    ['hour', 'start', '2026-03-03T16:00:00Z', 1, '2026-03-04T09:00'],
    ['quarter', 'start', '2026-03-04T09:00:00Z', 1, '2026-03-09T09:00'],
  ])('at zoom %s moves a %s at %s by %i to %s', (zoom, edge, from, direction, to) => {
    expect(iso(stepEdge(gridAt(zoom), edge, at(from), direction))).toBe(to)
  })
})
