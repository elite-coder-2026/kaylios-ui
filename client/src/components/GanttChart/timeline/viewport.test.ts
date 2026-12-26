import { describe, expect, it } from 'vitest'
import { DAY_MS } from '../engine/instant.ts'
import { scheduleProject } from '../engine/schedule.ts'
import { at, compiled, officeCalendar } from '../engine/testCalendars.ts'
import { milestone, summary, workTask } from '../engine/testTasks.ts'
import { createTimeScale, ZOOM_LEVELS } from './timeScale'
import { baselineOf, clampX, extentOf, fitScale, placeSpan, scrollbarFor, shadesIn, windowAt, zoomToShow } from './viewport'

const day = (count: number) => at('2026-03-02T00:00:00Z') + count * DAY_MS
const span = { from: day(0), to: day(10) }

describe('the extent', () => {
  const tasks = [
    summary('Empty'),
    workTask('A', 480, { baseline: { start: '2026-02-01T00:00:00Z', end: '2026-02-03T00:00:00Z' } }),
    milestone('B', { baseline: { start: 'soon', end: 'later' } }),
  ]
  const result = scheduleProject({ tasks, dependencies: [], calendar: officeCalendar(), projectStart: '2026-03-02T09:00:00Z' })
  const schedule = result.ok ? result.schedule : null

  it('covers all tasks, and baselines when they are shown', () => {
    expect(extentOf(tasks, schedule, false)).toEqual({ from: at('2026-03-02T09:00:00Z'), to: at('2026-03-02T17:00:00Z') })
    expect(extentOf(tasks, schedule, true)?.from).toBe(at('2026-02-01T00:00:00Z'))
    expect(extentOf([], null, true)).toBeNull()
  })

  it('ignores baselines that make no sense', () => {
    expect(tasks.map((task) => baselineOf(task) !== null)).toEqual([false, true, false])
    expect(baselineOf(workTask('C', 1, { baseline: { start: '2026-02-03T00:00:00Z', end: '2026-02-01T00:00:00Z' } }))).toBeNull()
  })
})

describe('the scale', () => {
  it.each(ZOOM_LEVELS)('has space around the tasks and fills the pane at zoom %s', (zoom) => {
    const scale = fitScale(zoom, span, null, 5000)
    expect(scale.toX(span.from)).toBeCloseTo(300, 3)
    expect(scale.width).toBeGreaterThanOrEqual(scale.toX(span.to) + 5000 - 0.001)
  })

  it('includes dates that were asked for, and stays within the supported years', () => {
    expect(fitScale('day', span, { from: day(-900), to: day(-890) }, 800).from).toBe(day(-900))
    const scale = fitScale('quarter', { from: at('1900-01-02T00:00:00Z'), to: at('2199-12-30T00:00:00Z') }, null, 800)
    expect(new Date(scale.from).getUTCFullYear()).toBe(1900)
    expect(new Date(scale.to).getUTCFullYear()).toBe(2199)
    expect(clampX(1e9, scale, 800)).toBeCloseTo(scale.width - 800)
    expect(clampX(-5, scale, 800)).toBe(0)
  })

  it('has a scrollbar that reaches both ends of any timeline', () => {
    for (const years of [1, 250]) {
      const scale = createTimeScale('hour', day(0), day(365 * years))
      const { width, toScroll, toX } = scrollbarFor(scale, 800)
      expect(width).toBeLessThanOrEqual(8_000_000)
      expect(toX(width - 800)).toBeCloseTo(scale.width - 800, 3)
      expect(toX(toScroll(12_345))).toBeCloseTo(12_345, 6)
    }
  })
})

describe('the window', () => {
  it('has room on both sides, and stays the same for small steps', () => {
    for (const x of [0, 1023, 1024, 50_000]) {
      const { from, width } = windowAt(x, 1500)
      expect(x - from).toBeGreaterThanOrEqual(1024)
      expect(from + width - (x + 1500)).toBeGreaterThanOrEqual(1024)
    }
    expect(windowAt(1100, 800)).toEqual(windowAt(2000, 800))
  })

  it('cuts off long bars, and keeps short ones visible', () => {
    const scale = createTimeScale('hour', day(0), day(4000))
    const window = { from: 100_000, width: 4096 }
    expect(placeSpan(scale, window, day(0), day(4000))).toEqual({ left: 0, width: 4096 })
    expect(placeSpan(scale, window, day(0), day(1))).toEqual({ left: 0, width: 0 })
    expect(placeSpan(scale, window, day(3000), day(3001))).toEqual({ left: 4096, width: 0 })
    const start = scale.toInstant(100_200)
    expect(placeSpan(scale, window, start, start + 1000, 4).width).toBeCloseTo(4)
  })
})

it('shades breaks, but not those that are too narrow at a zoom level', () => {
  const calendar = compiled(officeCalendar())
  const widths = (zoom: (typeof ZOOM_LEVELS)[number]) => {
    const scale = createTimeScale(zoom, day(0), day(14))
    return shadesIn(calendar, scale, { from: 0, width: scale.width }).map(({ width }) => Math.round(width))
  }
  // Before the first shift, 4 nights, the weekend, 4 nights, and what follows the last shift.
  expect(widths('day')).toEqual([15, 27, 27, 27, 27, 107, 27, 27, 27, 27, 92])
  expect(widths('week')).toEqual([32, 28])
  expect(widths('month')).toEqual([])
  expect(widths('quarter')).toEqual([])
})

it('finds the closest zoom level that shows everything', () => {
  expect([0.3, 10, 40, 200, 700, 9000].map((days) => zoomToShow({ from: day(0), to: day(days) }, 800))).toEqual([
    'hour',
    'day',
    'week',
    'month',
    'quarter',
    'quarter',
  ])
})
